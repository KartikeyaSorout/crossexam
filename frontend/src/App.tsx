import { useEffect, useState } from "react";
import {
  Cpu,
  History,
  KeyRound,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  createSession,
  fetchHealth,
  fetchPresets,
  fetchSession,
  fetchSessions,
  finishSession,
  submitAnswer,
  uploadSessionFile,
} from "./api";
import type {
  PresetItem,
  SessionMode,
  SessionState,
  SessionSummary,
} from "./types";
import { SandboxPanel } from "./components/SandboxPanel";
import { InterrogationChat } from "./components/InterrogationChat";
import { MasteryGraphPanel } from "./components/MasteryGraphPanel";
import { LaunchModal } from "./components/LaunchModal";
import { LandingView } from "./components/LandingView";

export function App() {
  const [presets, setPresets] = useState<PresetItem[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [activeSession, setActiveSession] = useState<SessionState | null>(null);
  const [viewMode, setViewMode] = useState<"landing" | "lab">("landing");
  const [showLaunch, setShowLaunch] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem("crossexam_gemini_key") ?? ""
  );
  const [useDemoMode, setUseDemoMode] = useState(
    () => localStorage.getItem("crossexam_demo_mode") === "true"
  );
  const [envKeyReady, setEnvKeyReady] = useState(false);

  const [loadingSession, setLoadingSession] = useState(false);
  const [submittingTurn, setSubmittingTurn] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);

  const refreshMetadata = async () => {
    try {
      const [h, p, s] = await Promise.all([
        fetchHealth(),
        fetchPresets(),
        fetchSessions(),
      ]);
      setEnvKeyReady(h.gemini_env_configured);
      setPresets(p);
      setSessions(s);
      setBackendError(null);
    } catch {
      setBackendError(
        "Backend API not reachable at /api. Make sure the FastAPI server is running (port 8000 in local dev)."
      );
    }
  };

  useEffect(() => {
    void refreshMetadata();
  }, []);

  const saveSettings = (newKey: string, demo: boolean) => {
    setApiKey(newKey);
    setUseDemoMode(demo);
    localStorage.setItem("crossexam_gemini_key", newKey);
    localStorage.setItem("crossexam_demo_mode", String(demo));
    setShowSettings(false);
  };

  const handleStartPreset = async (preset: PresetItem) => {
    setLoadingSession(true);
    try {
      const created = await createSession({
        title: preset.title,
        mode: preset.mode,
        content: preset.content,
        language: preset.language,
        useDemoMode,
        apiKey,
      });
      setActiveSession(created);
      setViewMode("lab");
      setShowLaunch(false);
      void refreshMetadata();
    } finally {
      setLoadingSession(false);
    }
  };

  const handleStartCustom = async (params: {
    title: string;
    mode: SessionMode;
    content: string;
    language: string;
  }) => {
    setLoadingSession(true);
    try {
      const created = await createSession({
        ...params,
        useDemoMode,
        apiKey,
      });
      setActiveSession(created);
      setViewMode("lab");
      setShowLaunch(false);
      void refreshMetadata();
    } finally {
      setLoadingSession(false);
    }
  };

  const handleUploadFile = async (file: File, title?: string) => {
    setLoadingSession(true);
    try {
      const created = await uploadSessionFile({
        file,
        title,
        useDemoMode,
        apiKey,
      });
      setActiveSession(created);
      setViewMode("lab");
      setShowLaunch(false);
      void refreshMetadata();
    } finally {
      setLoadingSession(false);
    }
  };

  const handleSelectHistory = async (id: string) => {
    setLoadingSession(true);
    try {
      const loaded = await fetchSession(id);
      setActiveSession(loaded);
      setViewMode("lab");
      setShowHistory(false);
      setShowLaunch(false);
    } finally {
      setLoadingSession(false);
    }
  };

  const handleSubmitAnswer = async (answer: string, requestScaffold = false) => {
    if (!activeSession) return;
    setSubmittingTurn(true);
    try {
      const updated = await submitAnswer({
        sessionId: activeSession.id,
        answer,
        requestScaffold,
        useDemoMode,
        apiKey,
      });
      setActiveSession(updated);
      void refreshMetadata();
    } finally {
      setSubmittingTurn(false);
    }
  };

  const handleFinish = async () => {
    if (!activeSession) return;
    setSubmittingTurn(true);
    try {
      const updated = await finishSession({
        sessionId: activeSession.id,
        useDemoMode,
        apiKey,
      });
      setActiveSession(updated);
      void refreshMetadata();
    } finally {
      setSubmittingTurn(false);
    }
  };

  const hasLiveGemini = !useDemoMode && (Boolean(apiKey.trim()) || envKeyReady);
  const inLab = viewMode === "lab" && Boolean(activeSession);

  return (
    <div
      className={`relative flex flex-col bg-[#02060d] text-slate-100 ${
        inLab ? "h-screen overflow-hidden" : "min-h-screen"
      }`}
    >
      {/* Top-left ambient teal horizon glow like BLAZE */}
      <div className="pointer-events-none fixed -top-24 left-0 h-56 w-96 rounded-full bg-teal-400/18 blur-[110px] z-0" />

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-teal-400/10 bg-[#02060d]/85 backdrop-blur-md shrink-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => setViewMode("landing")}
              className="group flex items-center gap-2 text-left cursor-pointer"
            >
              <span className="text-base sm:text-lg font-extrabold tracking-[0.16em] text-white group-hover:text-teal-200 transition-colors">
                CROSSEXAM
              </span>
            </button>

            <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-300">
              <button
                type="button"
                onClick={() => setViewMode("landing")}
                className={`transition-colors cursor-pointer ${
                  !inLab ? "text-teal-300" : "hover:text-white"
                }`}
              >
                Overview
              </button>
              {!inLab && (
                <>
                  <a href="#how-it-works" className="hover:text-white transition-colors">
                    Architecture
                  </a>
                  <a href="#presets-studio" className="hover:text-white transition-colors">
                    Lab Studio
                  </a>
                </>
              )}
              {activeSession && (
                <button
                  type="button"
                  onClick={() => setViewMode("lab")}
                  className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    inLab ? "text-teal-300" : "hover:text-white"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-400 animate-pulse" />
                  Active Lab
                </button>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {inLab && activeSession && (
              <div className="hidden lg:flex items-center gap-2 rounded-full border border-teal-400/25 bg-[#050e1a] px-3.5 py-1 text-xs">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-400" />
                <span className="text-slate-400">Readiness:</span>
                <span className="font-bold text-white">{activeSession.readiness_score}%</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 cursor-pointer ${
                hasLiveGemini
                  ? "border-teal-400/40 bg-teal-500/15 text-teal-200"
                  : "border-slate-800 bg-[#061220] text-slate-300 hover:border-teal-400/35"
              }`}
            >
              <Cpu className="h-3.5 w-3.5 text-teal-300" />
              <span className="hidden sm:inline">
                {hasLiveGemini ? "Gemini Live" : "Local Sandbox"}
              </span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-[#061220] hover:border-teal-400/35 px-3 py-1.5 text-xs font-medium text-slate-200 transition-all duration-200 cursor-pointer"
              >
                <History className="h-3.5 w-3.5 text-slate-400" />
                <span className="hidden sm:inline">History ({sessions.length})</span>
              </button>

              {showHistory && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-teal-400/20 bg-[#050e1a] shadow-2xl p-2 z-40 space-y-1 animate-fade-up">
                  <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-teal-300/80">
                    Saved Sessions
                  </div>
                  {sessions.length === 0 ? (
                    <div className="px-2.5 py-3 text-xs text-slate-500">No sessions yet.</div>
                  ) : (
                    sessions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => void handleSelectHistory(s.id)}
                        className="w-full text-left rounded-xl px-2.5 py-2 hover:bg-teal-500/10 transition cursor-pointer"
                      >
                        <div className="text-xs font-medium text-white truncate">{s.title}</div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
                          <span>{s.mode.toUpperCase()}</span>
                          <span>
                            {s.mastered_count}/{s.concept_count} mastered · {s.readiness_score}%
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowLaunch(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#facc15] hover:bg-[#fde047] px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-[0_0_16px_rgba(250,204,21,0.22)] transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              New Viva
            </button>
          </div>
        </div>
      </header>

      {backendError && (
        <div className="bg-rose-950/70 border-b border-rose-500/40 px-4 py-2 text-xs text-rose-200 flex items-center justify-between z-20">
          <span>{backendError}</span>
          <button
            type="button"
            onClick={() => void refreshMetadata()}
            className="underline font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Content */}
      {inLab && activeSession ? (
        <main className="relative z-10 flex-1 overflow-hidden p-3 sm:p-4">
          <div className="mx-auto grid h-full max-w-[1600px] grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-4 h-full min-h-0">
              <SandboxPanel session={activeSession} />
            </div>
            <div className="lg:col-span-4 h-full min-h-0">
              <InterrogationChat
                session={activeSession}
                submitting={submittingTurn}
                onSubmitAnswer={handleSubmitAnswer}
                onFinishSession={handleFinish}
              />
            </div>
            <div className="lg:col-span-4 h-full min-h-0">
              <MasteryGraphPanel
                key={`${activeSession.id}-${activeSession.completed}-${activeSession.repair_plan.length}`}
                session={activeSession}
              />
            </div>
          </div>
        </main>
      ) : (
        <main className="relative z-10 flex-1">
          <LandingView
            presets={presets}
            loading={loadingSession}
            hasActiveSession={Boolean(activeSession)}
            onResumeSession={() => setViewMode("lab")}
            onStartPreset={handleStartPreset}
            onStartCustom={handleStartCustom}
            onUploadFile={handleUploadFile}
          />
        </main>
      )}

      {showLaunch && (
        <LaunchModal
          presets={presets}
          loading={loadingSession}
          canClose={true}
          onClose={() => setShowLaunch(false)}
          onStartPreset={handleStartPreset}
          onStartCustom={handleStartCustom}
          onUploadFile={handleUploadFile}
        />
      )}

      {showSettings && (
        <SettingsModal
          initialKey={apiKey}
          initialDemo={useDemoMode}
          envConfigured={envKeyReady}
          onClose={() => setShowSettings(false)}
          onSave={saveSettings}
        />
      )}
    </div>
  );
}

function SettingsModal({
  initialKey,
  initialDemo,
  envConfigured,
  onClose,
  onSave,
}: {
  initialKey: string;
  initialDemo: boolean;
  envConfigured: boolean;
  onClose: () => void;
  onSave: (key: string, demo: boolean) => void;
}) {
  const [key, setKey] = useState(initialKey);
  const [demo, setDemo] = useState(initialDemo);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-up">
      <div className="w-full max-w-md rounded-3xl border border-teal-400/25 bg-[#050e1a] p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-teal-400" />
            <h3 className="text-sm font-bold text-white">Agent Engine Settings</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-300 mb-1.5">
              Gemini API Key (optional — stored in browser only)
            </label>
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder={
                envConfigured
                  ? "Server .env key detected (override optional)"
                  : "AIza... (leave blank for Local AST + Sandbox Demo Mode)"
              }
              className="w-full rounded-xl border border-slate-800 bg-[#02060d] px-3.5 py-2.5 text-xs text-white focus:border-teal-400/60 focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-2xl border border-slate-800 bg-[#02060d]/80 p-3.5 cursor-pointer hover:border-teal-400/30 transition">
            <input
              type="checkbox"
              checked={demo}
              onChange={(e) => setDemo(e.target.checked)}
              className="rounded border-slate-600 accent-teal-400"
            />
            <div>
              <div className="font-semibold text-slate-200">Force Local AST & Sandbox Mode</div>
              <div className="text-[11px] text-slate-400">
                Runs deterministic AST mutations + real Python sandbox without calling Gemini
              </div>
            </div>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-700 px-4 py-1.5 text-xs text-slate-300 hover:bg-slate-800 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(key, demo)}
            className="rounded-full bg-[#facc15] hover:bg-[#fde047] px-4 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;
