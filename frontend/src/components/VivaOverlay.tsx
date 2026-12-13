import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Flag,
  FlaskConical,
  FolderOpen,
  HelpCircle,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Network,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Wrench,
  X,
} from "lucide-react";
import type { PresetItem, SandboxRunResult, SessionState, TurnVerdict } from "../types";

export type CenterTab = "viva" | "sandbox" | "graph" | "repair";

interface SpeechRecognitionAlternative {
  transcript: string;
}
interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternative;
}
interface SpeechRecognitionEvent extends Event {
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResult;
  };
}
interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((ev: Event) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

interface VivaOverlayProps {
  session: SessionState | null;
  presets: PresetItem[];
  loadingSession: boolean;
  activeTab: CenterTab;
  expanded: boolean;
  highlightedConceptIdx: number | null;
  strictnessLabel: string;
  onToggleExpand: () => void;
  onChangeTab: (tab: CenterTab) => void;
  onClose: () => void;
  onOpenTrace: () => void;
  onOpenDossiers: () => void;
  onLaunchPreset: (preset: PresetItem) => Promise<void>;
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

function buildSampleDefense(session: SessionState): string {
  const mut = session.active_mutation;
  if (session.mode === "code" && mut) {
    if (mut.original_line.includes("<=") && mut.mutated_line.includes("<")) {
      return "Changing <= to < skips the boundary case when left == right, so single-element inputs like binary_search([7], 7) fail and return -1.";
    }
    if (mut.original_line.includes("None") || session.source_content.includes("count_ways")) {
      return "Removing or altering the base case return value corrupts every recursive sum upward because n==0 must return 1 valid empty way to count combinations accurately.";
    }
    return `Mutating line ${mut.line_number} from '${mut.original_line}' to '${mut.mutated_line}' breaks edge-case convergence and alters the runtime output.`;
  }
  return "Because all four Coffman conditions must hold simultaneously; if circular wait or hold-and-wait is broken, processes cannot permanently block in a cycle.";
}

function buildMarkdownExport(session: SessionState): string {
  const lines: string[] = [
    `# CrossExam Report — ${session.title}`,
    `- **Mode:** ${session.mode.toUpperCase()} (${session.language})`,
    `- **Readiness Score:** ${session.readiness_score}%`,
    `- **Engine:** ${session.engine_used}`,
    "",
    "## Concept Mastery Map",
    ...session.concepts.map(
      (c) =>
        `- **${c.title}** — \`${c.status.toUpperCase()}\` (${c.mastery_score}%)${
          c.last_feedback ? `\n  - Note: ${c.last_feedback}` : ""
        }`
    ),
    "",
    "## Targeted Repair Plan",
    ...(session.repair_plan.length
      ? session.repair_plan.map(
          (r) =>
            `### [${r.priority.toUpperCase()}] ${r.concept_title} (${r.estimated_minutes} min)\n- **Gap:** ${r.issue_diagnosed}\n- **Drill:** ${r.action_drill}\n- **Core Rule:** ${r.reference_hint}\n`
        )
      : ["_Session not finalized yet._"]),
    "## Viva Transcript",
    ...session.messages.map(
      (m) =>
        `### ${m.role.toUpperCase()}${m.probe_type ? ` (${m.probe_type})` : ""}\n${m.content}${
          m.verdict ? `\n> Verdict: ${m.verdict.verdict} (${m.verdict.score}/100)` : ""
        }\n`
    ),
  ];
  return lines.join("\n");
}

export function VivaOverlay({
  session,
  presets,
  loadingSession,
  activeTab,
  expanded,
  highlightedConceptIdx,
  strictnessLabel,
  onToggleExpand,
  onChangeTab,
  onClose,
  onOpenTrace,
  onOpenDossiers,
  onLaunchPreset,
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
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const [listening, setListening] = useState(false);
  const [completedDrills, setCompletedDrills] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const speechCtor =
    typeof window !== "undefined"
      ? (window as unknown as Record<string, new () => SpeechRecognitionInstance>).SpeechRecognition ||
        (window as unknown as Record<string, new () => SpeechRecognitionInstance>)
          .webkitSpeechRecognition
      : undefined;

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages.length, activeTab]);

  useEffect(() => {
    setCompletedDrills({});
  }, [session?.id]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const handleToggleVoice = () => {
    if (!speechCtor) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new speechCtor();
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.continuous = false;
    const baseText = vivaInput.trim() ? `${vivaInput.trim()} ` : "";
    rec.onresult = (ev: SpeechRecognitionEvent) => {
      let transcript = "";
      for (let i = 0; i < ev.results.length; i++) {
        transcript += ev.results[i][0]?.transcript ?? "";
      }
      onChangeVivaInput((baseText + transcript).trimStart());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = vivaInput.trim();
    if (!trimmed || submitting || !session || session.completed) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }
    onChangeVivaInput("");
    await onSubmitAnswer(trimmed, false);
  };

  const handleCopyReport = async () => {
    if (!session) return;
    await navigator.clipboard.writeText(buildMarkdownExport(session));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadReport = () => {
    if (!session) return;
    const blob = new Blob([buildMarkdownExport(session)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${session.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-repair-plan.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const mutation = session?.active_mutation;
  const origRun = sandboxRuns?.original ?? mutation?.original_run;
  const mutRun = sandboxRuns?.mutated ?? mutation?.mutated_run;
  const showQuickChips = Boolean(session && !session.completed && session.messages.length <= 2);

  const containerClass = expanded
    ? "animate-fade-up fixed inset-3 sm:inset-6 z-40 rounded-xl border-2 border-[#c8a25a] bg-[#191008]/98 backdrop-blur-md shadow-[0_24px_80px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden text-[#f5ebd6]"
    : "animate-fade-up absolute inset-2 z-20 rounded-md border-2 border-[#a88346] bg-[#191008]/95 backdrop-blur-sm shadow-[0_14px_36px_rgba(0,0,0,0.92)] flex flex-col overflow-hidden text-[#f5ebd6]";

  return (
    <>
      {expanded && (
        <div
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs"
          onClick={onToggleExpand}
        />
      )}
      <div className={containerClass}>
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
              <span className="hidden sm:inline-block rounded border border-[#5a411e] bg-[#140b05] px-2 py-0.5 font-mono text-[9.5px] text-amber-300/90">
                MODE: {strictnessLabel}
              </span>
            )}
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
              onClick={onToggleExpand}
              title={expanded ? "Restore to Console Window" : "Expand Viva Deck"}
              className="brass-button rounded p-1 cursor-pointer"
            >
              {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Minimize to Polygraph Chart (Esc)"
              className="brass-button rounded p-1 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!session ? (
          <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center p-4 sm:p-6 text-center space-y-4">
            <div className="space-y-1.5">
              <div className="font-brass text-base sm:text-lg font-bold tracking-wider text-amber-200">
                WELCOME TO CROSSEXAM // QUICK START
              </div>
              <p className="text-xs text-[#cbb58f] max-w-md mx-auto leading-relaxed">
                CrossExam stress-tests your understanding by breaking your code in a sandbox,
                catching vague bluffs, and building a 15-minute repair plan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full max-w-xl text-left">
              {[
                { step: "01", title: "Pick Material", desc: "Choose a lab preset below, paste code, or upload a .py / .pdf." },
                { step: "02", title: "Defend Reasoning", desc: "Predict what breaks in the Fault Sandbox (type or use Voice Mic)." },
                { step: "03", title: "Repair Weak Spots", desc: "Inspect your Mastery Graph and export a 15-min drill plan." },
              ].map((s) => (
                <div
                  key={s.step}
                  className="rounded border border-[#5a411e] bg-[#140b05]/90 p-2.5 space-y-0.5"
                >
                  <div className="font-mono text-[10px] text-amber-400 font-bold">STEP {s.step}</div>
                  <div className="font-label text-xs font-bold text-amber-100">{s.title}</div>
                  <div className="text-[10.5px] text-[#cbb58f] leading-snug">{s.desc}</div>
                </div>
              ))}
            </div>

            {presets.length > 0 && (
              <div className="w-full max-w-xl space-y-1.5">
                <div className="font-label text-[10px] tracking-[0.14em] text-amber-300/80 uppercase">
                  1-Click Lab Presets
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {presets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={loadingSession}
                      onClick={() => void onLaunchPreset(p)}
                      className="rounded border border-[#7b5d2f] bg-[#26160b] hover:border-amber-400 p-2 text-left transition cursor-pointer disabled:opacity-50"
                    >
                      <div className="font-label text-[11px] font-bold text-amber-200 truncate">
                        {p.title}
                      </div>
                      <div className="text-[9.5px] text-[#cbb58f] mt-0.5 line-clamp-2">
                        {p.subtitle}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                disabled={loadingSession}
                onClick={onQuickStart}
                className="crimson-backlit rounded px-4 py-1.5 font-label text-xs font-bold tracking-wider cursor-pointer disabled:opacity-50"
              >
                {loadingSession ? "INITIALIZING..." : "START DSA LAB NOW"}
              </button>
              <button
                type="button"
                onClick={onOpenDossiers}
                className="brass-button rounded px-3 py-1.5 font-label text-xs font-bold tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                PASTE OR UPLOAD PDF/.PY
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-[11px] text-[#cbb58f] underline hover:text-amber-200 cursor-pointer px-2"
              >
                Minimize to View Polygraph
              </button>
            </div>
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

            {showQuickChips && (
              <div className="border-t border-[#432f16] bg-[#170e07] px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="font-label text-[#a99270] uppercase tracking-wider">Quick try:</span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onChangeVivaInput("it just works because it is standard")}
                  className="rounded border border-red-700/50 bg-red-950/40 hover:bg-red-900/50 px-2 py-0.5 text-red-200 transition cursor-pointer"
                >
                  Test Bluff Detection
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onChangeVivaInput(buildSampleDefense(session))}
                  className="rounded border border-emerald-700/50 bg-emerald-950/40 hover:bg-emerald-900/50 px-2 py-0.5 text-emerald-200 transition cursor-pointer"
                >
                  Fill Sample Causal Defense
                </button>
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="border-t border-[#5a411e] bg-[#1e1209] p-2.5 flex items-end gap-2"
            >
              <textarea
                rows={expanded ? 3 : 2}
                value={vivaInput}
                onChange={(e) => onChangeVivaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                disabled={submitting || session.completed}
                placeholder={
                  session.completed
                    ? "Session finalized — inspect or export your Repair Plan."
                    : "Defend your reasoning (explain WHY or what fails at runtime)... Enter to send, Shift+Enter for new line"
                }
                className="flex-1 resize-none rounded bg-[#0f0804] border border-[#6e5025] px-2.5 py-1.5 text-xs text-amber-100 placeholder-[#826b4a] focus:border-amber-400 focus:outline-none"
              />
              {speechCtor && (
                <button
                  type="button"
                  disabled={submitting || session.completed}
                  onClick={handleToggleVoice}
                  title={listening ? "Stop voice recording" : "Speak your viva defense (Voice Input)"}
                  className={`rounded px-2.5 py-2 font-label text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 ${
                    listening
                      ? "bg-red-700 text-white animate-pulse border border-red-400"
                      : "brass-button"
                  }`}
                >
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                </button>
              )}
              <button
                type="button"
                disabled={submitting || session.completed}
                onClick={() => void onSubmitAnswer("I need a hint to trace this.", true)}
                title="Request a guided scaffold hint"
                className="brass-button rounded px-2.5 py-2 font-label text-[10px] font-bold tracking-wider inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                HINT
              </button>
              <button
                type="submit"
                disabled={submitting || session.completed || !vivaInput.trim()}
                className="crimson-backlit rounded px-3 py-2 font-label text-[10px] font-bold tracking-wider inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" />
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
                const isHighlighted = highlightedConceptIdx === idx;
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
                      isHighlighted
                        ? "border-amber-300 bg-[#32200e] ring-1 ring-amber-300/60"
                        : isActive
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
                    {c.last_feedback && (
                      <p className="mt-1.5 pt-1.5 border-t border-[#4b3518] text-[10px] text-amber-300/90">
                        Diagnosis: {c.last_feedback}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {session.repair_plan.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#5a411e] bg-[#140b05] px-2.5 py-1.5">
                <span className="text-[11px] text-[#cbb58f]">
                  Readiness: <strong className="text-amber-300">{session.readiness_score}%</strong> · Check off drills as you finish them
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyReport()}
                    className="brass-button rounded px-2 py-1 font-label text-[9.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                    {copied ? "COPIED" : "COPY MD"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadReport}
                    className="brass-button rounded px-2 py-1 font-label text-[9.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    EXPORT .MD
                  </button>
                </div>
              </div>
            )}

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
              session.repair_plan.map((item) => {
                const done = Boolean(completedDrills[item.concept_id]);
                return (
                  <label
                    key={item.concept_id}
                    className={`block rounded border p-2.5 space-y-1.5 cursor-pointer transition ${
                      done
                        ? "border-emerald-700/50 bg-[#121e16] opacity-75"
                        : "border-[#6e5025] bg-[#1f130a] hover:border-amber-500/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={() =>
                            setCompletedDrills((prev) => ({
                              ...prev,
                              [item.concept_id]: !prev[item.concept_id],
                            }))
                          }
                          className="accent-amber-500"
                        />
                        <span
                          className={`font-label text-xs font-bold ${
                            done ? "line-through text-emerald-200" : "text-amber-200"
                          }`}
                        >
                          {item.concept_title}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-amber-400">
                        {item.priority.toUpperCase()} · {item.estimated_minutes} min
                      </span>
                    </div>
                    <div className="text-[11px] text-red-300/90 pl-5">
                      <strong className="text-[#e7d7b9]">Diagnosed Gap:</strong> {item.issue_diagnosed}
                    </div>
                    <div className="text-[11px] text-emerald-200/90 pl-5">
                      <strong className="text-emerald-300">Action Drill:</strong> {item.action_drill}
                    </div>
                  </label>
                );
              })
            )}
          </div>
        )}
      </div>
    </>
  );
}
