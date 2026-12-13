import { useState } from "react";
import {
  Network,
  Activity,
  Wrench,
  CheckCircle2,
  AlertTriangle,
  CircleDashed,
  Clock,
  Terminal,
} from "lucide-react";
import type { ConceptNode, MasteryStatus, SessionState } from "../types";
import { useSpotlightRef } from "../hooks/usePointerTracker";

interface MasteryGraphPanelProps {
  session: SessionState;
}

const STATUS_STYLE: Record<
  MasteryStatus,
  { badge: string; label: string; stroke: string; fill: string }
> = {
  untested: {
    badge: "border-slate-700 bg-slate-800/80 text-slate-300",
    label: "Untested",
    stroke: "#475569",
    fill: "#02060d",
  },
  weak: {
    badge: "border-rose-500/40 bg-rose-500/15 text-rose-300",
    label: "Weak",
    stroke: "#f43f5e",
    fill: "#4c0519",
  },
  developing: {
    badge: "border-amber-400/40 bg-amber-400/15 text-amber-200",
    label: "Developing",
    stroke: "#facc15",
    fill: "#451a03",
  },
  mastered: {
    badge: "border-teal-400/45 bg-teal-500/15 text-teal-200",
    label: "Mastered",
    stroke: "#2dd4bf",
    fill: "#042f2e",
  },
};

