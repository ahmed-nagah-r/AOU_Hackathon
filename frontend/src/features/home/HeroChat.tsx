function ChatMessage({ from, text }: { from: "ai" | "learner"; text: string }) {
  const isAi = from === "ai";
  return (
    <div className={`flex items-end gap-2 ${isAi ? "justify-start" : "justify-end"}`}>
      {isAi && (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-label-sm text-on-primary">
          M
        </span>
      )}
      <div
        className={
          isAi
            ? "max-w-[75%] rounded-2xl rounded-tl-sm bg-surface-container-low px-4 py-3 text-body-sm text-on-surface"
            : "max-w-[75%] rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-body-sm text-on-primary"
        }
      >
        {text}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-end gap-2">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-label-sm text-on-primary">
        M
      </span>
      <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm bg-surface-container-low px-4 py-4">
        <span
          className="h-2 w-2 animate-bounce rounded-full bg-outline"
          style={{ animationDelay: "0ms" }}
        />
        <span
          className="h-2 w-2 animate-bounce rounded-full bg-outline"
          style={{ animationDelay: "150ms" }}
        />
        <span
          className="h-2 w-2 animate-bounce rounded-full bg-outline"
          style={{ animationDelay: "300ms" }}
        />
      </div>
    </div>
  );
}

export function HeroChat() {
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-border-base bg-white shadow-card">
      <div className="flex items-center justify-between border-b border-border-base px-6 py-4">
        <span className="text-label-lg text-on-surface">Masaar Assessment</span>
        <span className="rounded-full bg-primary-20 px-3 py-1 text-label-sm text-primary">
          Intermediate &rarr; Advanced
        </span>
      </div>
      <div className="flex flex-col gap-4 px-6 py-6">
        <ChatMessage
          from="ai"
          text="Let's start with a scenario. Your team needs to ship a feature by Friday but the API you depend on has a rate limit of 150 calls per day. How would you approach this?"
        />
        <ChatMessage
          from="learner"
          text="I would map out how many calls we need, then batch them across the three days to stay within the limit."
        />
        <ChatMessage
          from="ai"
          text="Good approach. One follow-up — what would you do if the batching still isn't enough and you hit the limit on day two?"
        />
        <TypingIndicator />
      </div>
    </div>
  );
}
