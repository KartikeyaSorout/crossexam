import { useState } from "react";
import { Code2, FileText, FlaskConical, Play, AlertTriangle, CheckCircle2, EyeOff } from "lucide-react";
import type { SandboxRunResult, SessionState } from "../types";
import { runSandbox } from "../api";
import { useSpotlightRef } from "../hooks/usePointerTracker";

interface SandboxPanelProps {
  session: SessionState;
}

export function SandboxPanel({ session }: SandboxPanelProps) {
  const panelRef = useSpotlightRef<HTMLElement>();
  const mutation = session.active_mutation;
  const hasMutation = session.mode === "code" && Boolean(mutation);
  const [view, setView] = useState<"diff" | "source">(hasMutation ? "diff" : "source");
  const [liveRuns, setLiveRuns] = useState<{
    original: SandboxRunResult;
    mutated: SandboxRunResult;
  } | null>(null);
  const [running, setRunning] = useState(false);

  const handleRunSandbox = async () => {
    if (!mutation) return;
    setRunning(true);
    try {
      const res = await runSandbox({
        originalCode: session.source_content,
        mutatedCode: mutation.mutated_code,
        testHarness: mutation.test_harness,
      });
      setLiveRuns(res);
    } finally {
      setRunning(false);
    }
  };

  const origRun = liveRuns?.original ?? mutation?.original_run;
  const mutRun = liveRuns?.mutated ?? mutation?.mutated_run;
  const canSeeOutput = Boolean(mutation?.revealed || liveRuns);

  return (
    <section
      ref={panelRef}
      className="spotlight-surface animate-fade-up flex h-full flex-col rounded-2xl border border-teal-400/20 bg-[#050e1a]/95 overflow-hidden shadow-xl shadow-black/40"
    >
      <div className="flex items-center justify-between border-b border-slate-800/90 px-4 py-3 bg-[#061220]">
        <div className="flex items-center gap-2">
          {session.mode === "code" ? (
            <Code2 className="h-4 w-4 text-teal-400" />
          ) : (
            <FileText className="h-4 w-4 text-emerald-400" />
          )}
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            {session.mode === "code" ? "Code & Sandbox Diff" : "Study Notes Artifact"}
          </span>
        </div>

        {hasMutation && (
          <div className="flex items-center gap-1 rounded-full bg-[#02060d] p-0.5 border border-slate-800">
            <button
              type="button"
              onClick={() => setView("diff")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-200 cursor-pointer ${
                view === "diff"
                  ? "bg-teal-500/25 text-teal-200 border border-teal-400/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Fault Diff
            </button>
            <button
              type="button"
              onClick={() => setView("source")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-200 cursor-pointer ${
                view === "source"
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Original
            </button>
          </div>
        )}
      </div>

      {hasMutation && mutation && view === "diff" && (
        <div className="border-b border-amber-400/20 bg-amber-400/10 px-4 py-2.5 flex items-start gap-2">
          <FlaskConical className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-100/90 leading-relaxed">
            <span className="font-semibold text-amber-300">
              Active Mutation (Line {mutation.line_number}):
            </span>{" "}
            {mutation.description}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto p-3.5 font-mono text-xs leading-6 bg-[#02060d]/70">
        {session.mode === "notes" ? (
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-300">
            {session.source_content}
          </pre>
        ) : view === "diff" && mutation ? (
          <div className="space-y-0.5">
            {mutation.diff_lines.map((line, idx) => {
              const rowCls =
                line.type === "removed"
                  ? "bg-rose-500/15 text-rose-200 border-l-2 border-rose-500"
                  : line.type === "added"
                  ? "bg-teal-500/15 text-teal-200 border-l-2 border-teal-400"
                  : "text-slate-400 hover:bg-slate-800/30";
              const marker = line.type === "removed" ? "-" : line.type === "added" ? "+" : " ";
              return (
                <div key={idx} className={`flex items-start px-2 rounded-sm transition-colors ${rowCls}`}>
                  <span className="w-8 shrink-0 select-none text-right pr-2 text-slate-600">
                    {line.orig_line ?? line.mut_line ?? ""}
                  </span>
                  <span className="w-4 shrink-0 select-none font-bold">{marker}</span>
                  <span className="whitespace-pre-wrap break-all">{line.text || " "}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-0.5">
            {session.source_content.split("\n").map((line, idx) => (
              <div key={idx} className="flex items-start px-2 text-slate-300 hover:bg-slate-800/30 rounded-sm transition-colors">
                <span className="w-8 shrink-0 select-none text-right pr-3 text-slate-600">
                  {idx + 1}
                </span>
                <span className="whitespace-pre-wrap break-all">{line || " "}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {hasMutation && mutation && (
        <div className="border-t border-slate-800/90 bg-[#061220] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <FlaskConical className="h-3.5 w-3.5 text-teal-400" />
              Isolated Python Sandbox
            </span>
            <button
              type="button"
              onClick={handleRunSandbox}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#facc15] hover:bg-[#fde047] disabled:opacity-50 px-3 py-1 text-xs font-bold text-slate-950 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
            >
              <Play className="h-3 w-3" />
              {running ? "Running..." : canSeeOutput ? "Re-run Comparison" : "Reveal & Run"}
            </button>
          </div>

          {!canSeeOutput ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#02060d]/80 px-3 py-2.5 text-xs text-slate-400">
              <EyeOff className="h-3.5 w-3.5 text-teal-400/70 shrink-0" />
              <span>
                Predict what breaks in chat first—sandbox output unlocks automatically after your answer (or click Reveal).
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 animate-fade-up">
              <div className="rounded-xl border border-slate-800 bg-[#02060d] p-2.5">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-semibold text-teal-300 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Original Output
                  </span>
                  <span className="text-slate-500">{origRun?.duration_ms ?? 0}ms</span>
                </div>
                <pre className="text-[11px] text-slate-300 whitespace-pre-wrap max-h-24 overflow-auto">
                  {origRun?.stdout?.trim() || origRun?.stderr?.trim() || "(no output)"}
                </pre>
              </div>
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-2.5">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-semibold text-rose-400 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> Mutated Output
                  </span>
                  <span className="text-slate-500">
                    {mutRun?.error_type ? mutRun.error_type : `${mutRun?.duration_ms ?? 0}ms`}
                  </span>
                </div>
                <pre className="text-[11px] text-rose-200/90 whitespace-pre-wrap max-h-24 overflow-auto">
                  {mutRun?.stdout?.trim() || mutRun?.stderr?.trim() || "(no output)"}
                </pre>
                {mutRun?.stderr && mutRun.stdout && (
                  <pre className="mt-1 text-[11px] text-rose-400 whitespace-pre-wrap">
                    {mutRun.stderr.trim()}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
