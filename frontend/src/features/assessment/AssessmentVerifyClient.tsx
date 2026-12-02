"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { verifySessionIdentity } from "@/features/proctoring/api";
import { LanguageToggle, useI18n } from "@/lib/i18n";
import { signInSession, startSession } from "@/lib/session-api";
import {
  persistIdentityReference,
  persistSessionAuth,
} from "@/lib/session-storage";

export interface AssessmentVerifyClientProps {
  assessmentId: string;
}

function captureVideoFrame(video: HTMLVideoElement): string | null {
  if (video.videoWidth === 0 || video.videoHeight === 0) return null;
  const maxWidth = 480;
  const scale = Math.min(1, maxWidth / video.videoWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.55).split(",")[1] ?? null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        reject(new Error("Could not read the ID card image"));
        return;
      }
      const image = new Image();
      image.onload = () => {
        const maxWidth = 640;
        const scale = Math.min(1, maxWidth / image.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not process the ID card image"));
          return;
        }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const b64 = canvas.toDataURL("image/jpeg", 0.55).split(",")[1];
        if (!b64) {
          reject(new Error("Could not process the ID card image"));
          return;
        }
        resolve(b64);
      };
      image.onerror = () => reject(new Error("Could not read the ID card image"));
      image.src = result;
    };
    reader.onerror = () => reject(new Error("Could not read the ID card image"));
    reader.readAsDataURL(file);
  });
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function AssessmentVerifyClient({
  assessmentId,
}: AssessmentVerifyClientProps) {
  const { t } = useI18n();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [cvFile, setCvFile] = useState<File | undefined>();
  const [idCardFile, setIdCardFile] = useState<File | undefined>();
  const [cvRequired, setCvRequired] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
    fetch(`${API_BASE}/api/v1/sessions/intake-config/${assessmentId}`)
      .then((r) => r.json())
      .then((config) => {
        setCvRequired(Boolean(config.cv_required));
        setConfigLoaded(true);
      })
      .catch(() => setConfigLoaded(true));
  }, [assessmentId]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraReady(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const enableCamera = useCallback(async () => {
    if (!consent) {
      setError("Consent is required before enabling the camera.");
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        await video.play();
      }
      setCameraReady(true);
    } catch {
      setError("Camera permission is required for this assessment.");
    }
  }, [consent]);

  const handleContinue = useCallback(async () => {
    if (!consent) {
      setError("You must accept monitoring before continuing.");
      return;
    }
    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setError("Enter a valid email so we can send your skill report.");
      return;
    }
    if (cvRequired && !cvFile) {
      setError("Please upload your CV to continue.");
      return;
    }
    if (!idCardFile) {
      setError("Please upload your national ID card to continue.");
      return;
    }
    const video = videoRef.current;
    const frame = video ? captureVideoFrame(video) : null;
    if (!frame) {
      setError("Enable the camera and wait for the preview before continuing.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const signIn = await signInSession(
        assessmentId,
        {
          name: name.trim() || "Learner",
          email: trimmedEmail,
          consent_given: true,
        },
        cvFile,
        idCardFile,
      );

      let verification;
      try {
        const idCardB64 = await fileToBase64(idCardFile);
        verification = await verifySessionIdentity({
          session_id: signIn.session_id,
          reference_image_b64: idCardB64,
          live_capture_b64: frame,
        });
      } catch (verifyErr) {
        throw new Error(
          verifyErr instanceof Error
            ? verifyErr.message
            : "Identity verification request failed",
        );
      }

      if (!verification.verified) {
        throw new Error(
          verification.message ?? "Identity verification failed. Try again in better lighting.",
        );
      }

      await startSession(signIn.session_id, signIn.access_token);
      persistSessionAuth(signIn.session_id, signIn.access_token);
      persistIdentityReference(frame);
      stopCamera();

      router.push(
        `/assessment/${assessmentId}/chat?session_id=${encodeURIComponent(signIn.session_id)}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
      setLoading(false);
    }
  }, [assessmentId, consent, email, name, cvFile, cvRequired, idCardFile, router, stopCamera]);

  if (!configLoaded) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col items-center justify-center px-4 py-8">
        <p className="text-sm text-neutral/70">Loading assessment details...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center gap-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-neutral">{t("verifyTitle")}</h1>
        <LanguageToggle />
      </div>

      <div className="rounded-xl border border-border bg-surface-muted p-5 text-sm text-neutral/80">
        <p className="mb-3">
          Tab-focus and copy/paste detection run during this assessment and your
          webcam stays on. Your ID photo is compared with a live photo once to
          verify identity and is deleted when you finish. Your name, email, CV
          details and voice transcripts are kept only to grade and deliver your
          report, then deleted after the retention period. Scores and integrity
          events are kept for the assessment record. Photos and audio are
          processed by our AI providers to verify identity and grade answers.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Allow camera access when prompted.</li>
          <li>Stay on this tab; avoid external AI tools.</li>
          <li>Identity is verified once at session start.</li>
        </ul>
      </div>

      <label className="flex items-start gap-3 text-sm text-neutral">
        <input
          type="checkbox"
          className="mt-1"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
        />
        <span>{t("consent")}</span>
      </label>

      <label className="block text-sm text-neutral">
        <span className="mb-1 block font-medium">{t("nameOptional")}</span>
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="w-full rounded-lg border border-border bg-white px-3 py-2"
          placeholder="Learner name"
        />
      </label>

      <label className="block text-sm text-neutral">
        <span className="mb-1 block font-medium">{t("emailRequired")}</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="w-full rounded-lg border border-border bg-white px-3 py-2"
          placeholder="you@example.com"
        />
      </label>

      <label className="block text-sm text-neutral">
        <span className="mb-1 block font-medium">
          {t("uploadCv")}{" "}
          <span className={cvRequired ? "text-error" : "text-neutral/60"}>
            {cvRequired ? "(Required)" : "(Optional)"}
          </span>
        </span>
        <input
          type="file"
          accept=".pdf"
          onChange={(event) => setCvFile(event.target.files?.[0])}
          className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
        />
        <span className="mt-1 block text-xs text-neutral/60">
          {cvRequired
            ? "A CV is required for this assessment."
            : "Uploading your CV helps personalize the assessment."}
        </span>
      </label>

      <label className="block text-sm text-neutral">
        <span className="mb-1 block font-medium">
          {t("uploadId")} <span className="text-error">(Required)</span>
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/jpg"
          onChange={(event) => setIdCardFile(event.target.files?.[0])}
          className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
        />
        <span className="mt-1 block text-xs text-neutral/60">
          Upload a clear photo of your national ID card for identity
          verification. Accepted formats: JPG, PNG.
        </span>
      </label>

      <div className="space-y-3">
        <video
          ref={videoRef}
          className={`aspect-video w-full max-w-sm rounded-lg border border-border bg-black object-cover ${cameraReady ? "block" : "hidden"}`}
        />
        {!cameraReady && (
          <button
            type="button"
            onClick={() => void enableCamera()}
            disabled={!consent || loading}
            className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-neutral hover:bg-surface-muted disabled:opacity-50"
          >
            Enable camera
          </button>
        )}
      </div>

      {error && (
        <p className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void handleContinue()}
          disabled={loading || !consent}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-60 disabled:opacity-50"
        >
          {loading ? "…" : t("startAssessment")}
        </button>
      </div>
    </main>
  );
}
