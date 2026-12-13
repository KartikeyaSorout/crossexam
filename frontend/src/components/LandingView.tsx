import { useEffect, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Code2,
  FileText,
  FlaskConical,
  Network,
  ShieldAlert,
  Sparkles,
  Upload,
  Wrench,
} from "lucide-react";
import type { PresetItem, SessionMode } from "../types";
import { useSpotlightRef } from "../hooks/usePointerTracker";
import { NeuralMeshHero } from "./NeuralMeshHero";

interface LandingViewProps {
  presets: PresetItem[];
  loading: boolean;
  hasActiveSession: boolean;
  onResumeSession: () => void;
  onStartPreset: (preset: PresetItem) => Promise<void>;
  onStartCustom: (params: {
    title: string;
    mode: SessionMode;
    content: string;
    language: string;
  }) => Promise<void>;
  onUploadFile: (file: File, title?: string) => Promise<void>;
}

const CAPABILITIES = [
  {
    icon: Network,
    title: "Concept Graph Planner",
    desc: "Extracts core invariants, line references, and prerequisite edges from Python code, lecture notes, or PDFs.",
    accent: "text-teal-300",
  },
  {
    icon: FlaskConical,
    title: "AST Sandbox Faults",
    desc: "Injects realistic off-by-one or base-case bugs into your code and asks you to predict what breaks before running.",
    accent: "text-sky-300",
  },
  {
    icon: ShieldAlert,
    title: "Bluff Detection",
    desc: "Rejects hand-wavy replies ('it just works'), scores causal depth, and scaffolds down with targeted follow-ups.",
    accent: "text-amber-300",
  },
  {
    icon: Wrench,
    title: "15-Min Repair Plan",
    desc: "Turns your weakest nodes into concrete practice drills tied directly to the lines and concepts you missed.",
    accent: "text-emerald-300",
  },
];

function SpotlightCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useSpotlightRef<HTMLDivElement>();
  return (
    <div ref={ref} className={`spotlight-surface ${className}`}>
      {children}
    </div>
  );
}

