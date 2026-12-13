import { useState } from "react";
import { ArrowUpRight, Code2, FileText, Upload, Sparkles, X, Zap } from "lucide-react";
import type { PresetItem, SessionMode } from "../types";

interface LaunchModalProps {
  presets: PresetItem[];
  loading: boolean;
  canClose: boolean;
  onClose: () => void;
  onStartPreset: (preset: PresetItem) => Promise<void>;
  onStartCustom: (params: {
    title: string;
    mode: SessionMode;
    content: string;
    language: string;
  }) => Promise<void>;
  onUploadFile: (file: File, title?: string) => Promise<void>;
}

export function LaunchModal({
  presets,
  loading,
  canClose,
  onClose,
  onStartPreset,
  onStartCustom,
  onUploadFile,
}: LaunchModalProps) {
  const [tab, setTab] = useState<"presets" | "custom" | "upload">("presets");
  const [title, setTitle] = useState("My Custom Viva Prep");
  const [mode, setMode] = useState<SessionMode>("code");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (content.trim().length < 15) {
      setError("Please paste at least 15 characters of code or study notes.");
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
      setError("Select a .py, .pdf, .md, or .txt file first.");
      return;
    }
    try {
      await onUploadFile(file, title.trim() || file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-up">
      <div className="w-full max-w-2xl rounded-3xl border border-teal-400/25 bg-[#050e1a] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800/90 px-6 py-4 bg-[#061322]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/15 border border-teal-400/30 text-teal-300">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Start a New CrossExam Session</h2>
              <p className="text-xs text-slate-400">
                Choose a lab preset, paste Python code/notes, or upload a PDF/script
              </p>
            </div>
          </div>
          {canClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex border-b border-slate-800/90 bg-[#030912] px-6 pt-2.5 gap-5 text-xs font-medium">
          {[
            { id: "presets", label: "1-Click Lab Presets" },
            { id: "custom", label: "Paste Code or Notes" },
            { id: "upload", label: "Upload File (.py / .pdf)" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as typeof tab);
                setError(null);
              }}
              className={`pb-2.5 border-b-2 transition-all duration-200 cursor-pointer ${
                tab === t.id
                  ? "border-teal-400 text-white"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {tab === "presets" && (
            <div className="space-y-3">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={loading}
                  onClick={() => void onStartPreset(preset)}
                  className="w-full text-left rounded-2xl border border-slate-800/90 bg-[#02060d]/85 hover:border-teal-400/50 hover:bg-teal-950/20 p-4 transition-all duration-200 hover:-translate-y-0.5 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-50"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {preset.mode === "code" ? (
                        <Code2 className="h-4 w-4 text-teal-300" />
                      ) : (
                        <FileText className="h-4 w-4 text-amber-300" />
                      )}
                      <span className="text-sm font-semibold text-white">{preset.title}</span>
                    </div>
                    <p className="text-xs text-slate-400">{preset.subtitle}</p>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#facc15] px-3 py-1 text-xs font-bold text-slate-950">
                    {loading ? "Starting..." : "Launch"}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
          )}

          {tab === "custom" && (
            <form onSubmit={handleCustomSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Session Title
                  </label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#02060d] px-3 py-2 text-sm text-white focus:border-teal-400/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Mode</label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as SessionMode)}
                    className="w-full rounded-xl border border-slate-800 bg-[#02060d] px-3 py-2 text-sm text-white focus:border-teal-400/60 focus:outline-none"
                  >
                    <option value="code">Python Code + Sandbox</option>
                    <option value="notes">Syllabus / Lecture Notes</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {mode === "code" ? "Paste Python Code" : "Paste Notes or Concepts"}
                </label>
                <textarea
                  rows={8}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={
                    mode === "code"
                      ? "def merge_sort(arr):\n    ..."
                      : "Paste your OS, DBMS, CN, or ML notes here..."
                  }
                  className="w-full rounded-xl border border-slate-800 bg-[#02060d] p-3 font-mono text-xs text-slate-100 focus:border-teal-400/60 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#facc15] hover:bg-[#fde047] disabled:opacity-50 py-2.5 text-sm font-bold text-slate-950 transition-all duration-200 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                {loading ? "Extracting Concept Graph..." : "Start Cross-Examination"}
              </button>
            </form>
          )}

          {tab === "upload" && (
            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Session Title (optional)
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#02060d] px-3 py-2 text-sm text-white focus:border-teal-400/60 focus:outline-none"
                />
              </div>

              <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-800 hover:border-teal-400/60 bg-[#02060d]/70 p-8 cursor-pointer transition-all duration-200">
                <Upload className="h-7 w-7 text-teal-300 mb-2" />
                <span className="text-sm font-medium text-slate-200">
                  {file ? file.name : "Click to upload .py, .pdf, .md, or .txt"}
                </span>
                <span className="text-xs text-slate-500 mt-1">
                  PDFs are parsed into concepts; Python files get live sandbox mutations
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
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#facc15] hover:bg-[#fde047] disabled:opacity-50 py-2.5 text-sm font-bold text-slate-950 transition-all duration-200 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                {loading ? "Ingesting File..." : "Upload & Start CrossExam"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
