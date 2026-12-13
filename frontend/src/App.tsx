import { useEffect, useState } from "react";
import {
  Activity,
  Archive,
  ChevronDown,
  FileText,
  Play,
  RotateCcw,
  UserRound,
} from "lucide-react";
import {
  createSession,
  fetchHealth,
  fetchPresets,
  fetchSession,
  fetchSessions,
  finishSession,
  runSandbox,
  submitAnswer,
  uploadSessionFile,
} from "./api";
import type {
  PresetItem,
  SandboxRunResult,
  SessionMode,
  SessionState,
  SessionSummary,
  TurnVerdict,
} from "./types";
import {
  ArchiveModal,
  CandidateSettingsModal,
  DossierModal,
  TraceModal,
} from "./components/BrassModals";
import { VivaOverlay, type CenterTab } from "./components/VivaOverlay";
import { playStampThud, playSwitchClack, playTypewriterKey } from "./utils/sound";

const LAB_MODULES = [
  { name: "DSA Lab", presetId: "dsa-binary-search" },
  { name: "Recursion", presetId: "python-lru-recursion" },
  { name: "OS & DBMS", presetId: "os-dbms-viva-notes" },
] as const;

const NUMBER_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
const LETTER_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

const DEFAULT_CODE = `def solve_optimal_path(matrix, target):
    # VERIFYING RECURSION COMPLEXITY
    if not matrix: return False

    memo = {}
    return traverse(0, 0, memo)`;

