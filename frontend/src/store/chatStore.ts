import { create } from "zustand";

import type { ChatMessage, ToolType } from "@/types/chat";
import { completeSession, submitResponse } from "@/lib/session-api";
import type { NextToolInfo } from "@/lib/session-api";

let nextId = 1;
function genId(): string {
  return `chat-${nextId++}-${Date.now()}`;
}

export interface ChatState {
  messages: ChatMessage[];
  sessionId: string | null;
  accessToken: string | null;
  currentTool: ToolType | null;
  currentToolInfo: NextToolInfo | null;
  isComplete: boolean;
  advancingInFlight: boolean;

  appendMessage: (msg: ChatMessage) => void;
  pushUserAnswer: (tool: ToolType, summary: string) => string;
  pushToolQuestion: (
    tool: ToolType,
    payload: unknown,
    questionIndex: number,
    totalForTool: number,
    difficulty?: string,
    timeLimitSeconds?: number | null,
  ) => string;
  pushTransition: (text: string) => void;
  markAnswered: (messageId: string) => void;
  rollbackPreviewSubmit: (toolQuestionMessageId: string) => void;
  setSession: (sessionId: string, accessToken: string) => void;
  setCurrentTool: (tool: ToolType | null, info: NextToolInfo | null) => void;
  setIsComplete: (complete: boolean) => void;
  advanceExaminer: () => Promise<ExaminerAdvanceResult>;
  reset: () => void;
}

export interface ExaminerAdvanceResult {
  nextTool: ToolType | null;
  nextToolInfo: NextToolInfo | null;
  isComplete: boolean;
}

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  sessionId: null,
  accessToken: null,
  currentTool: null,
  currentToolInfo: null,
  isComplete: false,
  advancingInFlight: false,

  appendMessage: (msg) =>
    set((s) => ({ messages: [...s.messages, msg] })),

  pushUserAnswer: (tool, summary) => {
    const id = genId();
    const msg: ChatMessage = {
      id,
      kind: "user_answer",
      role: "user",
      createdAt: Date.now(),
      tool,
      summary,
    };
    set((s) => ({ messages: [...s.messages, msg] }));
    return id;
  },

  pushToolQuestion: (tool, payload, questionIndex, totalForTool, difficulty, timeLimitSeconds) => {
    const id = genId();
    const msg: ChatMessage = {
      id,
      kind: "tool_question",
      role: "assistant",
      createdAt: Date.now(),
      tool,
      questionIndex,
      totalForTool,
      difficulty,
      timeLimitSeconds,
      status: "ready",
      payload,
    };
    set((s) => ({
      messages: [...s.messages, msg],
      currentTool: tool,
    }));
    return id;
  },

  pushTransition: (text) => {
    const msg: ChatMessage = {
      id: genId(),
      kind: "text",
      role: "assistant",
      createdAt: Date.now(),
      text,
    };
    set((s) => ({ messages: [...s.messages, msg] }));
  },

  markAnswered: (messageId) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === messageId && m.kind === "tool_question"
          ? { ...m, status: "answered" as const }
          : m,
      ),
    })),

  rollbackPreviewSubmit: (toolQuestionMessageId) =>
    set((s) => {
      const messages = [...s.messages];
      while (messages.length > 0) {
        const last = messages[messages.length - 1];
        if (last.kind === "text" || last.kind === "user_answer") {
          messages.pop();
          continue;
        }
        break;
      }
      return {
        messages: messages.map((m) =>
          m.id === toolQuestionMessageId && m.kind === "tool_question"
            ? { ...m, status: "ready" as const }
            : m,
        ),
      };
    }),

  setSession: (sessionId, accessToken) => set({ sessionId, accessToken }),

  setCurrentTool: (tool, info) => set({ currentTool: tool, currentToolInfo: info }),

  setIsComplete: (complete) => set({ isComplete: complete }),

  advanceExaminer: async () => {
    const { sessionId, accessToken, currentTool, advancingInFlight } = get();
    if (advancingInFlight) {
      throw new Error("Advance already in progress");
    }
    if (!sessionId || !accessToken || !currentTool) {
      throw new Error("Cannot advance: missing session or current tool");
    }

    set({ advancingInFlight: true });
    try {
      const res = await submitResponse(
        sessionId,
        currentTool,
        "complete_tool",
        accessToken,
      );

      const nextTool = res.current_tool as ToolType | null;
      const nextInfo = res.next_tool_info;

      set({
        currentTool: nextTool,
        currentToolInfo: nextInfo,
      });

      if (res.is_complete) {
        await completeSession(sessionId, accessToken);
        set({ isComplete: true });
      }

      return { nextTool, nextToolInfo: nextInfo, isComplete: res.is_complete };
    } finally {
      set({ advancingInFlight: false });
    }
  },

  reset: () =>
    set({
      messages: [],
      sessionId: null,
      accessToken: null,
      currentTool: null,
      currentToolInfo: null,
      isComplete: false,
      advancingInFlight: false,
    }),
}));
