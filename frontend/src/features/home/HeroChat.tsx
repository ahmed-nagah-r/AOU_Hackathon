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
        <span className="text-label-lg text-on-surface">Green skills · Arabic demo</span>
        <span className="rounded-full bg-primary-20 px-3 py-1 text-label-sm text-primary">
          Adaptive
        </span>
      </div>
      <div className="flex flex-col gap-4 px-6 py-6">
        <ChatMessage
          from="ai"
          text="A desalination plant must cut energy use 12% this quarter without reducing output. Which lever would you try first, and how would you measure success?"
        />
        <ChatMessage
          from="learner"
          text="I'd baseline kWh per cubic meter, then trial pump scheduling against demand peaks and track the same KPI weekly."
        />
        <ChatMessage
          from="ai"
          text="Next: in Arabic — كيف توازن بين كفاءة الطاقة والمياه عند استخدام أدوات الذكاء الاصطناعي؟"
        />
        <TypingIndicator />
      </div>
    </div>
  );
}
