from __future__ import annotations

import ast
import json
import os
import re
import uuid
from typing import Any

from .db import utc_now
from .models import (
    ChatMessage,
    ConceptEdge,
    ConceptNode,
    RepairItem,
    SandboxMutation,
    SessionMode,
    SessionState,
    TraceEvent,
    TurnVerdict,
)
from .sandbox import build_diff_lines, execute_python_sandbox, synthesize_python_mutation

DEFAULT_GEMINI_MODEL = os.environ.get("CROSSEXAM_GEMINI_MODEL", "gemini-2.5-flash")

BLUFF_PHRASES = {
    "idk",
    "i don't know",
    "dont know",
    "no idea",
    "just works",
    "it works",
    "because it's faster",
    "standard way",
    "memorized",
}

SHORT_BLUFF_WORDS = {"skip", "pass", "guess", "maybe", "yes", "no", "ok", "idk"}


def _uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


def _trace(step: str, tool: str, detail: str, status: str = "ok") -> TraceEvent:
    return TraceEvent(
        id=_uid("tr"),
        step=step,
        tool=tool,
        detail=detail,
        status=status,  # type: ignore[arg-type]
        created_at=utc_now(),
    )


def _compute_readiness(concepts: list[ConceptNode]) -> int:
    if not concepts:
        return 0
    return round(sum(c.mastery_score for c in concepts) / len(concepts))


def _resolve_gemini_client(api_key: str | None, use_demo_mode: bool):
    if use_demo_mode:
        return None
    key = (api_key or os.environ.get("GEMINI_API_KEY") or "").strip()
    if not key:
        return None
    try:
        from google import genai

        return genai.Client(api_key=key)
    except Exception:
        return None


def _gemini_json(client: Any, prompt: str) -> dict[str, Any] | None:
    try:
        from google.genai import types

        resp = client.models.generate_content(
            model=DEFAULT_GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.35,
            ),
        )
        raw = (resp.text or "").strip()
        if raw.startswith("```"):
            raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.DOTALL)
        return json.loads(raw)
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Local AST / Heuristic Concept Extraction & Evaluation (Zero-Key Fallback)
# ---------------------------------------------------------------------------


