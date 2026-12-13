import { useEffect, useRef, useState } from "react";
import {
  Send,
  ShieldAlert,
  Sparkles,
  HelpCircle,
  CheckCircle2,
  AlertCircle,
  Flag,
  Bot,
  User,
} from "lucide-react";
import type { SessionState, TurnVerdict } from "../types";
import { useSpotlightRef } from "../hooks/usePointerTracker";

interface InterrogationChatProps {
  session: SessionState;
  submitting: boolean;
  onSubmitAnswer: (answer: string, requestScaffold?: boolean) => Promise<void>;
  onFinishSession: () => Promise<void>;
}

function VerdictBadge({ verdict }: { verdict: TurnVerdict }) {
  const styles: Record<TurnVerdict["verdict"], string> = {
    mastered: "border-teal-400/40 bg-teal-500/15 text-teal-200",
    partial: "border-amber-400/40 bg-amber-400/15 text-amber-200",
    bluff_detected: "border-rose-500/50 bg-rose-500/20 text-rose-200",
    misconception: "border-orange-500/40 bg-orange-500/15 text-orange-200",
  };

  const labels: Record<TurnVerdict["verdict"], string> = {
    mastered: "Mastered",
    partial: "Partial Understanding",
    bluff_detected: "Bluff Detected",
    misconception: "Misconception",
  };

  return (
    <div
      className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles[verdict.verdict]}`}
    >
      {verdict.bluff_detected ? (
        <ShieldAlert className="h-3 w-3" />
      ) : verdict.verdict === "mastered" ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : (
        <AlertCircle className="h-3 w-3" />
      )}
      <span>{labels[verdict.verdict]}</span>
      <span className="opacity-75">· {verdict.score}/100</span>
    </div>
  );
}

function renderInlineCode(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded bg-slate-800/90 border border-teal-400/15 px-1.5 py-0.5 font-mono text-[12px] text-teal-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function InterrogationChat({
  session,
  submitting,
  onSubmitAnswer,
  onFinishSession,
}: InterrogationChatProps) {
  const panelRef = useSpotlightRef<HTMLElement>();
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session.messages.length]);

  const activeConcept = session.concepts.find((c) => c.id === session.active_concept_id);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || submitting || session.completed) return;
    setInput("");
    await onSubmitAnswer(trimmed, false);
  };

  return (
    <section
      ref={panelRef}
      className="spotlight-surface animate-fade-up flex h-full flex-col rounded-2xl border border-teal-400/20 bg-[#050e1a]/95 overflow-hidden shadow-xl shadow-black/40"
    >
      <div className="flex items-center justify-between border-b border-slate-800/90 bg-[#061220] px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-teal-400 shrink-0" />
            <h2 className="truncate text-sm font-semibold text-white">
              Socratic Viva Interrogation
            </h2>
          </div>
          {activeConcept && !session.completed && (
            <p className="truncate text-xs text-slate-400 mt-0.5">
              Active target:{" "}
              <span className="text-teal-300 font-medium">{activeConcept.title}</span>
            </p>
          )}
        </div>

        {!session.completed && (
          <button
            type="button"
            onClick={onFinishSession}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-500/10 hover:bg-teal-500/20 px-3 py-1.5 text-xs font-semibold text-teal-200 transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            <Flag className="h-3.5 w-3.5 text-teal-300" />
            Finish & Repair
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {session.messages.map((msg) => {
          const isExaminer = msg.role === "examiner";
          return (
            <div
              key={msg.id}
              className={`animate-fade-up flex gap-3 ${isExaminer ? "justify-start" : "justify-end"}`}
            >
              {isExaminer && (
                <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-teal-400/30 bg-teal-500/15 text-teal-300">
                  <Bot className="h-4 w-4" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed transition-all ${
                  isExaminer
                    ? "rounded-tl-sm border border-slate-800/90 bg-[#02060d]/90 text-slate-200"
                    : "rounded-tr-sm border border-teal-400/30 bg-teal-500/15 text-teal-50"
                }`}
              >
                {isExaminer && msg.probe_type && (
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="rounded-full bg-teal-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-300 border border-teal-400/25">
                      {msg.probe_type}
                    </span>
                  </div>
                )}

                <div className="space-y-2 whitespace-pre-wrap">
                  {msg.content.split("\n\n").map((para, idx) => (
                    <p key={idx}>{renderInlineCode(para)}</p>
                  ))}
                </div>

                {msg.verdict && <VerdictBadge verdict={msg.verdict} />}
              </div>

              {!isExaminer && (
                <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          );
        })}

        {submitting && (
          <div className="flex items-center gap-2.5 text-xs text-teal-300/90 pl-11">
            <span className="inline-block h-2 w-2 rounded-full bg-teal-400 animate-ping" />
            CrossExam agent is evaluating reasoning & updating mastery graph...
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSend}
        className="border-t border-slate-800/90 bg-[#061220] p-3.5 space-y-2"
      >
        <div className="flex gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend(e);
              }
            }}
            disabled={submitting || session.completed}
            placeholder={
              session.completed
                ? "Session complete — review your Repair Plan on the right or start a new session."
                : "Defend your reasoning (explain WHY or what fails at runtime)... Enter to send"
            }
            className="flex-1 resize-none rounded-xl border border-slate-800 bg-[#02060d] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-400/60 focus:outline-none transition disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={submitting || session.completed || !input.trim()}
            className="inline-flex items-center justify-center rounded-xl bg-[#facc15] hover:bg-[#fde047] disabled:opacity-40 px-4 text-slate-950 font-bold shadow-[0_0_16px_rgba(250,204,21,0.2)] transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>

        {!session.completed && (
          <div className="flex items-center justify-between text-xs text-slate-400">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onSubmitAnswer("I need a guided hint on this step.", true)}
              className="inline-flex items-center gap-1.5 text-amber-300/90 hover:text-amber-200 transition cursor-pointer disabled:opacity-50"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              I'm stuck — scaffold down
            </button>
            <span className="text-[11px] text-slate-500">
              Tip: Short vague answers trigger bluff detection
            </span>
          </div>
        )}
      </form>
    </section>
  );
}
