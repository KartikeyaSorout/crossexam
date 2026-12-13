import { useEffect, useRef } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Flag,
  FlaskConical,
  HelpCircle,
  Network,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Wrench,
  X,
} from "lucide-react";
import type { SandboxRunResult, SessionState, TurnVerdict } from "../types";

export type CenterTab = "viva" | "sandbox" | "graph" | "repair";

interface VivaOverlayProps {
  session: SessionState | null;
  activeTab: CenterTab;
  onChangeTab: (tab: CenterTab) => void;
  onClose: () => void;
  onOpenTrace: () => void;
  submitting: boolean;
  sandboxRunning: boolean;
  sandboxRuns: { original: SandboxRunResult; mutated: SandboxRunResult } | null;
  vivaInput: string;
  onChangeVivaInput: (val: string) => void;
  onSubmitAnswer: (answer: string, requestScaffold?: boolean) => Promise<void>;
  onFinishSession: () => Promise<void>;
  onRunSandbox: () => Promise<void>;
  onQuickStart: () => void;
}

function renderInlineCode(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-amber-200">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded bg-[#2c1b0a] border border-amber-500/30 px-1.5 py-0.5 font-mono text-[11px] text-amber-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function VerdictPill({ verdict }: { verdict: TurnVerdict }) {
  const isBluff = verdict.bluff_detected || verdict.verdict === "misconception";
  const isMastered = verdict.verdict === "mastered";

  return (
    <span
      className={`mt-1.5 inline-flex items-center gap-1 rounded border px-2 py-0.5 font-label text-[10px] tracking-wider uppercase ${
        isBluff
          ? "border-red-500/60 bg-red-950/75 text-red-200"
          : isMastered
          ? "border-emerald-500/60 bg-emerald-950/75 text-emerald-200"
          : "border-amber-500/60 bg-amber-950/75 text-amber-200"
      }`}
    >
      {isBluff ? (
        <ShieldAlert className="h-3 w-3" />
      ) : isMastered ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : (
        <AlertCircle className="h-3 w-3" />
      )}
      {verdict.verdict.replace("_", " ")} · {verdict.score}/100
    </span>
  );
}