def _extract_code_concepts_local(code: str) -> tuple[list[ConceptNode], list[ConceptEdge]]:
    concepts: list[ConceptNode] = []
    edges: list[ConceptEdge] = []

    try:
        tree = ast.parse(code)
    except SyntaxError:
        tree = None

    func_names: list[str] = []
    has_recursion = False
    loop_lines: list[int] = []
    cond_lines: list[int] = []
    div_lines: list[int] = []
    default_none_lines: list[int] = []

    if tree is not None:
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef):
                func_names.append(node.name)
                for inner in ast.walk(node):
                    if (
                        isinstance(inner, ast.Call)
                        and isinstance(inner.func, ast.Name)
                        and inner.func.id == node.name
                    ):
                        has_recursion = True
                for d in node.args.defaults:
                    if isinstance(d, ast.Constant) and d.value is None:
                        default_none_lines.append(node.lineno)
            elif isinstance(node, (ast.While, ast.For)):
                loop_lines.append(node.lineno)
            elif isinstance(node, ast.If):
                cond_lines.append(node.lineno)
            elif isinstance(node, ast.BinOp) and isinstance(node.op, ast.FloorDiv):
                div_lines.append(node.lineno)

    lower_code = code.lower()
    if "binary_search" in lower_code:
        concepts = [
            ConceptNode(
                id="c1",
                title="Loop Invariant & Boundary Termination",
                summary="Why `while left <= right` is required instead of `<`, and how single-element search windows behave.",
                line_ref=f"Line {loop_lines[0]}" if loop_lines else "Loop condition",
                difficulty="core",
            ),
            ConceptNode(
                id="c2",
                title="Midpoint Formula & Overflow Safety",
                summary="Why `left + (right - left) // 2` avoids overflow and enforces integer indexing.",
                line_ref=f"Line {div_lines[0]}" if div_lines else "Midpoint calc",
                difficulty="core",
            ),
            ConceptNode(
                id="c3",
                title="Search Space Narrowing (+1 / -1)",
                summary="Why updating `left = mid + 1` and `right = mid - 1` guarantees convergence without infinite loops.",
                line_ref="Pointer updates",
                difficulty="intermediate",
            ),
            ConceptNode(
                id="c4",
                title="Time & Space Complexity Guarantees",
                summary="Why halving the search interval yields O(log n) worst-case time and O(1) auxiliary space.",
                line_ref="Overall function",
                difficulty="advanced",
            ),
        ]
    elif "count_ways" in lower_code or has_recursion:
        concepts = [
            ConceptNode(
                id="c1",
                title="Base Cases & Negative Input Guards",
                summary="Distinguishing `n == 0` (1 valid empty path) from `n < 0` (0 invalid paths) to stop recursion safely.",
                line_ref=f"Line {cond_lines[0]}" if cond_lines else "Base cases",
                difficulty="core",
            ),
            ConceptNode(
                id="c2",
                title="Mutable Default Argument Trap",
                summary="Why `memo=None` initialized inside the function prevents shared state leakage across independent calls.",
                line_ref=f"Line {default_none_lines[0]}" if default_none_lines else "Signature",
                difficulty="intermediate",
            ),
            ConceptNode(
                id="c3",
                title="Memoization Lookup vs Recomputation",
                summary="How caching `memo[n]` collapses exponential O(2^n) recursion trees into linear O(n) subproblems.",
                line_ref="Memo cache",
                difficulty="intermediate",
            ),
            ConceptNode(
                id="c4",
                title="Recursion Depth & Space Complexity",
                summary="Call stack height O(n) and dictionary storage O(n), plus Python recursion limit implications.",
                line_ref="Call stack",
                difficulty="advanced",
            ),
        ]
    else:
        target_fn = func_names[0] if func_names else "submitted code"
        concepts.append(
            ConceptNode(
                id="c1",
                title=f"Core Control Flow in `{target_fn}`",
                summary="Execution path, loop/branch invariants, and primary responsibility of the implementation.",
                line_ref=f"Line {loop_lines[0]}" if loop_lines else (f"Line {cond_lines[0]}" if cond_lines else "Main block"),
                difficulty="core",
            )
        )
        concepts.append(
            ConceptNode(
                id="c2",
                title="Boundary & Edge-Case Handling",
                summary="Behavior on empty, single-element, negative, or unexpected boundary inputs.",
                line_ref=f"Line {cond_lines[0]}" if cond_lines else "Conditionals",
                difficulty="intermediate",
            )
        )
        concepts.append(
            ConceptNode(
                id="c3",
                title="State Updates & Termination",
                summary="How variables/data structures mutate per step and what guarantees finite termination.",
                line_ref=f"Line {loop_lines[0]}" if loop_lines else "State mutations",
                difficulty="intermediate",
            )
        )
        concepts.append(
            ConceptNode(
                id="c4",
                title="Asymptotic Complexity & Tradeoffs",
                summary="Time and space scaling as input size grows and potential bottleneck operations.",
                line_ref="Full module",
                difficulty="advanced",
            )
        )

    for i in range(len(concepts) - 1):
        edges.append(
            ConceptEdge(
                source=concepts[i].id,
                target=concepts[i + 1].id,
                relation="builds_into",
            )
        )
    return concepts, edges


def _extract_notes_concepts_local(notes: str) -> tuple[list[ConceptNode], list[ConceptEdge]]:
    lower = notes.lower()
    if "coffman" in lower or "deadlock" in lower or "b+ tree" in lower:
        concepts = [
            ConceptNode(
                id="c1",
                title="Coffman Deadlock Conditions",
                summary="Mutual exclusion, hold-and-wait, no preemption, and circular wait — all four must hold simultaneously.",
                line_ref="Section 1",
                difficulty="core",
            ),
            ConceptNode(
                id="c2",
                title="Safe vs Unsafe State (Banker's Algorithm)",
                summary="Why an unsafe state does NOT guarantee immediate deadlock, only risk if max remaining needs are requested.",
                line_ref="Section 1",
                difficulty="intermediate",
            ),
            ConceptNode(
                id="c3",
                title="B+ Tree Leaf Sibling Pointers vs Hash Index",
                summary="Why high fan-out internal routing keys and linked leaves make B+ Trees ideal for range queries.",
                line_ref="Section 2",
                difficulty="intermediate",
            ),
            ConceptNode(
                id="c4",
                title="Concurrency Anomalies & Phantom Reads",
                summary="Distinguishing Dirty Reads, Non-Repeatable Reads, and Phantom Reads (gap/next-key locks).",
                line_ref="Section 3",
                difficulty="advanced",
            ),
        ]
    else:
        lines = [ln.strip() for ln in notes.splitlines() if ln.strip()]
        headings = [ln.lstrip("#0123456789. -") for ln in lines if len(ln) < 90][:4]
        while len(headings) < 3:
            headings.append(f"Core Principle #{len(headings) + 1}")
        concepts = [
            ConceptNode(
                id=f"c{idx + 1}",
                title=h[:64],
                summary=f"Conceptual mechanism, assumptions, and failure modes behind '{h[:48]}'.",
                line_ref=f"Topic {idx + 1}",
                difficulty="core" if idx == 0 else ("intermediate" if idx < 2 else "advanced"),
            )
            for idx, h in enumerate(headings[:4])
        ]

    edges = [
        ConceptEdge(source=concepts[i].id, target=concepts[i + 1].id, relation="prerequisite")
        for i in range(len(concepts) - 1)
    ]
    return concepts, edges