export function LandingView({
  presets,
  loading,
  hasActiveSession,
  onResumeSession,
  onStartPreset,
  onStartCustom,
  onUploadFile,
}: LandingViewProps) {
  const heroRef = useSpotlightRef<HTMLDivElement>();
  const [studioTab, setStudioTab] = useState<"paste" | "upload">("paste");
  const [title, setTitle] = useState("My Viva Stress-Test");
  const [mode, setMode] = useState<SessionMode>("code");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showTopBtn, setShowTopBtn] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowTopBtn(window.scrollY > 340);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToPresets = () => {
    document.getElementById("presets-studio")?.scrollIntoView({ behavior: "smooth" });
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (content.trim().length < 15) {
      setError("Paste at least 15 characters of code or lecture notes.");
      return;
    }
    try {
      await onStartCustom({
        title: title.trim() || "Custom CrossExam",
        mode,
        content,
        language: mode === "code" ? "python" : "text",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start session");
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError("Choose a .py, .pdf, .md, or .txt file first.");
      return;
    }
    try {
      await onUploadFile(file, title.trim() || file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  };

  return (
    <div className="relative mx-auto max-w-7xl px-4 sm:px-6 pb-20 pt-4 space-y-16">
      {/* Hero Card matching BLAZE aesthetic */}
      <section
        ref={heroRef}
        className="spotlight-surface animate-fade-up relative overflow-hidden rounded-[28px] border border-teal-400/20 bg-gradient-to-br from-[#061523] via-[#040c16] to-[#081b2e] px-6 py-7 sm:px-10 sm:py-10 lg:px-12 lg:py-11 shadow-[0_30px_90px_rgba(0,0,0,0.65)]"
      >
        {/* Top-left & center luminous cyan ambient glows */}
        <div className="pointer-events-none absolute -top-28 -left-20 h-80 w-80 rounded-full bg-teal-400/18 blur-[100px]" />
        <div className="pointer-events-none absolute top-1/4 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-cyan-500/12 blur-[110px]" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-8">
          <div className="lg:col-span-6 space-y-6">
            <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium tracking-wide text-teal-200/80">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-400 animate-pulse" />
              Stress-test your understanding before the viva does
            </p>

            <h1 className="text-4xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight text-white leading-[1.08]">
              Master
              <span className="block text-2xl sm:text-3xl lg:text-[2.15rem] font-semibold text-slate-200 mt-1">
                Your Concepts Deeper
              </span>
              <span className="mt-1 block">
                with{" "}
                <span className="bg-gradient-to-r from-white via-teal-200 to-cyan-300 bg-clip-text text-transparent">
                  CROSSEXAM
                </span>
              </span>
            </h1>

            <p className="max-w-lg text-sm sm:text-base text-slate-300/85 leading-relaxed">
              Instead of handing out passive summaries, CrossExam maps your code or notes into a live
              Concept Mastery Graph, injects sandbox bugs, catches bluffs, and builds your 15-minute
              repair plan.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={scrollToPresets}
                className="group inline-flex items-center gap-2.5 rounded-full bg-[#facc15] hover:bg-[#fde047] px-6 py-3 text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(250,204,21,0.28)] hover:shadow-[0_0_36px_rgba(250,204,21,0.48)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 ease-out cursor-pointer"
              >
                <span>Start Viva Session</span>
                <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>

              {hasActiveSession ? (
                <button
                  type="button"
                  onClick={onResumeSession}
                  className="inline-flex items-center gap-2 rounded-full border border-teal-400/35 bg-teal-500/10 hover:bg-teal-500/20 px-5 py-3 text-sm font-semibold text-teal-200 transition-all duration-300 hover:-translate-y-0.5 cursor-pointer"
                >
                  Resume Active Lab
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              ) : (
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900/60 hover:border-teal-400/40 hover:bg-slate-800/70 px-5 py-3 text-sm font-medium text-slate-200 transition-all duration-300 hover:-translate-y-0.5"
                >
                  How the Agent Works
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <NeuralMeshHero />
          </div>
        </div>
      </section>

      {/* Capabilities / Agent Loop */}
      <section id="how-it-works" className="space-y-6 scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-400">
              Agent Architecture
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">
              Built to Interrogate, Not Spoon-Feed
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md">
            Every turn triggers autonomous planning, isolated sandbox execution, and persistent mastery updates.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CAPABILITIES.map((cap, idx) => {
            const Icon = cap.icon;
            return (
              <SpotlightCard
                key={cap.title}
                className="group rounded-2xl border border-slate-800/90 hover:border-teal-400/40 bg-[#050d18]/90 p-5 transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-teal-400/20 bg-teal-500/10">
                    <Icon className={`h-5 w-5 ${cap.accent} transition-transform duration-300 group-hover:scale-110`} />
                  </div>
                  <span className="font-mono text-xs text-slate-600">0{idx + 1}</span>
                </div>
                <h3 className="text-sm font-bold text-white">{cap.title}</h3>
                <p className="mt-2 text-xs text-slate-400 leading-relaxed">{cap.desc}</p>
              </SpotlightCard>
            );
          })}
        </div>
      </section>

      {/* Launch Studio: Presets + Custom Paste/Upload */}
      <section id="presets-studio" className="space-y-6 scroll-mt-20">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-teal-400">
            Interactive Studio
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">
            Launch a Lab Preset or Upload Your Own
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 1-Click Presets */}
          <div className="lg:col-span-6 space-y-3">
            {presets.map((preset) => (
              <SpotlightCard
                key={preset.id}
                className="rounded-2xl border border-slate-800/90 hover:border-teal-400/45 bg-[#050e1a]/95 transition-all duration-300 hover:-translate-y-0.5"
              >
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void onStartPreset(preset)}
                  className="w-full text-left p-5 flex items-center justify-between gap-4 cursor-pointer disabled:opacity-50"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-teal-400/25 bg-teal-500/10">
                        {preset.mode === "code" ? (
                          <Code2 className="h-4 w-4 text-teal-300" />
                        ) : (
                          <FileText className="h-4 w-4 text-amber-300" />
                        )}
                      </span>
                      <span className="text-sm font-bold text-white truncate">{preset.title}</span>
                    </div>
                    <p className="text-xs text-slate-400 pl-10">{preset.subtitle}</p>
                  </div>

                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#facc15] px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-sm transition-transform duration-300 group-hover:scale-105">
                    {loading ? "Starting..." : "Launch"}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              </SpotlightCard>
            ))}
          </div>

          {/* Inline Custom Paste / File Upload */}
          <SpotlightCard className="lg:col-span-6 rounded-2xl border border-slate-800/90 bg-[#050e1a]/95 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800/90 pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStudioTab("paste");
                    setError(null);
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer ${
                    studioTab === "paste"
                      ? "bg-teal-500/20 text-teal-200 border border-teal-400/40"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Paste Code / Notes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudioTab("upload");
                    setError(null);
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer ${
                    studioTab === "upload"
                      ? "bg-teal-500/20 text-teal-200 border border-teal-400/40"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Upload .py / .pdf
                </button>
              </div>
              <span className="text-[11px] text-slate-500">Instant AST & Graph</span>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            {studioTab === "paste" ? (
              <form onSubmit={handlePasteSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Session title"
                    className="sm:col-span-2 rounded-xl border border-slate-800 bg-[#02060d] px-3 py-2 text-xs text-white focus:border-teal-400/60 focus:outline-none transition"
                  />
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as SessionMode)}
                    className="rounded-xl border border-slate-800 bg-[#02060d] px-3 py-2 text-xs text-white focus:border-teal-400/60 focus:outline-none transition"
                  >
                    <option value="code">Python + Sandbox</option>
                    <option value="notes">Lecture Notes</option>
                  </select>
                </div>

                <textarea
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={
                    mode === "code"
                      ? "def quick_sort(arr):\n    ..."
                      : "Paste OS, DBMS, ML, or DSA notes to cross-examine..."
                  }
                  className="w-full rounded-xl border border-slate-800 bg-[#02060d] p-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-teal-400/60 focus:outline-none transition"
                />

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#facc15] hover:bg-[#fde047] disabled:opacity-50 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_20px_rgba(250,204,21,0.2)] hover:shadow-[0_0_28px_rgba(250,204,21,0.38)] transition-all duration-300 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {loading ? "Building Concept Graph..." : "Start Custom CrossExam"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleUploadSubmit} className="space-y-3">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Optional title"
                  className="w-full rounded-xl border border-slate-800 bg-[#02060d] px-3 py-2 text-xs text-white focus:border-teal-400/60 focus:outline-none transition"
                />
                <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-800 hover:border-teal-400/50 bg-[#02060d]/80 p-7 cursor-pointer transition-all duration-300">
                  <Upload className="h-6 w-6 text-teal-300 mb-2" />
                  <span className="text-xs font-medium text-slate-200">
                    {file ? file.name : "Drop or click to select .py, .pdf, .md, or .txt"}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-1">
                    Python scripts get live AST fault injection
                  </span>
                  <input
                    type="file"
                    accept=".py,.pdf,.txt,.md,.js,.ts,.cpp,.c,.java"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#facc15] hover:bg-[#fde047] disabled:opacity-50 py-2.5 text-xs font-bold text-slate-950 transition-all duration-300 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {loading ? "Ingesting File..." : "Upload & Start CrossExam"}
                </button>
              </form>
            )}
          </SpotlightCard>
        </div>
      </section>

      {/* Floating ↑ Top pill from the reference tablet UI */}
      {showTopBtn && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-[#061524]/85 backdrop-blur-md px-4 py-2 text-xs font-semibold text-teal-200 shadow-xl hover:border-teal-300/60 hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          Top
        </button>
      )}
    </div>
  );
}