export function VivaOverlay({
  session,
  activeTab,
  onChangeTab,
  onClose,
  onOpenTrace,
  submitting,
  sandboxRunning,
  sandboxRuns,
  vivaInput,
  onChangeVivaInput,
  onSubmitAnswer,
  onFinishSession,
  onRunSandbox,
  onQuickStart,
}: VivaOverlayProps) {
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages.length, activeTab]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = vivaInput.trim();
    if (!trimmed || submitting || !session || session.completed) return;
    onChangeVivaInput("");
    await onSubmitAnswer(trimmed, false);
  };

  const mutation = session?.active_mutation;
  const origRun = sandboxRuns?.original ?? mutation?.original_run;
  const mutRun = sandboxRuns?.mutated ?? mutation?.mutated_run;

  return (
    <div className="animate-fade-up absolute inset-2 z-20 rounded-md border-2 border-[#a88346] bg-[#191008]/95 backdrop-blur-sm shadow-[0_14px_36px_rgba(0,0,0,0.92)] flex flex-col overflow-hidden text-[#f5ebd6]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#5a411e] bg-[#24160b] px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: "viva" as const, label: "VIVA EXAMINER", icon: Activity },
            { id: "sandbox" as const, label: "FAULT SANDBOX", icon: FlaskConical },
            { id: "graph" as const, label: "MASTERY GRAPH", icon: Network },
            { id: "repair" as const, label: "REPAIR PLAN", icon: Wrench },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 font-label text-[9.5px] font-bold tracking-[0.08em] cursor-pointer ${
                  active
                    ? "brass-button brass-button-active ring-1 ring-amber-200/80"
                    : "brass-button opacity-85"
                }`}
              >
                <Icon className="h-3 w-3" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {session && (
            <button
              type="button"
              onClick={onOpenTrace}
              title="Inspect Agent Telemetry Trace"
              className="brass-button rounded px-2 py-1 font-label text-[9px] font-bold tracking-wider inline-flex items-center gap-1 cursor-pointer"
            >
              <Terminal className="h-2.5 w-2.5" />
              TRACE
            </button>
          )}
          {session && !session.completed && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onFinishSession()}
              className="crimson-backlit rounded px-2 py-1 font-label text-[9px] font-bold tracking-wider inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Flag className="h-2.5 w-2.5" />
              FINISH
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Minimize to Polygraph Chart"
            className="brass-button rounded p-1 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      {!session ? (
        <div className="flex-1 flex flex-col items-center justify-center p-5 text-center space-y-3">
          <div className="font-brass text-base font-bold tracking-wider text-amber-200">
            POLYGRAPH READY FOR INTERROGATION
          </div>
          <p className="text-xs text-[#cbb58f] max-w-sm leading-relaxed">
            Click <span className="text-amber-300 font-semibold">Execute Interrogation</span> on the right console to analyze the code in the CRT monitor, or flip a preset module on the left.
          </p>
          <button
            type="button"
            onClick={onQuickStart}
            className="crimson-backlit rounded px-4 py-1.5 font-label text-xs font-bold tracking-wider cursor-pointer"
          >
            START INTERROGATION NOW
          </button>
        </div>
      ) : activeTab === "viva" ? (
        <>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {session.messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === "student" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-lg px-3 py-2 text-xs leading-relaxed border ${
                    m.role === "student"
                      ? "bg-[#2c1d0f] border-amber-500/40 text-amber-50"
                      : m.role === "system"
                      ? "bg-[#1d140c] border-[#5f4725] text-[#cbb58f] italic"
                      : "bg-[#22150c] border-[#8b6a35] text-[#f5ebd6]"
                  }`}
                >
                  <div className="font-label text-[9px] tracking-[0.14em] text-amber-400/90 uppercase mb-0.5">
                    {m.role === "student"
                      ? "CANDIDATE DEFENSE"
                      : m.role === "system"
                      ? "PROTOCOL LOG"
                      : `EXAMINER // ${m.probe_type ?? "SOCRATIC PROBE"}`}
                  </div>
                  <div className="whitespace-pre-wrap">{renderInlineCode(m.content)}</div>
                  {m.verdict && <VerdictPill verdict={m.verdict} />}
                </div>
              </div>
            ))}
            {submitting && (
              <div className="flex items-center gap-2 text-xs text-amber-300/90 px-2 py-1">
                <Sparkles className="h-3.5 w-3.5 animate-spin" />
                <span>Polygraph analyzing causal depth &amp; checking for bluffs...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="border-t border-[#5a411e] bg-[#1e1209] p-2.5 flex items-center gap-2"
          >
            <input
              type="text"
              value={vivaInput}
              onChange={(e) => onChangeVivaInput(e.target.value)}
              disabled={submitting || session.completed}
              placeholder={
                session.completed
                  ? "Session finalized — inspect Repair Plan."
                  : "Enter your causal defense..."
              }
              className="flex-1 rounded bg-[#0f0804] border border-[#6e5025] px-2.5 py-1.5 text-xs text-amber-100 placeholder-[#826b4a] focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={submitting || session.completed}
              onClick={() => void onSubmitAnswer("I need a hint to trace this.", true)}
              className="brass-button rounded px-2.5 py-1.5 font-label text-[10px] font-bold tracking-wider inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <HelpCircle className="h-3 w-3" />
              HINT
            </button>
            <button
              type="submit"
              disabled={submitting || session.completed || !vivaInput.trim()}
              className="crimson-backlit rounded px-3 py-1.5 font-label text-[10px] font-bold tracking-wider inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <Send className="h-3 w-3" />
              DEFEND
            </button>
          </form>
        </>
      ) : activeTab === "sandbox" ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
          {session.mode !== "code" || !mutation ? (
            <div className="text-center text-[#cbb58f] py-8">
              Sandbox fault injection is active for Python code sessions. Switch to{" "}
              <span className="text-amber-300 font-semibold">DSA LAB</span> or{" "}
              <span className="text-amber-300 font-semibold">RECURSION</span>.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#24160b] border border-amber-500/35 px-3 py-2">
                <div>
                  <div className="font-label text-[10px] tracking-wider text-amber-300 uppercase">
                    ACTIVE AST MUTATION (LINE {mutation.line_number})
                  </div>
                  <div className="text-xs text-amber-100">{mutation.description}</div>
                </div>
                <button
                  type="button"
                  disabled={sandboxRunning}
                  onClick={() => void onRunSandbox()}
                  className="crimson-backlit rounded px-3 py-1 font-label text-[10px] font-bold tracking-wider inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Play className="h-3 w-3" />
                  {sandboxRunning ? "EXECUTING..." : "RUN SANDBOX"}
                </button>
              </div>

              <div className="rounded bg-[#0d0704] border border-[#5a411e] p-2.5 font-mono text-[11px] space-y-0.5 overflow-x-auto">
                {mutation.diff_lines.map((dl, idx) => (
                  <div
                    key={idx}
                    className={`px-2 py-0.5 rounded ${
                      dl.type === "removed"
                        ? "bg-red-950/60 text-red-300"
                        : dl.type === "added"
                        ? "bg-emerald-950/60 text-emerald-300"
                        : "text-[#b8a382]"
                    }`}
                  >
                    <span className="inline-block w-6 opacity-50 select-none">
                      {dl.orig_line ?? dl.mut_line ?? ""}
                    </span>
                    <span className="inline-block w-4 font-bold select-none">
                      {dl.type === "removed" ? "-" : dl.type === "added" ? "+" : " "}
                    </span>
                    {dl.text}
                  </div>
                ))}
              </div>

              {(origRun || mutRun) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded bg-[#0f1912] border border-emerald-700/50 p-2.5">
                    <div className="font-label text-[10px] tracking-wider text-emerald-300 mb-1">
                      ORIGINAL ({origRun?.duration_ms ?? 0}ms)
                    </div>
                    <pre className="font-mono text-[10.5px] text-emerald-100 whitespace-pre-wrap">
                      {origRun?.stdout || origRun?.stderr || "(no output)"}
                    </pre>
                  </div>
                  <div className="rounded bg-[#1e0d0d] border border-red-700/50 p-2.5">
                    <div className="font-label text-[10px] tracking-wider text-red-300 mb-1">
                      MUTATED ({mutRun?.duration_ms ?? 0}ms)
                    </div>
                    <pre className="font-mono text-[10.5px] text-red-100 whitespace-pre-wrap">
                      {mutRun?.stdout || mutRun?.stderr || "(no output)"}
                    </pre>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : activeTab === "graph" ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {session.concepts.map((c, idx) => {
              const isActive = c.id === session.active_concept_id;
              const badgeColor =
                c.status === "mastered"
                  ? "border-emerald-500/60 bg-emerald-950/60 text-emerald-200"
                  : c.status === "weak"
                  ? "border-red-500/60 bg-red-950/60 text-red-200"
                  : c.status === "developing"
                  ? "border-amber-500/60 bg-amber-950/60 text-amber-200"
                  : "border-[#6e5025] bg-[#1f130a] text-[#cbb58f]";
              return (
                <div
                  key={c.id}
                  className={`rounded border p-2.5 transition ${
                    isActive
                      ? "border-amber-400 bg-[#2a1a0d]"
                      : "border-[#5a411e] bg-[#1c1008]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-label text-xs font-bold text-amber-100 truncate">
                      #{idx + 1} {c.title}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-label text-[9px] uppercase ${badgeColor}`}
                    >
                      {c.status} · {c.mastery_score}%
                    </span>
                  </div>
                  <p className="text-[10.5px] text-[#c7b18c] leading-snug">{c.summary}</p>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {session.repair_plan.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center space-y-2.5">
              <div className="text-xs text-[#cbb58f] max-w-sm">
                Finalize the interrogation to synthesize a prioritized 15-minute targeted repair plan.
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void onFinishSession()}
                className="crimson-backlit rounded px-4 py-1.5 font-label text-xs font-bold tracking-wider cursor-pointer disabled:opacity-50"
              >
                GENERATE 15-MIN REPAIR PLAN
              </button>
            </div>
          ) : (
            session.repair_plan.map((item) => (
              <div
                key={item.concept_id}
                className="rounded border border-[#6e5025] bg-[#1f130a] p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-label text-xs font-bold text-amber-200">
                    {item.concept_title}
                  </span>
                  <span className="font-mono text-[10px] text-amber-400">
                    {item.priority.toUpperCase()} · {item.estimated_minutes} min
                  </span>
                </div>
                <div className="text-[11px] text-red-300/90">{item.issue_diagnosed}</div>
                <div className="text-[11px] text-emerald-200/90">{item.action_drill}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
