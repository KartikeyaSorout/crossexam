from __future__ import annotations

import io
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pypdf import PdfReader

from .agent import DEFAULT_GEMINI_MODEL, finalize_session, process_student_answer, start_crossexam_session
from .db import init_db, list_sessions, load_session, save_session
from .models import (
    CreateSessionRequest,
    PresetItem,
    SandboxRunRequest,
    SessionState,
    SessionSummary,
    SubmitAnswerRequest,
    SyntaxCheckRequest,
)
from .presets import PRESETS
from .sandbox import execute_python_sandbox, validate_python_safety


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="CrossExam API",
    description="Adversarial Socratic viva & sandbox fault-injection agent for college students.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict:
    has_env_key = bool(os.environ.get("GEMINI_API_KEY", "").strip())
    return {
        "status": "ok",
        "gemini_env_configured": has_env_key,
        "gemini_model": DEFAULT_GEMINI_MODEL,
    }


@app.get("/api/presets", response_model=list[PresetItem])
def get_presets() -> list[PresetItem]:
    return PRESETS


@app.get("/api/sessions", response_model=list[SessionSummary])
def get_sessions() -> list[SessionSummary]:
    return list_sessions()


@app.get("/api/sessions/{session_id}", response_model=SessionState)
def get_session(session_id: str) -> SessionState:
    state = load_session(session_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Session not found")
    return state


@app.post("/api/sessions", response_model=SessionState)
def create_session(
    req: CreateSessionRequest,
    x_gemini_api_key: str | None = Header(default=None),
) -> SessionState:
    state = start_crossexam_session(
        title=req.title,
        mode=req.mode,
        content=req.content,
        language=req.language,
        api_key=x_gemini_api_key,
        use_demo_mode=req.use_demo_mode,
    )
    save_session(state)
    return state


@app.post("/api/sessions/upload", response_model=SessionState)
async def create_session_from_upload(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    use_demo_mode: bool = Form(default=False),
    x_gemini_api_key: str | None = Header(default=None),
) -> SessionState:
    raw = await file.read()
    filename = (file.filename or "submission.txt").lower()

    if filename.endswith(".pdf"):
        try:
            reader = PdfReader(io.BytesIO(raw))
            extracted = "\n\n".join((page.extract_text() or "") for page in reader.pages).strip()
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Failed to parse PDF: {exc}") from exc
        if len(extracted) < 20:
            raise HTTPException(status_code=400, detail="PDF contains insufficient extractable text.")
        mode = "notes"
        language = "text"
        content = extracted
    else:
        try:
            content = raw.decode("utf-8", errors="replace").strip()
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Unable to read file text: {exc}") from exc
        if len(content) < 10:
            raise HTTPException(status_code=400, detail="Uploaded file is too short.")
        if filename.endswith(".py"):
            mode = "code"
            language = "python"
        elif filename.endswith((".js", ".ts", ".cpp", ".c", ".java")):
            mode = "code"
            language = filename.rsplit(".", 1)[-1]
        else:
            mode = "notes"
            language = "text"

    session_title = title.strip() or (file.filename or "Uploaded Study Material")
    state = start_crossexam_session(
        title=session_title,
        mode=mode,  # type: ignore[arg-type]
        content=content,
        language=language,
        api_key=x_gemini_api_key,
        use_demo_mode=use_demo_mode,
    )
    save_session(state)
    return state


@app.post("/api/sessions/{session_id}/answer", response_model=SessionState)
def submit_answer(
    session_id: str,
    req: SubmitAnswerRequest,
    x_gemini_api_key: str | None = Header(default=None),
) -> SessionState:
    state = load_session(session_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Session not found")
    updated = process_student_answer(
        state=state,
        answer=req.answer,
        request_scaffold=req.request_scaffold,
        api_key=x_gemini_api_key,
        use_demo_mode=req.use_demo_mode,
        strictness=req.strictness,
    )
    save_session(updated)
    return updated


@app.post("/api/syntax-check")
def check_syntax(req: SyntaxCheckRequest) -> dict:
    if req.language.lower() != "python":
        return {"valid": True, "error": None}
    import ast

    try:
        ast.parse(req.code)
    except SyntaxError as exc:
        return {"valid": False, "error": f"Line {exc.lineno}: {exc.msg}"}
    safety = validate_python_safety(req.code)
    if safety:
        return {"valid": False, "error": safety}
    return {"valid": True, "error": None}


@app.post("/api/sessions/{session_id}/finish", response_model=SessionState)
def finish_session(
    session_id: str,
    use_demo_mode: bool = False,
    x_gemini_api_key: str | None = Header(default=None),
) -> SessionState:
    state = load_session(session_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Session not found")
    updated = finalize_session(state, api_key=x_gemini_api_key, use_demo_mode=use_demo_mode)
    save_session(updated)
    return updated


@app.post("/api/sandbox/run")
def run_sandbox_comparison(req: SandboxRunRequest) -> dict:
    orig = execute_python_sandbox(req.original_code, test_harness=req.test_harness)
    mut = execute_python_sandbox(req.mutated_code, test_harness=req.test_harness)
    return {
        "original": orig.model_dump(),
        "mutated": mut.model_dump(),
    }
