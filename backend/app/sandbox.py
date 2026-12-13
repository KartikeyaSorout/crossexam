from __future__ import annotations

import ast
import difflib
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from .models import SandboxMutation, SandboxRunResult

BLOCKED_MODULES = {
    "os",
    "subprocess",
    "shutil",
    "socket",
    "http",
    "urllib",
    "requests",
    "pathlib",
    "ctypes",
    "multiprocessing",
    "threading",
    "importlib",
}

BLOCKED_CALLS = {"open", "exec", "eval", "compile", "__import__", "input", "breakpoint"}


def validate_python_safety(code: str) -> str | None:
    """Rejects unsafe imports or calls before executing student code in sandbox."""
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        return f"SyntaxError on line {exc.lineno}: {exc.msg}"

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root in BLOCKED_MODULES:
                    return f"Blocked import '{root}' in sandbox."
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                root = node.module.split(".")[0]
                if root in BLOCKED_MODULES:
                    return f"Blocked import from '{root}' in sandbox."
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in BLOCKED_CALLS:
                return f"Blocked builtin call '{node.func.id}()' in sandbox."
    return None


def execute_python_sandbox(
    code: str, test_harness: str = "", timeout_sec: float = 2.5
) -> SandboxRunResult:
    """Runs Python code in an isolated subprocess with a strict timeout."""
    full_code = code if not test_harness.strip() else f"{code.rstrip()}\n\n{test_harness.lstrip()}"
    safety_err = validate_python_safety(full_code)
    if safety_err:
        return SandboxRunResult(
            ok=False,
            stderr=safety_err,
            error_type="SandboxPolicyError",
            duration_ms=0,
        )

    start = time.perf_counter()
    with tempfile.TemporaryDirectory() as tmpdir:
        script_path = Path(tmpdir) / "sandbox_run.py"
        script_path.write_text(full_code, encoding="utf-8")
        try:
            proc = subprocess.run(
                [sys.executable, "-I", str(script_path)],
                cwd=tmpdir,
                capture_output=True,
                text=True,
                timeout=timeout_sec,
            )
            elapsed_ms = int((time.perf_counter() - start) * 1000)
            stdout = proc.stdout[:4000]
            stderr = proc.stderr[:4000]
            error_type = None
            if proc.returncode != 0 and stderr:
                last_line = stderr.strip().splitlines()[-1]
                error_type = last_line.split(":")[0] if ":" in last_line else "RuntimeError"
            return SandboxRunResult(
                ok=proc.returncode == 0,
                stdout=stdout,
                stderr=stderr,
                error_type=error_type,
                timed_out=False,
                duration_ms=elapsed_ms,
            )
        except subprocess.TimeoutExpired:
            elapsed_ms = int((time.perf_counter() - start) * 1000)
            return SandboxRunResult(
                ok=False,
                stdout="",
                stderr=f"Execution timed out after {timeout_sec}s (likely infinite loop or unbounded recursion).",
                error_type="TimeoutError",
                timed_out=True,
                duration_ms=elapsed_ms,
            )


def build_diff_lines(original_code: str, mutated_code: str) -> list[dict]:
    """Produces structured line-by-line diff records for UI rendering."""
    orig_lines = original_code.splitlines()
    mut_lines = mutated_code.splitlines()
    matcher = difflib.SequenceMatcher(None, orig_lines, mut_lines)
    diff_records: list[dict] = []

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for idx in range(i2 - i1):
                diff_records.append(
                    {
                        "type": "context",
                        "orig_line": i1 + idx + 1,
                        "mut_line": j1 + idx + 1,
                        "text": orig_lines[i1 + idx],
                    }
                )
        elif tag in ("replace", "delete"):
            for idx in range(i1, i2):
                diff_records.append(
                    {
                        "type": "removed",
                        "orig_line": idx + 1,
                        "mut_line": None,
                        "text": orig_lines[idx],
                    }
                )
            if tag == "replace":
                for idx in range(j1, j2):
                    diff_records.append(
                        {
                            "type": "added",
                            "orig_line": None,
                            "mut_line": idx + 1,
                            "text": mut_lines[idx],
                        }
                    )
        elif tag == "insert":
            for idx in range(j1, j2):
                diff_records.append(
                    {
                        "type": "added",
                        "orig_line": None,
                        "mut_line": idx + 1,
                        "text": mut_lines[idx],
                    }
                )
    return diff_records


def synthesize_python_mutation(
    original_code: str,
    concept_id: str,
    preferred_line: int | None = None,
    test_harness: str = "",
) -> SandboxMutation | None:
    """Creates a realistic semantic mutation on Python code (for off-by-one, base case, or operator bugs)."""
    lines = original_code.splitlines()
    candidates: list[tuple[int, str, str, str]] = []

    mutation_rules = [
        (" <= ", " < ", "Strict inequality `<` instead of `<=` (boundary / off-by-one condition)"),
        (" < ", " <= ", "Inclusive inequality `<=` instead of `<` (index/bound overrun risk)"),
        (" == ", " != ", "Inverted equality check (`!=` instead of `==`)"),
        (" + 1", " ", "Removed `+ 1` offset update (loop convergence / infinite loop risk)"),
        (" - 1", " ", "Removed `- 1` offset update (step/boundary drift)"),
        (" // 2", " / 2", "Float division `/` instead of integer floor division `//`"),
        ("not ", "", "Removed logical negation `not`"),
        ("return 0", "return 1", "Altered base-case return value from `0` to `1`"),
        ("return 1", "return 0", "Altered base-case return value from `1` to `0`"),
        ("return -1", "return 0", "Changed sentinel failure return `-1` to `0`"),
    ]

    for idx, line in enumerate(lines, start=1):
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or stripped.startswith("print("):
            continue
        for old_tok, new_tok, desc in mutation_rules:
            if old_tok in line:
                mutated = line.replace(old_tok, new_tok, 1)
                if mutated != line:
                    candidates.append((idx, line, mutated, desc))
                    break

    if not candidates:
        return None

    chosen = candidates[0]
    if preferred_line is not None:
        chosen = min(candidates, key=lambda c: abs(c[0] - preferred_line))

    line_no, orig_line, mut_line, desc = chosen
    mutated_lines = list(lines)
    mutated_lines[line_no - 1] = mut_line
    mutated_code = "\n".join(mutated_lines)

    orig_run = execute_python_sandbox(original_code, test_harness=test_harness)
    mut_run = execute_python_sandbox(mutated_code, test_harness=test_harness)

    return SandboxMutation(
        id=f"mut-{concept_id}-{line_no}",
        concept_id=concept_id,
        description=desc,
        line_number=line_no,
        original_line=orig_line.strip(),
        mutated_line=mut_line.strip(),
        mutated_code=mutated_code,
        test_harness=test_harness,
        diff_lines=build_diff_lines(original_code, mutated_code),
        revealed=False,
        original_run=orig_run,
        mutated_run=mut_run,
    )
