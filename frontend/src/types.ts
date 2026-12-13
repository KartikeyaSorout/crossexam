export type SessionMode = "code" | "notes";
export type MasteryStatus = "untested" | "weak" | "developing" | "mastered";
export type VerdictType = "mastered" | "partial" | "bluff_detected" | "misconception";

export interface ConceptNode {
  id: string;
  title: string;
  summary: string;
  line_ref?: string | null;
  difficulty: "core" | "intermediate" | "advanced";
  status: MasteryStatus;
  mastery_score: number;
  attempts: number;
  last_feedback?: string | null;
}

export interface ConceptEdge {
  source: string;
  target: string;
  relation: string;
}

export interface SandboxRunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  error_type?: string | null;
  timed_out: boolean;
  duration_ms: number;
}

export interface DiffLine {
  type: "context" | "removed" | "added";
  orig_line: number | null;
  mut_line: number | null;
  text: string;
}

export interface SandboxMutation {
  id: string;
  concept_id: string;
  description: string;
  line_number?: number | null;
  original_line: string;
  mutated_line: string;
  mutated_code: string;
  test_harness: string;
  diff_lines: DiffLine[];
  revealed: boolean;
  original_run?: SandboxRunResult | null;
  mutated_run?: SandboxRunResult | null;
}

export interface TurnVerdict {
  verdict: VerdictType;
  score: number;
  bluff_detected: boolean;
  missing_insight: string;
  feedback: string;
}

export interface ChatMessage {
  id: string;
  role: "examiner" | "student" | "system";
  content: string;
  probe_type?: string | null;
  concept_id?: string | null;
  verdict?: TurnVerdict | null;
  created_at: string;
}

export interface TraceEvent {
  id: string;
  step: string;
  tool: string;
  detail: string;
  status: "ok" | "warn" | "info";
  created_at: string;
}

export interface RepairItem {
  concept_id: string;
  concept_title: string;
  priority: "high" | "medium" | "low";
  estimated_minutes: number;
  issue_diagnosed: string;
  action_drill: string;
  reference_hint: string;
}

export interface PresetItem {
  id: string;
  title: string;
  subtitle: string;
  mode: SessionMode;
  language: string;
  content: string;
}

export interface SessionState {
  id: string;
  title: string;
  mode: SessionMode;
  language: string;
  source_content: string;
  engine_used: string;
  readiness_score: number;
  completed: boolean;
  active_concept_id?: string | null;
  concepts: ConceptNode[];
  edges: ConceptEdge[];
  active_mutation?: SandboxMutation | null;
  messages: ChatMessage[];
  trace: TraceEvent[];
  repair_plan: RepairItem[];
  created_at: string;
  updated_at: string;
}

export interface SessionSummary {
  id: string;
  title: string;
  mode: SessionMode;
  readiness_score: number;
  completed: boolean;
  concept_count: number;
  mastered_count: number;
  updated_at: string;
}
