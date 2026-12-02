"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Lifecycle of a voice recording session. */
export type VoiceRecorderState = "idle" | "recording" | "finalizing" | "completed";

/** Transcript pushed by the backend once the recording is transcribed. */
interface TranscriptDeltaMessage {
  type: "transcript_delta";
  text: string;
  is_final: boolean;
}

/** Final message sent when the backend finalizes the session. */
interface SessionCompleteMessage {
  type: "session_complete";
  final_transcript: string;
}

type VoiceServerMessage = TranscriptDeltaMessage | SessionCompleteMessage;

interface UseVoiceRecorderOptions {
  /** Voice session id; path segment of the stream WebSocket URL. */
  voiceSessionId: string;
  /** Interview time limit in seconds; drives the countdown and auto-stop. */
  timeLimitSeconds: number;
  /** Base WebSocket URL of the stream endpoint (without the session segment). */
  wsUrl: string;
  /** Called once with the final transcript when the interview completes. */
  onComplete: (transcript: string) => void;
}

interface UseVoiceRecorderResult {
  /** Current lifecycle state. */
  state: VoiceRecorderState;
  /** Final transcript once the backend has transcribed the recording. */
  transcript: string;
  /** Seconds remaining before auto-stop. */
  remainingSeconds: number;
  /** Live analyser node for waveform rendering, or null when idle/stopped. */
  analyser: AnalyserNode | null;
  /** Most recent error message, or null. */
  error: string | null;
  /** Begin capturing microphone audio and streaming it to the backend. */
  start: () => Promise<void>;
  /** Stop capture and wait for the backend transcript. */
  stop: () => void;
}

/** Interval, in ms, at which MediaRecorder emits an audio slice to stream. */
const CHUNK_TIMESLICE_MS = 1000;

/** Upper bound on waiting for the server transcript after stopping. */
const FINALIZE_TIMEOUT_MS = 45_000;

/** Empty recordings allowed to be re-recorded before submitting anyway. */
const MAX_EMPTY_RETRIES = 1;

/**
 * Encapsulates microphone capture, WebSocket audio streaming, and the
 * interview countdown for a single voice session.
 *
 * MediaRecorder slices are streamed as binary frames to
 * `${wsUrl}/${voiceSessionId}/stream`. The backend buffers them and transcribes
 * the whole recording once the learner stops, then replies with
 * `session_complete`; `onComplete` only fires after that so grading never reads
 * an unfinished transcript. A silent recording can be re-recorded once.
 *
 * All side effects are cleaned up on unmount.
 */
