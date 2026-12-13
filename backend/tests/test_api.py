from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.presets import PRESETS
from app.sandbox import execute_python_sandbox, validate_python_safety


@pytest.fixture()
def client(tmp_path, monkeypatch):
    from app import db

    test_db = tmp_path / "test_crossexam.db"
    monkeypatch.setattr(db, "DB_PATH", test_db)
    db.init_db(test_db)

    # Also patch module references in app.main
    from app import main as main_mod

    original_save = db.save_session
    original_load = db.load_session
    original_list = db.list_sessions

    monkeypatch.setattr(main_mod, "save_session", lambda s: original_save(s, db_path=test_db))
    monkeypatch.setattr(main_mod, "load_session", lambda sid: original_load(sid, db_path=test_db))
    monkeypatch.setattr(main_mod, "list_sessions", lambda limit=20: original_list(limit=limit, db_path=test_db))
    monkeypatch.setattr(main_mod, "init_db", lambda: db.init_db(test_db))

    with TestClient(app) as c:
        yield c


def test_health_and_presets(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    pr = client.get("/api/presets")
    assert pr.status_code == 200
    assert len(pr.json()) >= 3


def test_sandbox_blocks_unsafe_code():
    err = validate_python_safety("import os\nos.system('echo hi')")
    assert err is not None
    assert "Blocked import" in err

    res = execute_python_sandbox("import subprocess\nsubprocess.run(['dir'])")
    assert not res.ok
    assert res.error_type == "SandboxPolicyError"


def test_sandbox_runs_safe_code():
    res = execute_python_sandbox("print(2 + 3)")
    assert res.ok
    assert res.stdout.strip() == "5"


def test_full_code_session_lifecycle_bluff_and_mastery(client: TestClient):
    preset = PRESETS[0]
    create_resp = client.post(
        "/api/sessions",
        json={
            "title": preset.title,
            "mode": preset.mode,
            "content": preset.content,
            "language": preset.language,
            "use_demo_mode": True,
        },
    )
    assert create_resp.status_code == 200
    state = create_resp.json()
    sid = state["id"]
    assert len(state["concepts"]) == 4
    assert state["active_mutation"] is not None
    assert state["active_mutation"]["revealed"] is False
    assert len(state["messages"]) == 1

    # Turn 1: Submit a bluff answer
    bluff_resp = client.post(
        f"/api/sessions/{sid}/answer",
        json={"answer": "it just works", "use_demo_mode": True},
    )
    assert bluff_resp.status_code == 200
    s1 = bluff_resp.json()
    assert s1["active_mutation"]["revealed"] is True
    student_msgs = [m for m in s1["messages"] if m["role"] == "student"]
    assert student_msgs[-1]["verdict"]["bluff_detected"] is True
    assert s1["concepts"][0]["status"] == "weak"

    # Turn 2: Submit a strong causal answer on the scaffold
    good_resp = client.post(
        f"/api/sessions/{sid}/answer",
        json={
            "answer": "Because changing <= to < skips the case where left == right on a single element list, causing binary_search([7], 7) to miss the element and return -1.",
            "use_demo_mode": True,
        },
    )
    assert good_resp.status_code == 200
    s2 = good_resp.json()
    student_msgs2 = [m for m in s2["messages"] if m["role"] == "student"]
    assert student_msgs2[-1]["verdict"]["score"] >= 70

    # Finish session and verify repair plan
    fin_resp = client.post(f"/api/sessions/{sid}/finish?use_demo_mode=true")
    assert fin_resp.status_code == 200
    s_fin = fin_resp.json()
    assert s_fin["completed"] is True
    assert len(s_fin["repair_plan"]) >= 1


def test_syntax_check_and_strictness(client: TestClient):
    ok_res = client.post("/api/syntax-check", json={"code": "def f(x):\n    return x + 1", "language": "python"})
    assert ok_res.status_code == 200
    assert ok_res.json()["valid"] is True

    bad_res = client.post("/api/syntax-check", json={"code": "def f(:\n    pass", "language": "python"})
    assert bad_res.status_code == 200
    assert bad_res.json()["valid"] is False
    assert "Line 1" in bad_res.json()["error"]