function MasterySvgGraph({
  concepts,
  activeId,
}: {
  concepts: ConceptNode[];
  activeId?: string | null;
}) {
  if (!concepts.length) return null;
  const width = 340;
  const stepY = 58;
  const height = concepts.length * stepY + 16;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full">
      {concepts.slice(0, -1).map((c, i) => {
        const y1 = 28 + i * stepY + 14;
        const y2 = 28 + (i + 1) * stepY - 14;
        return (
          <line
            key={c.id}
            x1={26}
            y1={y1}
            x2={26}
            y2={y2}
            stroke="rgba(45, 212, 191, 0.35)"
            strokeWidth={1.8}
            className="animate-dash-flow"
          />
        );
      })}

      {concepts.map((c, i) => {
        const cy = 28 + i * stepY;
        const st = STATUS_STYLE[c.status];
        const isActive = c.id === activeId;
        return (
          <g key={c.id} className="transition-all duration-300">
            <circle
              cx={26}
              cy={cy}
              r={isActive ? 13 : 11}
              fill={st.fill}
              stroke={isActive ? "#2dd4bf" : st.stroke}
              strokeWidth={isActive ? 2.5 : 2}
            />
            <text
              x={26}
              y={cy + 3.5}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="10"
              fontWeight="700"
            >
              {c.attempts > 0 ? `${c.mastery_score}` : `${i + 1}`}
            </text>
            <rect
              x={48}
              y={cy - 18}
              width={width - 54}
              height={36}
              rx={10}
              fill={isActive ? "rgba(20,184,166,0.14)" : "rgba(2,6,13,0.75)"}
              stroke={isActive ? "#2dd4bf" : "#1e293b"}
            />
            <text x={58} y={cy - 2} fill="#f8fafc" fontSize="11" fontWeight="600">
              {c.title.length > 34 ? `${c.title.slice(0, 33)}…` : c.title}
            </text>
            <text x={58} y={cy + 11} fill="#94a3b8" fontSize="9.5">
              {st.label} · {c.line_ref || c.difficulty}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function MasteryGraphPanel({ session }: MasteryGraphPanelProps) {
  const panelRef = useSpotlightRef<HTMLElement>();
  const [tab, setTab] = useState<"map" | "trace" | "repair">(
    session.repair_plan.length > 0 ? "repair" : "map"
  );

  return (
    <section
      ref={panelRef}
      className="spotlight-surface animate-fade-up flex h-full flex-col rounded-2xl border border-teal-400/20 bg-[#050e1a]/95 overflow-hidden shadow-xl shadow-black/40"
    >
      <div className="flex items-center border-b border-slate-800/90 bg-[#061220] p-2 gap-1">
        <button
          type="button"
          onClick={() => setTab("map")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-all duration-200 cursor-pointer ${
            tab === "map"
              ? "bg-teal-500/25 text-teal-200 border border-teal-400/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Network className="h-3.5 w-3.5" />
          Mastery
        </button>
        <button
          type="button"
          onClick={() => setTab("trace")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-all duration-200 cursor-pointer ${
            tab === "trace"
              ? "bg-teal-500/25 text-teal-200 border border-teal-400/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          Trace ({session.trace.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("repair")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-all duration-200 cursor-pointer ${
            tab === "repair"
              ? "bg-[#facc15] text-slate-950 font-bold"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Wrench className="h-3.5 w-3.5" />
          Repair ({session.repair_plan.length})
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {tab === "map" && (
          <>
            <div className="rounded-xl border border-slate-800/90 bg-[#02060d]/85 p-3">
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Dependency Graph
                </span>
                <span className="text-[11px] text-teal-300 font-semibold">
                  Readiness {session.readiness_score}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden mb-3">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-400 to-[#facc15] transition-all duration-500 ease-out"
                  style={{ width: `${session.readiness_score}%` }}
                />
              </div>
              <MasterySvgGraph
                concepts={session.concepts}
                activeId={session.active_concept_id}
              />
            </div>

            <div className="space-y-2">
              {session.concepts.map((c) => {
                const st = STATUS_STYLE[c.status];
                const isActive = c.id === session.active_concept_id && !session.completed;
                return (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-3 transition-all duration-200 ${
                      isActive
                        ? "border-teal-400/50 bg-teal-500/10"
                        : "border-slate-800/90 bg-[#02060d]/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs font-semibold text-white">{c.title}</h3>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}
                      >
                        {st.label} {c.attempts > 0 ? `· ${c.mastery_score}%` : ""}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">{c.summary}</p>
                    {c.last_feedback && (
                      <p className="mt-1.5 text-[11px] text-amber-300/90 border-t border-slate-800/80 pt-1.5">
                        Note: {c.last_feedback}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === "trace" && (
          <div className="space-y-2">
            <div className="text-[11px] text-slate-400 px-1">
              Autonomous tool calls & state transitions executed by CrossExam:
            </div>
            {session.trace.map((ev) => (
              <div
                key={ev.id}
                className="animate-fade-up rounded-xl border border-slate-800/90 bg-[#02060d]/80 p-2.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    {ev.status === "warn" ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" />
                    )}
                    {ev.step}
                  </span>
                  <code className="rounded-md bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-teal-300 flex items-center gap-1">
                    <Terminal className="h-2.5 w-2.5" />
                    {ev.tool}()
                  </code>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{ev.detail}</p>
              </div>
            ))}
          </div>
        )}

        {tab === "repair" && (
          <div className="space-y-2.5">
            {session.repair_plan.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400 space-y-2">
                <CircleDashed className="h-6 w-6 mx-auto text-slate-600" />
                <p>
                  Complete the interrogation or click{" "}
                  <strong className="text-slate-200">Finish & Repair</strong> to generate a targeted
                  15-minute repair checklist.
                </p>
              </div>
            ) : (
              session.repair_plan.map((item, idx) => {
                const prioCls =
                  item.priority === "high"
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : item.priority === "medium"
                    ? "border-amber-400/40 bg-amber-400/15 text-amber-200"
                    : "border-teal-400/40 bg-teal-500/15 text-teal-200";
                return (
                  <div
                    key={`${item.concept_id}-${idx}`}
                    className="animate-fade-up rounded-xl border border-slate-800/90 bg-[#02060d]/85 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-semibold text-white">{item.concept_title}</h4>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${prioCls}`}
                        >
                          {item.priority}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                          <Clock className="h-3 w-3" /> {item.estimated_minutes}m
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-rose-200/80">
                      <strong className="text-slate-300">Gap:</strong> {item.issue_diagnosed}
                    </p>
                    <p className="text-[11px] text-teal-100/90 rounded-lg bg-teal-950/35 border border-teal-400/20 p-2">
                      <strong className="text-teal-300">Drill:</strong> {item.action_drill}
                    </p>
                    <p className="text-[10px] text-slate-400 italic">
                      Core rule: {item.reference_hint}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </section>
  );
}
