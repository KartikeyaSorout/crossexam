import { useEffect, useRef, useState } from "react";
import { X, Upload, FileCode2, FileText, Volume2, VolumeX, KeyRound, History, Terminal } from "lucide-react";
import type { PresetItem, SessionMode, SessionState, SessionSummary } from "../types";

export type StrictnessMode = "coach" | "balanced" | "strict";

export function DossierModal({
  presets,
  loading,
  onClose,
  onStartPreset,
  onStartCustom,
  onUploadFile,
}: {
  presets: PresetItem[];
  loading: boolean;
  onClose: () => void;
  onStartPreset: (p: PresetItem) => Promise<void>;
  onStartCustom: (params: {
    title: string;
    mode: SessionMode;
    content: string;
    language: string;
  }) => Promise<void>;
  onUploadFile: (file: File, title?: string) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<SessionMode>("code");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (content.trim().length < 15) {
      setError("Please enter at least 15 characters of Python code or study notes.");
      return;
    }
    setError(null);
    try {
      await onStartCustom({
        title: title.trim() || (mode === "code" ? "Custom Python Lab" : "Custom Viva Notes"),
        mode,
        content,
        language: mode === "code" ? "python" : "text",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start interrogation");
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      await onUploadFile(file, title.trim() || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-up"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl brass-bezel p-4 text-[#f5ebd6] shadow-2xl">
        <div className="rounded-lg bg-[#1c1008] border border-[#7b5d2f] p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#5a411e] pb-2.5">
            <h2 className="font-brass text-base font-bold tracking-[0.14em] text-amber-200">
              CANDIDATE DOSSIERS // NEW INTERROGATION
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-amber-300/70 hover:bg-amber-900/30 hover:text-amber-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={loading}
                onClick={() => void onStartPreset(p)}
                className="rounded-lg border border-[#7b5d2f] bg-[#26160b] hover:border-amber-400 p-2.5 text-left transition cursor-pointer disabled:opacity-50"
              >
                <div className="font-label text-xs font-bold text-amber-200 truncate">
                  {p.title}
                </div>
                <div className="text-[10px] text-[#cbb58f] mt-0.5 line-clamp-2">
                  {p.subtitle}
                </div>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[#8b6a35] bg-[#150c06] px-3 py-2.5">
            <div className="text-xs text-[#cbb58f]">
              Upload <span className="text-amber-300 font-semibold">.py, .pdf, .md, or .txt</span> study material
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".py,.pdf,.md,.txt,.js,.ts,.cpp,.c,.java"
              onChange={(e) => void handleFile(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => fileRef.current?.click()}
              className="brass-button rounded px-3 py-1 font-label text-[11px] font-bold tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              UPLOAD DOSSIER
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Dossier Title (e.g., Dijkstra Shortest Path)"
                className="flex-1 min-w-[200px] rounded bg-[#120a05] border border-[#6e5025] px-3 py-1.5 text-xs text-amber-100 placeholder-[#826b4a] focus:border-amber-400 focus:outline-none"
              />
              <div className="flex rounded border border-[#6e5025] bg-[#120a05] p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("code")}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-label text-[10px] font-bold cursor-pointer ${
                    mode === "code" ? "bg-amber-700/60 text-amber-100" : "text-[#a99270]"
                  }`}
                >
                  <FileCode2 className="h-3 w-3" /> PYTHON
                </button>
                <button
                  type="button"
                  onClick={() => setMode("notes")}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-label text-[10px] font-bold cursor-pointer ${
                    mode === "notes" ? "bg-amber-700/60 text-amber-100" : "text-[#a99270]"
                  }`}
                >
                  <FileText className="h-3 w-3" /> NOTES
                </button>
              </div>
            </div>

            <textarea
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                mode === "code"
                  ? "Paste Python code to stress-test with AST mutations..."
                  : "Paste lecture notes or viva concepts to interrogate..."
              }
              className="mono-code w-full rounded bg-[#120a05] border border-[#6e5025] p-2.5 text-xs text-amber-100 placeholder-[#826b4a] focus:border-amber-400 focus:outline-none"
            />

            {error && <div className="text-xs text-red-400">{error}</div>}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="brass-button rounded px-3 py-1.5 font-label text-xs font-bold cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="submit"
                disabled={loading}
                className="crimson-backlit rounded px-4 py-1.5 font-label text-xs font-bold tracking-wider cursor-pointer disabled:opacity-50"
              >
                {loading ? "INITIALIZING..." : "LAUNCH INTERROGATION"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export function ArchiveModal({
  sessions,
  onSelect,
  onClose,
}: {
  sessions: SessionSummary[];
  onSelect: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-up"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl brass-bezel p-4 text-[#f5ebd6] shadow-2xl">
        <div className="rounded-lg bg-[#1c1008] border border-[#7b5d2f] p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#5a411e] pb-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-amber-300" />
              <h2 className="font-brass text-sm font-bold tracking-[0.14em] text-amber-200">
                THE ARCHIVE // RECORDED SESSIONS ({sessions.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-amber-300/70 hover:bg-amber-900/30 hover:text-amber-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
            {sessions.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#cbb58f]">
                No interrogation records archived yet.
              </div>
            ) : (
              sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void onSelect(s.id)}
                  className="w-full rounded-lg border border-[#5a411e] bg-[#24150a] hover:border-amber-400 p-2.5 text-left transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-label text-xs font-bold text-amber-100 truncate">
                      {s.title}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-amber-300">
                      {s.readiness_score * 10} / 1000
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#cbb58f] mt-1">
                    <span>
                      {s.mode.toUpperCase()} • {s.mastered_count}/{s.concept_count} MASTERED
                    </span>
                    <span>{s.completed ? "FINALIZED" : "IN PROGRESS"}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TraceModal({
  session,
  onClose,
}: {
  session: SessionState;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-up"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl brass-bezel p-4 text-[#f5ebd6] shadow-2xl">
        <div className="rounded-lg bg-[#1c1008] border border-[#7b5d2f] p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#5a411e] pb-2">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-amber-300" />
              <h2 className="font-brass text-sm font-bold tracking-[0.14em] text-amber-200">
                AGENT TELEMETRY TRACE
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-amber-300/70 hover:bg-amber-900/30 hover:text-amber-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-1.5 font-mono text-[11px] pr-1">
            {session.trace.map((t) => (
              <div
                key={t.id}
                className="rounded border border-[#5a411e] bg-[#140b05] px-2.5 py-1.5"
              >
                <div className="flex items-center justify-between text-amber-300">
                  <span className="font-bold">[{t.tool}]</span>
                  <span className="text-[10px] opacity-75">{t.step}</span>
                </div>
                <div className="text-[#e7d7b9] mt-0.5">{t.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CandidateSettingsModal({
  initialName,
  initialKey,
  initialDemo,
  initialSound,
  initialStrictness,
  envConfigured,
  onClose,
  onSave,
}: {
  initialName: string;
  initialKey: string;
  initialDemo: boolean;
  initialSound: boolean;
  initialStrictness: StrictnessMode;
  envConfigured: boolean;
  onClose: () => void;
  onSave: (
    name: string,
    key: string,
    demo: boolean,
    sound: boolean,
    strictness: StrictnessMode
  ) => void;
}) {
  const [name, setName] = useState(initialName);
  const [key, setKey] = useState(initialKey);
  const [demo, setDemo] = useState(initialDemo);
  const [sound, setSound] = useState(initialSound);
  const [strictness, setStrictness] = useState<StrictnessMode>(initialStrictness);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-up"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl brass-bezel p-4 text-[#f5ebd6] shadow-2xl">
        <div className="rounded-lg bg-[#1c1008] border border-[#7b5d2f] p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#5a411e] pb-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-amber-300" />
              <h2 className="font-brass text-sm font-bold tracking-[0.14em] text-amber-200">
                CANDIDATE &amp; ENGINE CONFIG
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-amber-300/70 hover:bg-amber-900/30 hover:text-amber-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-label tracking-wider text-amber-200 mb-1">
                CANDIDATE NAME / EXAM TARGET
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Candidate #0482"
                maxLength={32}
                className="w-full rounded bg-[#120a05] border border-[#6e5025] px-3 py-2 text-xs text-amber-100 placeholder-[#826b4a] focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-label tracking-wider text-amber-200 mb-1">
                EXAMINER STRICTNESS (SYNCED WITH SENSITIVITY DIAL)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: "coach" as const, label: "COACH", hint: "Supportive" },
                  { id: "balanced" as const, label: "BALANCED", hint: "Standard" },
                  { id: "strict" as const, label: "STRICT", hint: "Viva Prof" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStrictness(opt.id)}
                    className={`rounded border px-2 py-1.5 text-center transition cursor-pointer ${
                      strictness === opt.id
                        ? "border-amber-400 bg-amber-800/45 text-amber-100"
                        : "border-[#5a411e] bg-[#140b05] text-[#cbb58f]"
                    }`}
                  >
                    <div className="font-label text-[10px] font-bold">{opt.label}</div>
                    <div className="text-[9.5px] opacity-80">{opt.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-label tracking-wider text-amber-200 mb-1">
                GEMINI API KEY (OPTIONAL — BROWSER ONLY)
              </label>
              <input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={
                  envConfigured
                    ? "Server .env key detected (override optional)"
                    : "AIza... (leave blank for Local AST + Sandbox Mode)"
                }
                className="w-full rounded bg-[#120a05] border border-[#6e5025] px-3 py-2 text-xs text-amber-100 placeholder-[#826b4a] focus:border-amber-400 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 rounded border border-[#6e5025] bg-[#140b05] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={demo}
                onChange={(e) => setDemo(e.target.checked)}
                className="accent-amber-500"
              />
              <div>
                <div className="font-semibold text-amber-100">
                  Force Local AST &amp; Sandbox Mode
                </div>
                <div className="text-[11px] text-[#cbb58f]">
                  Deterministic AST mutations + Python sandbox without external API calls
                </div>
              </div>
            </label>

            <label className="flex items-center justify-between rounded border border-[#6e5025] bg-[#140b05] p-3 cursor-pointer">
              <div className="flex items-center gap-2">
                {sound ? (
                  <Volume2 className="h-4 w-4 text-amber-300" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#826b4a]" />
                )}
                <div>
                  <div className="font-semibold text-amber-100">
                    Mechanical Polygraph Audio FX
                  </div>
                  <div className="text-[11px] text-[#cbb58f]">
                    Synthesized switch clacks, typewriter taps &amp; stamp thuds
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={sound}
                onChange={(e) => setSound(e.target.checked)}
                className="accent-amber-500"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="brass-button rounded px-3 py-1.5 font-label text-xs font-bold cursor-pointer"
            >
              CANCEL
            </button>
            <button
              type="button"
              onClick={() => onSave(name.trim() || "Candidate #0482", key, demo, sound, strictness)}
              className="crimson-backlit rounded px-4 py-1.5 font-label text-xs font-bold tracking-wider cursor-pointer"
            >
              SAVE CONFIG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
