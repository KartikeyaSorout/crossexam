import type {
  PresetItem,
  SandboxRunResult,
  SessionMode,
  SessionState,
  SessionSummary,
} from "./types";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";

function buildHeaders(apiKey?: string): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey && apiKey.trim()) {
    headers["X-Gemini-Api-Key"] = apiKey.trim();
  }
  return headers;
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchHealth(): Promise<{
  status: string;
  gemini_env_configured: boolean;
  gemini_model: string;
}> {
  const res = await fetch(`${API_BASE}/health`);
  return handleJson(res);
}

export async function fetchPresets(): Promise<PresetItem[]> {
  const res = await fetch(`${API_BASE}/presets`);
  return handleJson(res);
}

export async function fetchSessions(): Promise<SessionSummary[]> {
  const res = await fetch(`${API_BASE}/sessions`);
  return handleJson(res);
}

export async function fetchSession(sessionId: string): Promise<SessionState> {
  const res = await fetch(`${API_BASE}/sessions/${sessionId}`);
  return handleJson(res);
}

export async function createSession(params: {
  title: string;
  mode: SessionMode;
  content: string;
  language: string;
  useDemoMode: boolean;
  apiKey?: string;
}): Promise<SessionState> {
  const res = await fetch(`${API_BASE}/sessions`, {
    method: "POST",
    headers: buildHeaders(params.apiKey),
    body: JSON.stringify({
      title: params.title,
      mode: params.mode,
      content: params.content,
      language: params.language,
      use_demo_mode: params.useDemoMode,
    }),
  });
  return handleJson(res);
}

export async function uploadSessionFile(params: {
  file: File;
  title?: string;
  useDemoMode: boolean;
  apiKey?: string;
}): Promise<SessionState> {
  const form = new FormData();
  form.append("file", params.file);
  form.append("title", params.title ?? "");
  form.append("use_demo_mode", String(params.useDemoMode));

  const headers: Record<string, string> = {};
  if (params.apiKey && params.apiKey.trim()) {
    headers["X-Gemini-Api-Key"] = params.apiKey.trim();
  }

  const res = await fetch(`${API_BASE}/sessions/upload`, {
    method: "POST",
    headers,
    body: form,
  });
  return handleJson(res);
}

export async function submitAnswer(params: {
  sessionId: string;
  answer: string;
  requestScaffold?: boolean;
  useDemoMode: boolean;
  strictness?: "coach" | "balanced" | "strict";
  apiKey?: string;
}): Promise<SessionState> {
  const res = await fetch(`${API_BASE}/sessions/${params.sessionId}/answer`, {
    method: "POST",
    headers: buildHeaders(params.apiKey),
    body: JSON.stringify({
      answer: params.answer,
      request_scaffold: Boolean(params.requestScaffold),
      use_demo_mode: params.useDemoMode,
      strictness: params.strictness ?? "balanced",
    }),
  });
  return handleJson(res);
}

export async function checkSyntax(params: {
  code: string;
  language?: string;
}): Promise<{ valid: boolean; error: string | null }> {
  const res = await fetch(`${API_BASE}/syntax-check`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({
      code: params.code,
      language: params.language ?? "python",
    }),
  });
  return handleJson(res);
}

export async function finishSession(params: {
  sessionId: string;
  useDemoMode: boolean;
  apiKey?: string;
}): Promise<SessionState> {
  const res = await fetch(
    `${API_BASE}/sessions/${params.sessionId}/finish?use_demo_mode=${params.useDemoMode}`,
    {
      method: "POST",
      headers: buildHeaders(params.apiKey),
    }
  );
  return handleJson(res);
}

export async function runSandbox(params: {
  originalCode: string;
  mutatedCode: string;
  testHarness?: string;
}): Promise<{ original: SandboxRunResult; mutated: SandboxRunResult }> {
  const res = await fetch(`${API_BASE}/sandbox/run`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({
      original_code: params.originalCode,
      mutated_code: params.mutatedCode,
      test_harness: params.testHarness ?? "",
    }),
  });
  return handleJson(res);
}
