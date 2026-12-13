# CrossExam — Adversarial Viva & Sandbox Stress-Testing Agent

> **Stress-test your understanding before the viva or exam does.**

**Live Demo:** https://crossexam-ai.vercel.app

Built for the **LearningPanda National AI Agents Hackathon 2026**, **CrossExam** is an autonomous Socratic viva and concept stress-testing agent for college students. Instead of summarizing notes or handing out answers, CrossExam maps your code or lecture notes into a **Concept Mastery Graph**, injects realistic bugs into your own code inside an **isolated Python sandbox**, detects surface-level bluffs, and builds a targeted 15-minute repair plan around your weak spots.

---

## Why CrossExam Is a True AI Agent (Not a Wrapper)

1. **Plan & Graph Construction (`extract_concept_graph`)**: Extracts core concepts, line references, and prerequisite edges from Python code or uploaded `.py` / `.pdf` / `.md` / `.txt` notes.
2. **Sandbox Fault Injection (`sandbox_mutate_and_run`)**: Mutates live conditions in your submitted code (e.g., `<=` to `<`, altering base cases or pointer updates), executes **Original vs. Mutated** code in an AST-guarded subprocess sandbox, and challenges you to predict what breaks *before* seeing the output.
3. **Bluff Detection & Adaptive Memory (`evaluate_reasoning` + `update_mastery_db`)**: Scores causal depth (0–100), flags hand-wavy bluffs (`"it just works"`), updates per-concept mastery status (`untested` $\rightarrow$ `weak` / `developing` / `mastered`) in SQLite, and scaffolds down or escalates difficulty dynamically.
4. **Targeted Repair Synthesis (`generate_repair_plan`)**: Produces a prioritized 15-minute repair checklist with concrete drills tied to your weakest concepts.

```mermaid
flowchart LR
    A[Code / Notes / PDF] --> B[Concept Graph Planner]
    B --> C{Code Mode?}
    C -- Yes --> D[AST Mutator & Isolated Sandbox]
    C -- No --> E[Socratic Probe Selector]
    D --> E
    E --> F[Student Defense]
    F --> G[Reasoning Evaluator & Bluff Detector]
    G --> H[(SQLite Mastery Graph)]
    H -->|Weak / Untested| E
    H -->|Complete| I[Targeted Repair Plan]
```

---

## Tech Stack

- **Backend**: Python 3.13, FastAPI, Pydantic, SQLite, PyPDF, AST-guarded subprocess Python sandbox
- **LLM Engine**: Google Gemini (`google-genai` / `gemini-2.5-flash`) with seamless **Local AST & Heuristic Demo Mode** fallback (zero API key required to run and test!)
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons

---

## Quickstart

### 1. Start the Backend
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
*(Optional)* Copy `backend/.env.example` to `backend/.env` and add your `GEMINI_API_KEY`, or paste it directly in the UI Settings modal. Leave it blank to use the built-in **Local AST & Sandbox Demo Engine**.

### 2. Start the Frontend
```powershell
cd frontend
npm run dev
```
Open `http://localhost:5173`.

### 3. Run Backend Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

---

## Deploy to Vercel (Single-Repo Full Stack)

CrossExam is pre-configured for Vercel via [`vercel.json`](vercel.json), [`api/index.py`](api/index.py), and root [`requirements.txt`](requirements.txt):

1. Push this repo to a **public GitHub repository** (required for LearningPanda submission).
2. Import the repository in [Vercel](https://vercel.com/new) (or run `npx vercel --prod` from the project root).
3. *(Optional)* Add `GEMINI_API_KEY` under **Project Settings → Environment Variables** (works out of the box even without a key via Local AST & Sandbox Mode).
4. Vercel automatically builds `frontend/dist` and serves the FastAPI agent at `/api/*` using `/tmp/crossexam.db` for serverless persistence.