export function App() {
  const [presets, setPresets] = useState<PresetItem[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [activeSession, setActiveSession] = useState<SessionState | null>(null);

  // Exact walnut-witness-console UI state
  const [selectedLab, setSelectedLab] = useState<string>("DSA Lab");
  const [toggles, setToggles] = useState<Record<string, boolean>>({
    "DSA Lab": true,
    Recursion: true,
    "OS & DBMS": false,
  });
  const [selectedTest, setSelectedTest] = useState<string>("TEST #1");
  const [needleGainStep, setNeedleGainStep] = useState<number>(0);
  const [sensitivityStep, setSensitivityStep] = useState<number>(0);
  const [crtCode, setCrtCode] = useState<string>(DEFAULT_CODE);
  const [analysisComplete, setAnalysisComplete] = useState<boolean>(false);

  // Interactive CrossExam drawer & modals
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [centerTab, setCenterTab] = useState<CenterTab>("viva");
  const [vivaInput, setVivaInput] = useState<string>("");

  const [showDossiers, setShowDossiers] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [showTrace, setShowTrace] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Settings
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem("crossexam_gemini_key") ?? ""
  );
  const [useDemoMode, setUseDemoMode] = useState(
    () => localStorage.getItem("crossexam_demo_mode") === "true"
  );
  const [soundEnabled, setSoundEnabled] = useState(
    () => localStorage.getItem("crossexam_sound_fx") !== "false"
  );
  const [envKeyReady, setEnvKeyReady] = useState(false);

  // Loading & Sandbox
  const [loadingSession, setLoadingSession] = useState(false);
  const [submittingTurn, setSubmittingTurn] = useState(false);
  const [sandboxRunning, setSandboxRunning] = useState(false);
  const [sandboxRuns, setSandboxRuns] = useState<{
    original: SandboxRunResult;
    mutated: SandboxRunResult;
  } | null>(null);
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
      setBackendError("Backend API unreachable at /api (port 8000).");
    }
  };

  useEffect(() => {
    void refreshMetadata();
  }, []);

  const applySession = (s: SessionState, labName?: string) => {
    setActiveSession(s);
    setCrtCode(s.source_content);
    setSandboxRuns(null);
    setAnalysisComplete(s.completed);
    if (labName) {
      setSelectedLab(labName);
    }
    setCenterTab("viva");
    setDrawerOpen(true);
  };

  const launchPresetByLab = async (labName: string, openDrawer = true) => {
    const mod = LAB_MODULES.find((m) => m.name === labName);
    const preset = presets.find((p) => p.id === mod?.presetId);
    setSelectedLab(labName);
    setAnalysisComplete(false);
    playSwitchClack(soundEnabled);

    if (!preset) return;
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
      setCrtCode(created.source_content);
      setSandboxRuns(null);
      setCenterTab("viva");
      if (openDrawer) setDrawerOpen(true);
      void refreshMetadata();
    } finally {
      setLoadingSession(false);
    }
  };

  const handleToggleModule = (labName: string) => {
    setToggles((prev) => ({ ...prev, [labName]: !prev[labName] }));
    void launchPresetByLab(labName, true);
  };

  const handleStartPreset = async (preset: PresetItem) => {
    playSwitchClack(soundEnabled);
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
      const matchingMod = LAB_MODULES.find((m) => m.presetId === preset.id);
      applySession(created, matchingMod?.name);
      setShowDossiers(false);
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
    playSwitchClack(soundEnabled);
    setLoadingSession(true);
    try {
      const created = await createSession({
        ...params,
        useDemoMode,
        apiKey,
      });
      applySession(created);
      setShowDossiers(false);
      void refreshMetadata();
    } finally {
      setLoadingSession(false);
    }
  };

  const handleUploadFile = async (file: File, title?: string) => {
    playSwitchClack(soundEnabled);
    setLoadingSession(true);
    try {
      const created = await uploadSessionFile({
        file,
        title,
        useDemoMode,
        apiKey,
      });
      applySession(created);
      setShowDossiers(false);
      void refreshMetadata();
    } finally {
      setLoadingSession(false);
    }
  };

  const handleSelectHistory = async (id: string) => {
    playSwitchClack(soundEnabled);
    setLoadingSession(true);
    try {
      const loaded = await fetchSession(id);
      applySession(loaded);
      setShowArchive(false);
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
      const latestMsg = updated.messages[updated.messages.length - 1];
      if (latestMsg?.verdict) {
        playStampThud(
          soundEnabled,
          latestMsg.verdict.bluff_detected || latestMsg.verdict.verdict === "misconception"
        );
      }
      if (updated.completed) setAnalysisComplete(true);
      void refreshMetadata();
    } finally {
      setSubmittingTurn(false);
    }
  };

  const handleFinishSession = async () => {
    if (!activeSession) return;
    setSubmittingTurn(true);
    try {
      const updated = await finishSession({
        sessionId: activeSession.id,
        useDemoMode,
        apiKey,
      });
      setActiveSession(updated);
      setAnalysisComplete(true);
      setCenterTab("repair");
      setDrawerOpen(true);
      playStampThud(soundEnabled, false);
      void refreshMetadata();
    } finally {
      setSubmittingTurn(false);
    }
  };

  const handleRunSandbox = async () => {
    if (!activeSession?.active_mutation) return;
    playSwitchClack(soundEnabled);
    setSandboxRunning(true);
    setCenterTab("sandbox");
    setDrawerOpen(true);
    try {
      const res = await runSandbox({
        originalCode: activeSession.source_content,
        mutatedCode: activeSession.active_mutation.mutated_code,
        testHarness: activeSession.active_mutation.test_harness,
      });
      setSandboxRuns(res);
      setAnalysisComplete(true);
    } finally {
      setSandboxRunning(false);
    }
  };

  const handleExecuteInterrogation = async () => {
    playSwitchClack(soundEnabled);
    const trimmed = crtCode.trim();
    if (!activeSession || (trimmed && trimmed !== activeSession.source_content.trim())) {
      const isPython = trimmed.includes("def ") || trimmed.includes("import ") || trimmed.includes("return ");
      if (trimmed.length >= 15) {
        await handleStartCustom({
          title: `${selectedLab} Analysis`,
          mode: isPython ? "code" : "notes",
          content: crtCode,
          language: isPython ? "python" : "text",
        });
        setAnalysisComplete(true);
      } else {
        await launchPresetByLab(selectedLab, true);
      }
      return;
    }

    setAnalysisComplete(true);
    if (activeSession.mode === "code" && activeSession.active_mutation) {
      await handleRunSandbox();
    } else {
      setCenterTab("viva");
      setDrawerOpen(true);
    }
  };

  const handleTestButton = (label: string) => {
    playSwitchClack(soundEnabled);
    setSelectedTest(label);
    if (label === "STRESS TEST") {
      if (activeSession?.mode === "code" && activeSession.active_mutation) {
        void handleRunSandbox();
      } else {
        void launchPresetByLab(selectedLab, true);
      }
      return;
    }
    if (activeSession) {
      setCenterTab("graph");
      setDrawerOpen(true);
    } else {
      void launchPresetByLab(selectedLab, true);
    }
  };

  const handleTypewriterPress = (char: string) => {
    playTypewriterKey(soundEnabled);
    if (drawerOpen && centerTab === "viva" && activeSession && !activeSession.completed) {
      if (char === "⌫") {
        setVivaInput((v) => v.slice(0, -1));
      } else if (char === "↵") {
        if (vivaInput.trim() && !submittingTurn) {
          const ans = vivaInput.trim();
          setVivaInput("");
          void handleSubmitAnswer(ans, false);
        }
      } else {
        setVivaInput((v) => v + (char === " " ? " " : char.toLowerCase()));
      }
      return;
    }

    // Type directly into the CRT monitor code editor (matching Lovable behavior)
    if (char === "⌫") {
      setCrtCode((prev) => prev.slice(0, -1));
    } else {
      setCrtCode((prev) => prev + char);
    }
    setAnalysisComplete(false);
  };

  const handleReset = () => {
    playSwitchClack(soundEnabled);
    setAnalysisComplete(false);
    setCrtCode(DEFAULT_CODE);
    setDrawerOpen(false);
  };

  const handleSaveSettings = (key: string, demo: boolean, sound: boolean) => {
    setApiKey(key);
    setUseDemoMode(demo);
    setSoundEnabled(sound);
    localStorage.setItem("crossexam_gemini_key", key);
    localStorage.setItem("crossexam_demo_mode", String(demo));
    localStorage.setItem("crossexam_sound_fx", String(sound));
    setShowSettings(false);
    playSwitchClack(sound);
  };

  // Live computed telemetry
  const lastVerdict: TurnVerdict | null = (() => {
    if (!activeSession) return null;
    for (let i = activeSession.messages.length - 1; i >= 0; i--) {
      if (activeSession.messages[i].verdict) return activeSession.messages[i].verdict ?? null;
    }
    return null;
  })();

  const scoreOutOf1000 = activeSession ? activeSession.readiness_score * 10 : 842;
  const truthIndex = activeSession
    ? Number(Math.max(12, Math.min(99.9, activeSession.readiness_score * 0.92 + 8)).toFixed(1))
    : 94.2;
  const weakCount = activeSession
    ? activeSession.concepts.filter((c) => c.status === "weak").length
    : 0;
  const stressLevel = activeSession
    ? Math.max(8, Math.min(96, 12 + weakCount * 19 + (lastVerdict?.bluff_detected ? 24 : 0)))
    : 12;

  const concepts = activeSession?.concepts ?? [];
  const masteredCount = concepts.filter((c) => c.status === "mastered").length;
  const testedCount = concepts.filter((c) => c.attempts > 0).length;
  const edgeCasesVal =
    activeSession && concepts.length > 0
      ? Math.round((testedCount / concepts.length) * 100)
      : 82;

  const sessionCode = activeSession ? activeSession.id.slice(0, 4).toUpperCase() : "0241";
  const speedMultiplier = 1 + sensitivityStep * 0.25;
  const gainScale = 1 + needleGainStep * 0.08;

  return (
    <main className="console-page">
      <div className="console-shell">
        <div className="score-tab" aria-label={`Current score ${scoreOutOf1000} out of 1000`}>
          <span>SCORE:</span>
          <strong>{scoreOutOf1000}</strong>
          <span>/ 1000</span>
        </div>

        <header className="top-rail">
          <nav className="nav-group nav-left" aria-label="Main sections">
            <button
              type="button"
              className="rail-button"
              onClick={() => {
                playSwitchClack(soundEnabled);
                setShowDossiers(true);
              }}
            >
              <FileText size={13} /> Dossiers
            </button>

            {LAB_MODULES.map((mod) => (
              <button
                key={mod.name}
                type="button"
                disabled={loadingSession}
                className={`rail-button ${selectedLab === mod.name ? "rail-button-selected" : ""}`}
                onClick={() => void launchPresetByLab(mod.name, true)}
              >
                {mod.name}
              </button>
            ))}
          </nav>

          <button
            type="button"
            className="brand-plaque"
            onClick={() => {
              playSwitchClack(soundEnabled);
              setDrawerOpen((v) => !v);
            }}
            title="CrossExam — Toggle Interrogation Deck"
          >
            <span className="brand-title">CROSSEXAM</span>
            <span className="brand-subtitle">
              THE ALGORITHMIC POLYGRAPH · INTERROGATION PROTOCOL V1.0
            </span>
          </button>

          <nav className="nav-group nav-right" aria-label="Session controls">
            <button
              type="button"
              className="rail-button"
              onClick={() => {
                playSwitchClack(soundEnabled);
                setShowArchive(true);
              }}
            >
              <Archive size={13} /> The Archive
            </button>

            <button
              type="button"
              className="session-button"
              onClick={() => {
                playSwitchClack(soundEnabled);
                setDrawerOpen((v) => !v);
              }}
              title="Open / Minimize Live Viva Interrogation Deck"
            >
              <span className="live-dot" /> Session #{sessionCode} ·{" "}
              {activeSession?.completed ? "Done" : "Live"}
            </button>

            <button
              type="button"
              className="candidate-button"
              onClick={() => {
                playSwitchClack(soundEnabled);
                setShowSettings(true);
              }}
              title="Candidate Settings & Engine Configuration"
            >
              <UserRound size={14} /> Candidate #0482 <ChevronDown size={11} />
            </button>
          </nav>

          <div className="rail-screw rail-screw-left" />
          <div className="rail-screw rail-screw-right" />
        </header>

        {backendError && (
          <div className="mt-1 rounded bg-red-950/90 border border-red-500/60 px-3 py-1 text-[11px] text-red-100 flex items-center justify-between">
            <span>{backendError}</span>
            <button
              type="button"
              onClick={() => void refreshMetadata()}
              className="underline font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        <section className="console-grid" aria-label="CrossExam interrogation console">
          {/* LEFT COLUMN */}
          <aside className="left-column">
            <div className="left-top-grid">
              <div className="module-stack">
                {LAB_MODULES.map((mod) => {
                  const isOn = toggles[mod.name];
                  return (
                    <section key={mod.name} className="toggle-module brass-panel">
                      <h2>{mod.name}</h2>
                      <div className="toggle-row">
                        <button
                          type="button"
                          className={`hardware-switch ${isOn ? "switch-on" : ""}`}
                          onClick={() => handleToggleModule(mod.name)}
                          aria-label={`Toggle ${mod.name}`}
                          aria-pressed={isOn}
                        >
                          <span className="switch-lever" />
                        </button>
                        <span className="switch-off">OFF</span>
                        <span className={`status-lamp ${isOn ? "lamp-active" : ""}`} />
                        <span className="switch-active">
                          {isOn ? (mod.name === "OS & DBMS" ? "ENGAGED" : "ACTIVE") : "IDLE"}
                        </span>
                      </div>
                    </section>
                  );
                })}
              </div>

              <div className="gauges-stack">
                <Gauge
                  label="Truth consistency"
                  value={String(Math.round(truthIndex))}
                  tone="cream"
                />
                <Gauge label="Memory leak" value={String(stressLevel)} tone="red" />
                <Gauge label="Edge cases" value={String(edgeCasesVal)} tone="cream" />
              </div>
            </div>

            <div className="clipboard brass-panel">
              <div className="clip-hardware" />
              <div className="clip-paper">
                <div className="paper-heading">INTERROGATION FILE //</div>
                <div className="paper-subheading">
                  {activeSession ? activeSession.title : "CANDIDATE DOSSIER"}
                </div>
                <div className="paper-checks">
                  {concepts.length > 0 ? (
                    concepts.slice(0, 3).map((c) => (
                      <span key={c.id}>
                        {c.status === "mastered" ? "☑" : c.status === "weak" ? "☒" : "☐"}{" "}
                        <i>{c.title}</i>
                      </span>
                    ))
                  ) : (
                    <>
                      <span>
                        ☑ <i>________________</i>
                      </span>
                      <span>
                        ☑ <i>______________</i>
                      </span>
                      <span>
                        ☑ <i>_________________</i>
                      </span>
                    </>
                  )}
                </div>
                <div className="paper-results">
                  TEST CASE RESULTS:{" "}
                  {activeSession ? `${masteredCount}/${concepts.length} PASSED` : "12/12 PASSED"}
                </div>
                <div className="test-grid">
                  {["TEST #1", "TEST #2", "TEST #3", "STRESS TEST"].map((btn) => (
                    <button
                      key={btn}
                      type="button"
                      className={`test-button ${selectedTest === btn ? "test-selected test-button-selected" : ""}`}
                      onClick={() => handleTestButton(btn)}
                    >
                      {btn}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="knob-row">
              <Dial
                label="Needle gain"
                value={needleGainStep}
                onTurn={() => {
                  playSwitchClack(soundEnabled);
                  setNeedleGainStep((v) => (v + 1) % 6);
                }}
              />
              <Dial
                label="Sensitivity"
                value={sensitivityStep}
                onTurn={() => {
                  playSwitchClack(soundEnabled);
                  setSensitivityStep((v) => (v + 1) % 6);
                }}
              />
            </div>
          </aside>

          {/* CENTER SCOPE PANEL */}
          <section className="scope-panel brass-panel" aria-label="Polygraph readings">
            <div className="scope-header">
              <CablePort side="left" />
              <div className="readout readout-truth">
                <span>TRUTH INDEX:</span>
                <strong>{truthIndex.toFixed(1)}%</strong>
              </div>
              <div className="readout readout-stress">
                <span>STRESS LEVEL:</span>
                <strong>{stressLevel}%</strong>
              </div>
              <CablePort side="right" />
            </div>

            <div className="scope-body">
              <div className="scope-screws">
                <span>✦</span>
                <span>✦</span>
                <span>✦</span>
              </div>

              <div className="plot-labels">
                <div className="pulse-label">
                  PULSE
                  <br />
                  (TIME)
                </div>
                <div className="breath-label">
                  RESPIRATION
                  <br />
                  (MEMORY)
                </div>
                <div className="galvanic-label">
                  GALVANIC
                  <br />
                  (EDGE CASES)
                </div>
              </div>

              <div className="plot-window">
                <div className="plot-scale plot-scale-top">
                  0　　 5　　 10　　 15　　 20　　 25　　 30
                </div>

                <svg
                  className="wave-svg"
                  viewBox="0 0 660 440"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label="Three live polygraph waveforms"
                >
                  <defs>
                    <pattern id="small-grid" width="13.2" height="13.2" patternUnits="userSpaceOnUse">
                      <path
                        d="M 13.2 0 L 0 0 0 13.2"
                        fill="none"
                        stroke="var(--grid-fine)"
                        strokeWidth="0.7"
                      />
                    </pattern>
                    <pattern id="large-grid" width="66" height="66" patternUnits="userSpaceOnUse">
                      <rect width="66" height="66" fill="url(#small-grid)" />
                      <path
                        d="M 66 0 L 0 0 0 66"
                        fill="none"
                        stroke="var(--grid-major)"
                        strokeWidth="1.1"
                      />
                    </pattern>
                    <filter id="wave-glow" x="-20%" y="-30%" width="140%" height="160%">
                      <feGaussianBlur stdDeviation="1.2" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  <rect width="660" height="440" fill="var(--plot-paper)" />
                  <rect width="660" height="440" fill="url(#large-grid)" />

                  <g
                    style={{
                      transform: `scaleY(${gainScale})`,
                      transformOrigin: "center",
                      transition: "transform 0.25s ease",
                    }}
                  >
                    <path
                      className="scope-trace trace-red"
                      style={{ animationDuration: `${8 / speedMultiplier}s` }}
                      d="M0 112 C55 111 80 114 108 112 S145 115 168 110 C180 102 192 118 202 108 C211 102 215 122 223 104 C230 82 233 45 239 22 C245 66 248 164 254 185 C260 104 263 64 269 52 C276 94 280 128 286 114 C293 71 298 69 304 95 C311 125 317 115 323 102 C330 81 336 87 342 104 C351 120 359 117 367 111 C382 105 400 108 415 110 C446 113 470 108 492 110 C520 114 550 107 578 109 C607 111 633 109 660 108"
                    />
                    <path
                      className="scope-trace trace-green"
                      style={{ animationDuration: `${11 / speedMultiplier}s` }}
                      d="M0 218 C44 219 80 216 110 218 S150 217 173 219 C184 218 192 218 202 219 C213 213 220 225 228 219 C236 213 241 212 247 218 C253 228 258 230 264 218 C271 202 276 201 282 215 C289 225 294 220 301 217 C322 211 336 220 352 217 C380 213 407 219 436 218 C470 218 489 215 514 218 C546 221 571 216 598 218 C622 220 642 218 660 218"
                    />
                    <path
                      className="scope-trace trace-slate"
                      style={{ animationDuration: `${13 / speedMultiplier}s` }}
                      d="M0 350 C46 351 78 349 110 350 S151 351 174 350 C184 349 193 353 201 350 C211 348 220 353 228 350 C239 347 245 349 251 350 C259 346 264 310 270 295 C277 317 280 365 287 356 C296 338 302 321 309 329 C316 339 321 362 328 363 C336 360 341 346 348 345 C357 343 362 370 371 365 C381 358 388 341 397 343 C407 346 413 356 423 355 C445 353 458 346 476 350 C500 355 516 349 538 350 C567 351 584 348 608 350 C629 352 643 349 660 350"
                    />
                  </g>

                  <path className="trace-baseline" d="M0 112 H660 M0 218 H660 M0 350 H660" />
                  <circle className="trace-beacon" cx="504" cy="110" r="3" />
                  <circle className="trace-beacon green-beacon" cx="504" cy="218" r="3" />
                </svg>

                <div className="plot-scale plot-scale-bottom">
                  0　　　5　　　10　　　15　　　20　　　25　　　30
                </div>
              </div>

              <div className="result-stamp stamp-bluff">
                {lastVerdict?.verdict === "mastered" || analysisComplete
                  ? "ANALYSIS COMPLETE"
                  : "BLUFF DETECTED"}
                <small>
                  {lastVerdict?.missing_insight
                    ? lastVerdict.missing_insight.toUpperCase()
                    : analysisComplete
                    ? "NO ANOMALIES FOUND · REVIEW COMPLETE"
                    : "O(??) TIME COMPLEXITY DETECTED · BRUTE-FORCE ATTEMPT"}
                </small>
              </div>

              <div className="result-stamp stamp-verified">
                VERIFIED
                <small>
                  {lastVerdict
                    ? `CAUSAL SCORE: ${lastVerdict.score}/100 · MEMORY COMPLIANT`
                    : "O(1) OPTIMAL SOLUTION · MEMORY COMPLIANT"}
                </small>
              </div>

              <div className="metal-probes" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>

              {/* Interactive Viva / Sandbox / Graph / Repair Overlay inside scope-body */}
              {drawerOpen && (
                <VivaOverlay
                  session={activeSession}
                  activeTab={centerTab}
                  onChangeTab={(t) => {
                    playSwitchClack(soundEnabled);
                    setCenterTab(t);
                  }}
                  onClose={() => {
                    playSwitchClack(soundEnabled);
                    setDrawerOpen(false);
                  }}
                  onOpenTrace={() => setShowTrace(true)}
                  submitting={submittingTurn}
                  sandboxRunning={sandboxRunning}
                  sandboxRuns={sandboxRuns}
                  vivaInput={vivaInput}
                  onChangeVivaInput={setVivaInput}
                  onSubmitAnswer={handleSubmitAnswer}
                  onFinishSession={handleFinishSession}
                  onRunSandbox={handleRunSandbox}
                  onQuickStart={() => void launchPresetByLab(selectedLab, true)}
                />
              )}
            </div>

            <div className="scope-bottom">
              <CablePort side="left" />
              <button
                type="button"
                onClick={() => {
                  playSwitchClack(soundEnabled);
                  setDrawerOpen((v) => !v);
                }}
                className="scope-status"
                title="Toggle Viva Examiner & Sandbox Deck"
              >
                <Activity size={12} /> LIVE BIOMETRIC FEED{" "}
                {drawerOpen ? "(HIDE DECK)" : "(OPEN VIVA DECK)"}
              </button>
              <span className="scope-hash">
                {selectedLab.toUpperCase()} · {selectedTest}
              </span>
            </div>
          </section>

          {/* RIGHT COLUMN */}
          <aside className="right-column">
            <section className="terminal-panel brass-panel">
              <div className="monitor-frame">
                <div className="monitor-screen">
                  <textarea
                    aria-label="Candidate code editor"
                    spellCheck={false}
                    value={crtCode}
                    onChange={(e) => {
                      setCrtCode(e.target.value);
                      setAnalysisComplete(false);
                    }}
                  />
                  <span className="terminal-cursor" aria-hidden="true">
                    ▯
                  </span>
                </div>
              </div>

              <div className="integrity-bar">
                <span>
                  {loadingSession
                    ? "INITIALIZING PROTOCOL..."
                    : submittingTurn
                    ? "ANALYZING DEFENSE..."
                    : analysisComplete
                    ? "ANALYSIS COMPLETE"
                    : "CODE INTEGRITY: TESTING..."}
                </span>
                <strong>SYNTAX: PASSED</strong>
              </div>

              <div className="typewriter" aria-label="On-screen keyboard">
                <div className="key-row number-keys">
                  {NUMBER_KEYS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className="type-key"
                      onClick={() => handleTypewriterPress(k)}
                      aria-label={`Type ${k}`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                {LETTER_ROWS.map((row) => (
                  <div key={row} className="key-row">
                    {Array.from(row).map((k) => (
                      <button
                        key={k}
                        type="button"
                        className="type-key"
                        onClick={() => handleTypewriterPress(k)}
                        aria-label={`Type ${k}`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                ))}
                <div className="key-row bottom-keys">
                  <button
                    type="button"
                    className="type-key type-key-wide"
                    onClick={() => handleTypewriterPress("⌫")}
                    aria-label="Backspace"
                  >
                    ⌫
                  </button>
                  <button
                    type="button"
                    className="space-key"
                    onClick={() => handleTypewriterPress(" ")}
                    aria-label="Space"
                  />
                  <button
                    type="button"
                    className="type-key type-key-wide"
                    onClick={() =>
                      handleTypewriterPress(drawerOpen && centerTab === "viva" ? "↵" : "\n")
                    }
                    aria-label="Enter"
                  >
                    ↵
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={loadingSession || submittingTurn}
                className="execute-button"
                onClick={() => void handleExecuteInterrogation()}
              >
                <Play size={16} fill="currentColor" />
                <span>
                  {loadingSession ? "Initializing..." : "Execute Interrogation"}
                  <small>Submit code for analysis</small>
                </span>
              </button>
            </section>

            <div className="instrument-footnote">
              <span>UNIT 04 · LABORATORY</span>
              <button type="button" aria-label="Reset analysis" onClick={handleReset}>
                <RotateCcw size={12} /> RESET
              </button>
            </div>
          </aside>
        </section>

        <footer className="bottom-rail">
          <span>INTERROGATION PROTOCOL ACTIVE</span>
          <span>SECURE CHANNEL · 256-BIT ENCRYPTION</span>
          <span>BUILD 1.0.24</span>
        </footer>
      </div>

      {/* Modals */}
      {showDossiers && (
        <DossierModal
          presets={presets}
          loading={loadingSession}
          onClose={() => setShowDossiers(false)}
          onStartPreset={handleStartPreset}
          onStartCustom={handleStartCustom}
          onUploadFile={handleUploadFile}
        />
      )}

      {showArchive && (
        <ArchiveModal
          sessions={sessions}
          onSelect={handleSelectHistory}
          onClose={() => setShowArchive(false)}
        />
      )}

      {showTrace && activeSession && (
        <TraceModal session={activeSession} onClose={() => setShowTrace(false)} />
      )}

      {showSettings && (
        <CandidateSettingsModal
          initialKey={apiKey}
          initialDemo={useDemoMode}
          initialSound={soundEnabled}
          envConfigured={envKeyReady}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveSettings}
        />
      )}
    </main>
  );
}

function Gauge({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "cream" | "red";
}) {
  const num = Number(value) || 0;
  const deg = Math.max(-55, Math.min(55, (num - 50) * 1.1));
  return (
    <div className="gauge-housing" aria-label={`${label}: ${value}%`}>
      <div className={`gauge-face gauge-${tone}`}>
        <span className="gauge-arc" />
        <span className="gauge-caption">{label}</span>
        <span className="gauge-needle" style={{ transform: `rotate(${deg}deg)` }} />
        <span className="gauge-hub" />
        <span className="gauge-value">{value}%</span>
      </div>
    </div>
  );
}

function Dial({
  label,
  value,
  onTurn,
}: {
  label: string;
  value: number;
  onTurn: () => void;
}) {
  return (
    <div className="dial-wrap">
      <button
        type="button"
        className="dial-control"
        onClick={onTurn}
        aria-label={`${label}, setting ${value + 1}`}
      >
        <span
          className="dial-indicator"
          style={{ transform: `rotate(${value * 24 - 60}deg)` }}
        />
      </button>
      <span>{label}</span>
    </div>
  );
}

function CablePort({ side }: { side: "left" | "right" }) {
  return (
    <span className={`cable-port cable-${side}`} aria-hidden="true">
      <i />
    </span>
  );
}

export default App;