export function useVoiceRecorder({
  voiceSessionId,
  timeLimitSeconds,
  wsUrl,
  onComplete,
}: UseVoiceRecorderOptions): UseVoiceRecorderResult {
  const [state, setState] = useState<VoiceRecorderState>("idle");
  const [transcript, setTranscript] = useState<string>("");
  const [remainingSeconds, setRemainingSeconds] = useState<number>(timeLimitSeconds);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const finalizeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transcriptRef = useRef<string>("");
  const completedRef = useRef<boolean>(false);
  const stoppingRef = useRef<boolean>(false);
  const emptyAttemptsRef = useRef<number>(0);

  // Keep the latest onComplete without re-binding the streaming callbacks.
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  /** Release microphone, audio graph, and countdown. Safe to call repeatedly. */
  const releaseMedia = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
    setAnalyser(null);
  }, []);

  const closeSocket = useCallback(() => {
    if (finalizeTimeoutRef.current !== null) {
      clearTimeout(finalizeTimeoutRef.current);
      finalizeTimeoutRef.current = null;
    }
    const socket = wsRef.current;
    wsRef.current = null;
    if (socket && socket.readyState <= WebSocket.OPEN) {
      socket.onclose = null;
      socket.close();
    }
  }, []);

  /** Finalize exactly once with the server transcript (or retry if silent). */
  const finalize = useCallback(
    (finalTranscript: string) => {
      if (completedRef.current) {
        return;
      }
      releaseMedia();
      closeSocket();
      stoppingRef.current = false;

      const text = finalTranscript.trim();
      if (!text && emptyAttemptsRef.current < MAX_EMPTY_RETRIES) {
        emptyAttemptsRef.current += 1;
        transcriptRef.current = "";
        setTranscript("");
        setRemainingSeconds(timeLimitSeconds);
        setState("idle");
        setError(
          "We couldn't hear anything. Check that your microphone is on and record your answer again.",
        );
        return;
      }

      completedRef.current = true;
      transcriptRef.current = text;
      setTranscript(text);
      setState("completed");
      onCompleteRef.current(text);
    },
    [closeSocket, releaseMedia, timeLimitSeconds],
  );

  const stop = useCallback(() => {
    if (completedRef.current || stoppingRef.current) {
      return;
    }
    stoppingRef.current = true;
    setState("finalizing");
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const socket = wsRef.current;
    const recorder = recorderRef.current;
    const sendStop = () => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "stop" }));
      } else {
        finalize(transcriptRef.current);
      }
    };

    if (recorder && recorder.state !== "inactive") {
      // onstop fires after the final dataavailable, so no audio is lost.
      recorder.onstop = sendStop;
      recorder.stop();
    } else {
      sendStop();
    }

    finalizeTimeoutRef.current = setTimeout(() => {
      finalize(transcriptRef.current);
    }, FINALIZE_TIMEOUT_MS);
  }, [finalize]);

  // Latest stop() for use inside timer/getUserMedia callbacks.
  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  const start = useCallback(async () => {
    if (state === "recording" || state === "finalizing") {
      return;
    }
    setError(null);
    completedRef.current = false;
    stoppingRef.current = false;
    transcriptRef.current = "";
    setTranscript("");
    setRemainingSeconds(timeLimitSeconds);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Web Audio analyser feeds the waveform visualizer.
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      const source = audioContext.createMediaStreamSource(stream);
      const analyserNode = audioContext.createAnalyser();
      analyserNode.fftSize = 256;
      source.connect(analyserNode);
      setAnalyser(analyserNode);

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      const socket = new WebSocket(`${wsUrl}/${voiceSessionId}/stream`);
      socket.binaryType = "arraybuffer";
      wsRef.current = socket;

      socket.onmessage = (event: MessageEvent) => {
        let message: VoiceServerMessage;
        try {
          message = JSON.parse(event.data as string) as VoiceServerMessage;
        } catch {
          return;
        }
        if (message.type === "transcript_delta") {
          if (message.text) {
            transcriptRef.current = message.text;
            setTranscript(message.text);
          }
        } else if (message.type === "session_complete") {
          finalize(message.final_transcript || transcriptRef.current);
        }
      };

      socket.onerror = () => {
        setError("Connection error during streaming.");
      };

      socket.onclose = () => {
        if (completedRef.current) {
          return;
        }
        if (stoppingRef.current) {
          finalize(transcriptRef.current);
          return;
        }
        releaseMedia();
        wsRef.current = null;
        setState("idle");
        setError("The recording connection closed unexpectedly. Please try again.");
      };

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0 && socket.readyState === WebSocket.OPEN) {
          socket.send(event.data);
        }
      };

      // Start capturing only once the socket is open: the first slice carries
      // the container header and must reach the server.
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: "start", mime: recorder.mimeType }));
        recorder.start(CHUNK_TIMESLICE_MS);
        setState("recording");

        timerRef.current = setInterval(() => {
          setRemainingSeconds((prev) => {
            if (prev <= 1) {
              stopRef.current();
              return 0;
            }
            return prev - 1;
          });
        }, 1000);
      };
    } catch {
      releaseMedia();
      setError("Microphone access was denied or is unavailable.");
    }
  }, [state, timeLimitSeconds, wsUrl, voiceSessionId, finalize, releaseMedia]);

  // Clean up if the component unmounts mid-recording.
  useEffect(() => {
    return () => {
      releaseMedia();
      closeSocket();
    };
  }, [closeSocket, releaseMedia]);

  return { state, transcript, remainingSeconds, analyser, error, start, stop };
}