def _keywords_for_concept(concept: ConceptNode, source_content: str) -> list[str]:
    text = f"{concept.title} {concept.summary}".lower()
    tokens = re.findall(r"[a-z_][a-z0-9_]{2,}", text)
    stop = {"the", "and", "why", "how", "for", "with", "into", "from", "that", "this", "what", "are", "when", "does"}
    kws = [t for t in tokens if t not in stop]
    # Add domain-specific causal words
    if "boundary" in text or "invariant" in text or "termination" in text:
        kws += ["equal", "single", "element", "skip", "miss", "last", "converge", "infinite", "loop", "off"]
    if "midpoint" in text or "overflow" in text:
        kws += ["overflow", "integer", "float", "floor", "index", "typeerror", "int"]
    if "narrowing" in text or "+1" in text or "-1" in text:
        kws += ["infinite", "loop", "stuck", "converge", "progress", "already", "checked"]
    if "complexity" in text or "scaling" in text:
        kws += ["log", "half", "halves", "linear", "exponential", "stack", "space", "cache", "memo"]
    if "base case" in text or "negative" in text:
        kws += ["stop", "infinite", "recursionerror", "valid", "empty", "zero", "path", "count"]
    if "mutable" in text or "default" in text:
        kws += ["shared", "persist", "across", "calls", "pollute", "fresh", "dict", "state"]
    if "coffman" in text or "deadlock" in text:
        kws += ["circular", "preemption", "hold", "wait", "mutual", "break", "prevent", "four"]
    if "safe" in text or "banker" in text:
        kws += ["sequence", "unsafe", "guarantee", "maximum", "claim", "necessarily", "risk"]
    if "b+ tree" in text or "leaf" in text or "hash" in text:
        kws += ["range", "between", "sorted", "sequential", "leaf", "fan", "height", "equality"]
    if "phantom" in text or "anomal" in text or "isolation" in text:
        kws += ["insert", "range", "new", "row", "gap", "lock", "serializable", "update", "uncommitted"]
    return list(dict.fromkeys(kws))


def _evaluate_answer_local(
    concept: ConceptNode,
    answer: str,
    request_scaffold: bool,
    source_content: str,
    has_mutation: bool,
    strictness: str = "balanced",
) -> TurnVerdict:
    clean = answer.strip().lower()
    words = re.findall(r"[a-z0-9_]+", clean)

    if request_scaffold:
        return TurnVerdict(
            verdict="partial",
            score=35,
            bluff_detected=False,
            missing_insight=f"Requested guided hint on {concept.title}.",
            feedback="Good instinct asking for a hint instead of guessing. Let's break down the exact mechanism step by step.",
        )

    is_bluff_phrase = (
        any(phrase in clean for phrase in BLUFF_PHRASES)
        or (len(words) < 10 and any(w in SHORT_BLUFF_WORDS for w in words))
        or (len(words) < 10 and "not sure" in clean)
    )
    if is_bluff_phrase or len(words) < 5:
        return TurnVerdict(
            verdict="bluff_detected",
            score=25,
            bluff_detected=True,
            missing_insight=f"Surface-level or vague response without explaining the causal mechanism in {concept.title}.",
            feedback=(
                f"Bluff / hand-wave detected: '{answer[:60]}' doesn't explain *why* or *what specifically happens* at runtime. "
                "Pinpoint the exact state change or failure condition."
            ),
        )

    kws = _keywords_for_concept(concept, source_content)
    hits = [kw for kw in kws if kw in clean]
    causal_words = sum(
        1 for w in ("because", "since", "causes", "results", "otherwise", "fails", "breaks", "prevents", "when", "if")
        if w in clean
    )

    raw_score = 35 + min(len(hits) * 12, 45) + min(causal_words * 10, 20)
    if has_mutation and any(w in clean for w in ("fail", "wrong", "miss", "loop", "error", "crash", "break", "stuck", "float")):
        raw_score = min(100, raw_score + 10)
    if strictness == "coach":
        raw_score += 8
    elif strictness == "strict":
        raw_score -= 10 if causal_words < 2 else 4
    score = max(20, min(98, raw_score))

    mastery_cutoff = 70 if strictness == "coach" else (84 if strictness == "strict" else 78)
    partial_cutoff = 45 if strictness == "coach" else (58 if strictness == "strict" else 52)

    if score >= mastery_cutoff:
        return TurnVerdict(
            verdict="mastered",
            score=score,
            bluff_detected=False,
            missing_insight="None — solid causal explanation.",
            feedback=f"Strong defense! You clearly identified the mechanism ({', '.join(hits[:3]) or 'causal behavior'}) behind {concept.title}.",
        )
    elif score >= partial_cutoff:
        return TurnVerdict(
            verdict="partial",
            score=score,
            bluff_detected=False,
            missing_insight=f"Partially right, but missing deeper edge-case impact on {concept.title}.",
            feedback=f"You're on the right track, though your explanation only covers part of '{concept.title}'. Consider the edge case or exact failure mode.",
        )
    else:
        return TurnVerdict(
            verdict="misconception",
            score=score,
            bluff_detected=False,
            missing_insight=f"Answer missed core mechanics of {concept.title}: {concept.summary}",
            feedback=f"Not quite — your answer misses the key invariant here: {concept.summary}",
        )


