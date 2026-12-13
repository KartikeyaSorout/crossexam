from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


SessionMode = Literal["code", "notes"]
MasteryStatus = Literal["untested", "weak", "developing", "mastered"]
VerdictType = Literal["mastered", "partial", "bluff_detected", "misconception"]


class ConceptNode(BaseModel):
    id: str
    title: str
    summary: str
    line_ref: str | None = None
    difficulty: Literal["core", "intermediate", "advanced"] = "core"
    status: MasteryStatus = "untested"
    mastery_score: int = 0
    attempts: int = 0
    last_feedback: str | None = None


class ConceptEdge(BaseModel):
    source: str
    target: str
    relation: str = "prerequisite"


class SandboxRunResult(BaseModel):
    ok: bool
    stdout: str = ""
    stderr: str = ""
    error_type: str | None = None
    timed_out: bool = False
    duration_ms: int = 0


class SandboxMutation(BaseModel):
    id: str
    concept_id: str
    description: str
    line_number: int | None = None
    original_line: str = ""
    mutated_line: str = ""
    mutated_code: str
    test_harness: str = ""
    diff_lines: list[dict] = Field(default_factory=list)
    revealed: bool = False
    original_run: SandboxRunResult | None = None
    mutated_run: SandboxRunResult | None = None


class TurnVerdict(BaseModel):
    verdict: VerdictType
    score: int = Field(ge=0, le=100)
    bluff_detected: bool = False
    missing_insight: str
    feedback: str


class ChatMessage(BaseModel):
    id: str
    role: Literal["examiner", "student", "system"]
    content: str
    probe_type: str | None = None
    concept_id: str | None = None
    verdict: TurnVerdict | None = None
    created_at: str


class TraceEvent(BaseModel):
    id: str
    step: str
    tool: str
    detail: str
    status: Literal["ok", "warn", "info"] = "ok"
    created_at: str


class RepairItem(BaseModel):
    concept_id: str
    concept_title: str
    priority: Literal["high", "medium", "low"]
    estimated_minutes: int
    issue_diagnosed: str
    action_drill: str
    reference_hint: str


class CreateSessionRequest(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    mode: SessionMode = "code"
    content: str = Field(min_length=10, max_length=50000)
    language: str = "python"
    use_demo_mode: bool = False


class SubmitAnswerRequest(BaseModel):
    answer: str = Field(min_length=1, max_length=8000)
    request_scaffold: bool = False
    use_demo_mode: bool = False
    strictness: Literal["coach", "balanced", "strict"] = "balanced"


class SyntaxCheckRequest(BaseModel):
    code: str
    language: str = "python"


class SandboxRunRequest(BaseModel):
    original_code: str
    mutated_code: str
    test_harness: str = ""


class PresetItem(BaseModel):
    id: str
    title: str
    subtitle: str
    mode: SessionMode
    language: str
    content: str


class SessionState(BaseModel):
    id: str
    title: str
    mode: SessionMode
    language: str
    source_content: str
    engine_used: str
    readiness_score: int
    completed: bool = False
    active_concept_id: str | None = None
    concepts: list[ConceptNode] = Field(default_factory=list)
    edges: list[ConceptEdge] = Field(default_factory=list)
    active_mutation: SandboxMutation | None = None
    messages: list[ChatMessage] = Field(default_factory=list)
    trace: list[TraceEvent] = Field(default_factory=list)
    repair_plan: list[RepairItem] = Field(default_factory=list)
    created_at: str
    updated_at: str


class SessionSummary(BaseModel):
    id: str
    title: str
    mode: SessionMode
    readiness_score: int
    completed: bool
    concept_count: int
    mastered_count: int
    updated_at: str