def _craft_probe_local(
    concept: ConceptNode,
    mode: SessionMode,
    mutation: SandboxMutation | None,
    is_scaffold: bool = False,
) -> tuple[str, str]:
    if is_scaffold:
        if mode == "code":
            return (
                f"Let's narrow this down for **{concept.title}** ({concept.line_ref or 'this block'}). "
                f"Trace a tiny input of size 1 (e.g., a single-element list or `n=1`): what value does the variable hold right before the branch/return executes?",
                "Scaffold Follow-Up",
            )
        return (
            f"Let's zoom in on **{concept.title}**. Imagine two processes or transactions running concurrently—which single condition or lock rule actually prevents the failure?",
            "Scaffold Follow-Up",
        )

    if mode == "code" and mutation is not None:
        return (
            f"**Sandbox Mutation Challenge ({concept.title})**: Look at the diff panel—I modified **Line {mutation.line_number}** "
            f"from `{mutation.original_line}` to `{mutation.mutated_line}`. "
            f"Before running the sandbox, predict: **which exact test case or input breaks, and what happens at runtime?**",
            "Mutation Challenge",
        )

    if mode == "code":
        return (
            f"Let's examine **{concept.title}** ({concept.line_ref or 'code logic'}). "
            f"Explain *why* this design is necessary here—specifically, what breaks if we relax this condition or pass an adversarial boundary input?",
            "Edge-Case Probe",
        )

    return (
        f"Cross-examining **{concept.title}** ({concept.line_ref or 'your notes'}): "
        f"Don't recite the textbook definition—explain *why* this rule exists and give a concrete scenario where ignoring it causes a failure.",
        "Conceptual Probe",
    )


def _build_repair_plan_local(concepts: list[ConceptNode], mode: SessionMode) -> list[RepairItem]:
    items: list[RepairItem] = []
    sorted_concepts = sorted(concepts, key=lambda c: (c.mastery_score, c.attempts))
    for c in sorted_concepts:
        if c.status == "mastered" and len(items) >= 1:
            continue
        priority = "high" if c.mastery_score < 55 else ("medium" if c.mastery_score < 80 else "low")
        mins = 6 if priority == "high" else (4 if priority == "medium" else 2)
        items.append(
            RepairItem(
                concept_id=c.id,
                concept_title=c.title,
                priority=priority,  # type: ignore[arg-type]
                estimated_minutes=mins,
                issue_diagnosed=c.last_feedback or (
                    "Untested concept — needs active recall defense."
                    if c.attempts == 0
                    else f"Mastery at {c.mastery_score}% — needs sharper causal justification."
                ),
                action_drill=(
                    f"Modify `{c.line_ref or 'the core condition'}` intentionally, predict the failure output on a 1-element and empty input, then verify in the sandbox."
                    if mode == "code"
                    else f"Write a 3-sentence counter-example showing what fails if '{c.title}' is violated, without looking at your notes."
                ),
                reference_hint=c.summary,
            )
        )
    return items[:4]


# ---------------------------------------------------------------------------
# Public Agent Orchestrator Entrypoints
# ---------------------------------------------------------------------------


def start_crossexam_session(
    title: str,
    mode: SessionMode,
    content: str,
    language: str = "python",
    api_key: str | None = None,
    use_demo_mode: bool = False,
) -> SessionState:
    session_id = _uid("cx")
    now = utc_now()
    trace: list[TraceEvent] = []

    client = _resolve_gemini_client(api_key, use_demo_mode)
    engine_used = f"Gemini ({DEFAULT_GEMINI_MODEL})" if client else "Local AST & Sandbox Heuristic Engine"

    trace.append(
        _trace(
            "Ingest Source",
            "ingest_artifact",
            f"Loaded {len(content.splitlines())} lines in {mode.upper()} mode ({language}).",
        )
    )

    concepts: list[ConceptNode] = []
    edges: list[ConceptEdge] = []
    opening_question = ""
    opening_probe_type = "Edge-Case Probe"
    mutation_spec: dict[str, Any] | None = None

    if client is not None:
        prompt = f"""
You are CrossExam, a rigorous Socratic viva examiner for college students.
Analyze the student's {mode} submission below and return strict JSON with:
{{
  "concepts": [
    {{
      "id": "c1",
      "title": "Short concept title",
      "summary": "1-sentence core invariant or concept rule",
      "line_ref": "Line X or Section Y",
      "difficulty": "core" | "intermediate" | "advanced"
    }}
  ],
  "edges": [
    {{"source": "c1", "target": "c2", "relation": "builds_into"}}
  ],
  "first_concept_id": "c1",
  "opening_probe_type": "Mutation Challenge" | "Edge-Case Probe" | "Conceptual Probe",
  "opening_question": "One sharp Socratic question (max 3 sentences) testing WHY or WHAT BREAKS.",
  "mutation": {{
    "line_number": 5,
    "mutated_line": "exact single replacement line if mode=='code' and python, else null",
    "description": "What subtle bug was injected"
  }}
}}
Extract 4 distinct concepts ordered from core to advanced. Never give away the answer in opening_question.

SUBMISSION ({language}):
```
{content[:12000]}
```
"""
        data = _gemini_json(client, prompt)
        if data and isinstance(data.get("concepts"), list) and len(data["concepts"]) >= 2:
            for idx, raw_c in enumerate(data["concepts"][:5]):
                concepts.append(
                    ConceptNode(
                        id=str(raw_c.get("id") or f"c{idx + 1}"),
                        title=str(raw_c.get("title") or f"Concept {idx + 1}"),
                        summary=str(raw_c.get("summary") or ""),
                        line_ref=raw_c.get("line_ref"),
                        difficulty=raw_c.get("difficulty") if raw_c.get("difficulty") in ("core", "intermediate", "advanced") else "core",
                    )
                )
            for raw_e in data.get("edges", []):
                if raw_e.get("source") and raw_e.get("target"):
                    edges.append(
                        ConceptEdge(
                            source=str(raw_e["source"]),
                            target=str(raw_e["target"]),
                            relation=str(raw_e.get("relation") or "builds_into"),
                        )
                    )
            opening_question = str(data.get("opening_question") or "")
            opening_probe_type = str(data.get("opening_probe_type") or "Edge-Case Probe")
            mutation_spec = data.get("mutation") if isinstance(data.get("mutation"), dict) else None
        else:
            engine_used = "Local AST & Sandbox Heuristic Engine (Gemini fallback)"
            trace.append(
                _trace(
                    "LLM Fallback",
                    "gemini_planner",
                    "Gemini JSON unavailable or malformed; switched seamlessly to local AST planner.",
                    status="warn",
                )
            )

    if not concepts:
        if mode == "code":
            concepts, edges = _extract_code_concepts_local(content)
        else:
            concepts, edges = _extract_notes_concepts_local(content)

    trace.append(
        _trace(
            "Build Concept Graph",
            "extract_concept_graph",
            f"Mapped {len(concepts)} concepts and {len(edges)} dependency edges.",
        )
    )

    first_concept = concepts[0]
    active_mutation: SandboxMutation | None = None

    if mode == "code" and language.lower() == "python":
        # Prefer Gemini's mutation if valid, else deterministic AST/line mutator
        if mutation_spec and mutation_spec.get("line_number") and mutation_spec.get("mutated_line"):
            lines = content.splitlines()
            ln = int(mutation_spec["line_number"])
            if 1 <= ln <= len(lines):
                mut_lines = list(lines)
                orig_line = lines[ln - 1]
                indent = orig_line[: len(orig_line) - len(orig_line.lstrip())]
                raw_mut = str(mutation_spec["mutated_line"]).strip()
                mut_lines[ln - 1] = f"{indent}{raw_mut}"
                mutated_code = "\n".join(mut_lines)
                if mutated_code != content:
                    orig_run = execute_python_sandbox(content)
                    mut_run = execute_python_sandbox(mutated_code)
                    active_mutation = SandboxMutation(
                        id=_uid("mut"),
                        concept_id=first_concept.id,
                        description=str(mutation_spec.get("description") or "Injected targeted logic mutation"),
                        line_number=ln,
                        original_line=orig_line.strip(),
                        mutated_line=raw_mut,
                        mutated_code=mutated_code,
                        diff_lines=build_diff_lines(content, mutated_code),
                        revealed=False,
                        original_run=orig_run,
                        mutated_run=mut_run,
                    )

        if active_mutation is None:
            pref_line = None
            if first_concept.line_ref and first_concept.line_ref.lower().startswith("line "):
                try:
                    pref_line = int(first_concept.line_ref.split()[1])
                except ValueError:
                    pref_line = None
            active_mutation = synthesize_python_mutation(
                original_code=content,
                concept_id=first_concept.id,
                preferred_line=pref_line,
            )

        if active_mutation is not None:
            trace.append(
                _trace(
                    "Inject Sandbox Fault",
                    "sandbox_mutate_and_run",
                    f"Mutated line {active_mutation.line_number} ({active_mutation.description}); verified runtime delta in isolated Python sandbox.",
                )
            )
            if not opening_question or "line" not in opening_question.lower():
                opening_question, opening_probe_type = _craft_probe_local(
                    first_concept, mode, active_mutation
                )

    if not opening_question:
        opening_question, opening_probe_type = _craft_probe_local(
            first_concept, mode, active_mutation
        )

    trace.append(
        _trace(
            "Launch Interrogation",
            "select_next_probe",
            f"Targeting '{first_concept.title}' via {opening_probe_type}.",
        )
    )

    opening_msg = ChatMessage(
        id=_uid("msg"),
        role="examiner",
        content=opening_question,
        probe_type=opening_probe_type,
        concept_id=first_concept.id,
        created_at=now,
    )

    return SessionState(
        id=session_id,
        title=title,
        mode=mode,
        language=language,
        source_content=content,
        engine_used=engine_used,
        readiness_score=0,
        completed=False,
        active_concept_id=first_concept.id,
        concepts=concepts,
        edges=edges,
        active_mutation=active_mutation,
        messages=[opening_msg],
        trace=trace,
        repair_plan=[],
        created_at=now,
        updated_at=now,
    )


def process_student_answer(
    state: SessionState,
    answer: str,
    request_scaffold: bool = False,
    api_key: str | None = None,
    use_demo_mode: bool = False,
    strictness: str = "balanced",
) -> SessionState:
    now = utc_now()
    client = _resolve_gemini_client(api_key, use_demo_mode)

    active_concept = next(
        (c for c in state.concepts if c.id == state.active_concept_id),
        state.concepts[0],
    )

    # Reveal active mutation result once the student commits an answer
    if state.active_mutation and state.active_mutation.concept_id == active_concept.id and not request_scaffold:
        state.active_mutation.revealed = True

    verdict: TurnVerdict | None = None
    next_concept: ConceptNode | None = None
    next_question = ""
    next_probe_type = "Edge-Case Probe"
    should_finish = False
    gemini_mutation_spec: dict[str, Any] | None = None

    if client is not None:
        recent_history = "\n".join(
            f"{m.role.upper()}: {m.content}" for m in state.messages[-6:]
        )
        concept_summary = "\n".join(
            f"- {c.id}: {c.title} (status={c.status}, score={c.mastery_score}, attempts={c.attempts})"
            for c in state.concepts
        )
        mutation_context = ""
        if state.active_mutation and state.active_mutation.concept_id == active_concept.id:
            mutation_context = (
                f"\nACTIVE SANDBOX MUTATION (Line {state.active_mutation.line_number}):\n"
                f"Original: {state.active_mutation.original_line}\n"
                f"Mutated: {state.active_mutation.mutated_line}\n"
                f"Original stdout: {(state.active_mutation.original_run.stdout if state.active_mutation.original_run else '')[:300]}\n"
                f"Mutated stdout/err: {(state.active_mutation.mutated_run.stdout if state.active_mutation.mutated_run else '')[:200]} "
                f"{(state.active_mutation.mutated_run.stderr if state.active_mutation.mutated_run else '')[:200]}\n"
            )

        strictness_note = {
            "coach": "Adopt a supportive coach tone: reward partial intuition generously while still catching empty bluffs.",
            "balanced": "Be fair and rigorous: verify causal reasoning and catch vague bluffs.",
            "strict": "Act as a strict university viva professor: demand exact runtime mechanics, edge cases, and complexity proof.",
        }.get(strictness, "Be fair and rigorous.")

        prompt = f"""
You are CrossExam, an adversarial Socratic viva examiner.
Strictness mode ({strictness}): {strictness_note}
Evaluate the student's answer on concept '{active_concept.id}: {active_concept.title}'.
Rule: Detect bluffs/hand-waving ("just works", vague buzzwords without causal mechanism). Never give full code solutions away.

CONCEPTS:
{concept_summary}
{mutation_context}
RECENT TRANSCRIPT:
{recent_history}

STUDENT ANSWER (request_scaffold={request_scaffold}):
\"\"\"{answer}\"\"\"

Return strict JSON:
{{
  "verdict": "mastered" | "partial" | "bluff_detected" | "misconception",
  "score": 0-100,
  "bluff_detected": true | false,
  "missing_insight": "Concise 1-sentence gap",
  "feedback": "1-2 sentences of sharp, constructive examiner feedback",
  "next_concept_id": "id of next concept to probe (pick same if score < 60 and attempts < 2, else pick next untested/weakest)",
  "next_probe_type": "Scaffold Follow-Up" | "Mutation Challenge" | "Edge-Case Probe" | "Conceptual Probe",
  "next_question": "Next single Socratic question (max 3 sentences), or empty if session_complete=true",
  "session_complete": true | false
}}
"""
        data = _gemini_json(client, prompt)
        if data and "verdict" in data and "score" in data:
            v_type = data.get("verdict")
            if v_type not in ("mastered", "partial", "bluff_detected", "misconception"):
                v_type = "partial"
            verdict = TurnVerdict(
                verdict=v_type,
                score=max(0, min(100, int(data["score"]))),
                bluff_detected=bool(data.get("bluff_detected", v_type == "bluff_detected")),
                missing_insight=str(data.get("missing_insight") or ""),
                feedback=str(data.get("feedback") or ""),
            )
            should_finish = bool(data.get("session_complete", False))
            target_id = str(data.get("next_concept_id") or active_concept.id)
            next_concept = next((c for c in state.concepts if c.id == target_id), None)
            next_question = str(data.get("next_question") or "")
            next_probe_type = str(data.get("next_probe_type") or "Edge-Case Probe")

    if verdict is None:
        has_mut = bool(state.active_mutation and state.active_mutation.concept_id == active_concept.id)
        verdict = _evaluate_answer_local(
            concept=active_concept,
            answer=answer,
            request_scaffold=request_scaffold,
            source_content=state.source_content,
            has_mutation=has_mut,
            strictness=strictness,
        )

    # Record student message + verdict
    state.messages.append(
        ChatMessage(
            id=_uid("msg"),
            role="student",
            content="[Requested guided scaffold]" if request_scaffold else answer,
            concept_id=active_concept.id,
            verdict=verdict,
            created_at=now,
        )
    )

    state.trace.append(
        _trace(
            "Evaluate Reasoning",
            "evaluate_reasoning",
            f"{active_concept.title}: verdict={verdict.verdict} ({verdict.score}/100)"
            + (" [BLUFF FLAGGED]" if verdict.bluff_detected else ""),
            status="warn" if verdict.bluff_detected or verdict.score < 55 else "ok",
        )
    )

    # Update Mastery Graph node
    active_concept.attempts += 1
    if active_concept.attempts == 1:
        active_concept.mastery_score = verdict.score
    else:
        active_concept.mastery_score = round(0.4 * active_concept.mastery_score + 0.6 * verdict.score)

    if active_concept.mastery_score >= 78:
        active_concept.status = "mastered"
    elif active_concept.mastery_score >= 52:
        active_concept.status = "developing"
    else:
        active_concept.status = "weak"
    active_concept.last_feedback = verdict.missing_insight

    state.readiness_score = _compute_readiness(state.concepts)
    state.trace.append(
        _trace(
            "Update Mastery Graph",
            "update_mastery_db",
            f"Updated '{active_concept.title}' -> {active_concept.status.upper()} ({active_concept.mastery_score}%). Readiness: {state.readiness_score}%.",
        )
    )

    # Decide next concept if not set by Gemini
    if next_concept is None:
        if (verdict.score < 60 or request_scaffold) and active_concept.attempts < 2:
            next_concept = active_concept
            is_scaffold = True
        else:
            untested = [c for c in state.concepts if c.attempts == 0]
            if untested:
                next_concept = untested[0]
                is_scaffold = False
            else:
                weakest = [c for c in state.concepts if c.status != "mastered" and c.attempts < 2]
                if weakest:
                    next_concept = sorted(weakest, key=lambda c: c.mastery_score)[0]
                    is_scaffold = True
                else:
                    should_finish = True
                    next_concept = active_concept
                    is_scaffold = False
    else:
        is_scaffold = next_concept.id == active_concept.id and (verdict.score < 60 or request_scaffold)

    all_touched = all(c.attempts >= 1 for c in state.concepts)
    if all_touched and sum(1 for c in state.concepts if c.status == "mastered") >= len(state.concepts) - 1 and len(state.messages) >= 8:
        should_finish = True

    if should_finish:
        return finalize_session(state, api_key=api_key, use_demo_mode=use_demo_mode)

    assert next_concept is not None
    state.active_concept_id = next_concept.id

    # Synthesize a fresh sandbox mutation when moving to a new code concept
    if (
        state.mode == "code"
        and state.language.lower() == "python"
        and next_concept.id != active_concept.id
    ):
        pref_line = None
        if next_concept.line_ref and next_concept.line_ref.lower().startswith("line "):
            try:
                pref_line = int(next_concept.line_ref.split()[1])
            except ValueError:
                pref_line = None
        new_mut = synthesize_python_mutation(
            original_code=state.source_content,
            concept_id=next_concept.id,
            preferred_line=pref_line,
        )
        if new_mut is not None and (
            state.active_mutation is None or new_mut.line_number != state.active_mutation.line_number
        ):
            state.active_mutation = new_mut
            state.trace.append(
                _trace(
                    "Inject Sandbox Fault",
                    "sandbox_mutate_and_run",
                    f"Prepared mutation on line {new_mut.line_number} for '{next_concept.title}'.",
                )
            )

    if not next_question:
        mut_for_probe = (
            state.active_mutation
            if state.active_mutation and state.active_mutation.concept_id == next_concept.id and not state.active_mutation.revealed
            else None
        )
        next_question, next_probe_type = _craft_probe_local(
            next_concept, state.mode, mut_for_probe, is_scaffold=is_scaffold
        )

    examiner_reply = f"{verdict.feedback}\n\n{next_question}"
    state.messages.append(
        ChatMessage(
            id=_uid("msg"),
            role="examiner",
            content=examiner_reply,
            probe_type=next_probe_type,
            concept_id=next_concept.id,
            created_at=utc_now(),
        )
    )
    state.trace.append(
        _trace(
            "Adapt Next Probe",
            "select_next_probe",
            f"Selected '{next_concept.title}' ({next_probe_type}).",
        )
    )
    state.updated_at = utc_now()
    return state


def finalize_session(
    state: SessionState,
    api_key: str | None = None,
    use_demo_mode: bool = False,
) -> SessionState:
    now = utc_now()
    client = _resolve_gemini_client(api_key, use_demo_mode)
    plan: list[RepairItem] = []

    if client is not None:
        concept_summary = "\n".join(
            f"- {c.id}: {c.title} | status={c.status} | score={c.mastery_score}% | gap={c.last_feedback or 'untested'}"
            for c in state.concepts
        )
        prompt = f"""
You are CrossExam generating a targeted 15-minute repair plan after a viva session.
CONCEPTS:
{concept_summary}

Return strict JSON:
{{
  "repair_plan": [
    {{
      "concept_id": "c1",
      "concept_title": "...",
      "priority": "high" | "medium" | "low",
      "estimated_minutes": 5,
      "issue_diagnosed": "Specific reasoning gap observed",
      "action_drill": "Concrete 5-min practice drill tied to the submission",
      "reference_hint": "Core invariant to remember"
    }}
  ]
}}
Include up to 4 items prioritized by weakest mastery score first.
"""
        data = _gemini_json(client, prompt)
        if data and isinstance(data.get("repair_plan"), list):
            for raw_item in data["repair_plan"][:4]:
                prio = raw_item.get("priority")
                if prio not in ("high", "medium", "low"):
                    prio = "medium"
                plan.append(
                    RepairItem(
                        concept_id=str(raw_item.get("concept_id") or "c1"),
                        concept_title=str(raw_item.get("concept_title") or "Concept Review"),
                        priority=prio,
                        estimated_minutes=max(2, min(15, int(raw_item.get("estimated_minutes") or 5))),
                        issue_diagnosed=str(raw_item.get("issue_diagnosed") or ""),
                        action_drill=str(raw_item.get("action_drill") or ""),
                        reference_hint=str(raw_item.get("reference_hint") or ""),
                    )
                )

    if not plan:
        plan = _build_repair_plan_local(state.concepts, state.mode)

    state.repair_plan = plan
    state.completed = True
    state.readiness_score = _compute_readiness(state.concepts)
    if state.active_mutation:
        state.active_mutation.revealed = True

    mastered_cnt = sum(1 for c in state.concepts if c.status == "mastered")
    summary_msg = (
        f"**Cross-Examination Complete — Readiness Score: {state.readiness_score}%** "
        f"({mastered_cnt}/{len(state.concepts)} concepts mastered).\n\n"
        "Your **Targeted Repair Plan** is ready in the right panel with specific drills for your weak spots."
    )
    state.messages.append(
        ChatMessage(
            id=_uid("msg"),
            role="examiner",
            content=summary_msg,
            probe_type="Repair Summary",
            created_at=now,
        )
    )
    state.trace.append(
        _trace(
            "Synthesize Repair Plan",
            "generate_repair_plan",
            f"Generated {len(plan)} prioritized repair drills; overall readiness {state.readiness_score}%.",
        )
    )
    state.updated_at = now
    return state
