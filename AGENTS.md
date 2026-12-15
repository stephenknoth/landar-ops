# AGENTS.md

This repository is a full-stack application featuring a high-performance Python backend and a responsive React TypeScript frontend. AI coding agents must strictly adhere to the stack constraints, build tools, and architectural boundaries outlined below.

## 🛠️ Stack Overview
- **Backend:** Python 3.12+, FastAPI, Uvicorn, `uv` package manager, SQLite Database (if applicable).
- **Frontend:** React 18+, TypeScript (TSX), Vite, Mantine UI.

---

## 🏃‍♂️ Executable Commands

### Package Management & Environment Setup
Always use `uv` for Python dependency management and script execution. Do NOT use standard `pip` or `venv` directly. Use `npm` for frontend management.

| Task | Backend (Python / `uv`) | Frontend (Node / `npm`) |
| :--- | :--- | :--- |
| **Install Deps** | `uv pip install -r requirements.txt` | `npm install` |
| **Add Package** | `uv add <package>` | `npm install <package>` |
| **Dev Server** | `uv run uvicorn app.main:app --reload --port 8000` | `npm run dev` |
| **Lint / Format**| `uv run ruff check . --fix` | `npm run lint -- --fix` |
| **Type Check**   | `uv run mypy .` | `npm run type-check` (or `npx tsc --noEmit`) |
| **Run Tests**    | `uv run pytest` | `npm test` |

---

## 🗺️ Project Structure

Agents must respect this monorepo layout and place new files strictly inside their corresponding domain boundaries.

```text
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI application entrypoint & middleware
│   │   ├── api/             # Route endpoints (versioned by domain)
│   │   ├── core/            # Config, security, database sessions
│   │   ├── models/          # Pydantic request/response schemas
│   │   └── services/        # Core business logic
│   ├── tests/               # Pytest suite (mirrors app/ structure)
│   ├── pyproject.toml       # Linter and tool configurations
│   └── requirements.txt     # Managed via uv
├── frontend/
│   ├── src/
│   │   ├── components/      # Reusable presentation MUI components
│   │   ├── hooks/           # Custom React hooks (state/API logic)
│   │   ├── pages/           # View layouts and route targets
│   │   ├── theme/           # Material Design UI theme override configurations
│   │   ├── App.tsx          # Application routing and provider injection
│   │   └── main.tsx         # Vite DOM mount point
│   ├── vite.config.ts       # Vite build configurations
│   └── package.json
└── AGENTS.md                # This instructions file
```

---

## 🎯 Development Conventions & Guardrails

### 1. Python Backend Rules
- **Package Management:** Keep `requirements.txt` updated whenever introducing a dependency via `uv`.
- **Typing:** Strict typing is mandatory. Every function argument and return value must have explicit type hints. `mypy` execution must yield 0 errors.
- **Data Validation:** Validate all incoming network payloads and outgoing transfers using **Pydantic v2 models** at the route layer. Never receive or return raw untyped `dict` objects.
- **Error Handling:** Always intercept internal processing anomalies and return semantic `HTTPException` responses with structural details. Never leak raw Python stack traces to the frontend client.
- Functions/methods/classes should have concise docstrings indicating their functionality.
- Search Before Writing: Before creating a new function, search this code base, the python standard library, and that of explicit dependencies for implementations which can be reused or extended.
- Rule of Three (No Premature Abstraction): Keep logic inline unless the exact same pattern is repeated three or more times, or a function's McCabe cyclomatic complexity exceeds 10. Do not extract single-use helper functions. The same rule applies to constants. This rule applies only to agent generated code, not review of human authored code.

### 2. Frontend (React / TSX / MUI) Rules
- **Component Design:** Prioritize functional components built cleanly around custom hooks. Isolate state transitions and fetch logic from presentation components.
- **Styling UI:** Explicitly build layouts utilizing **Mantine UI**. Avoid injecting raw CSS sheets or inline string style tags.
- **TypeScript:** Set `any` to forbidden. Define rigorous `interface` or `type` abstractions for all API models, component props, and event states.

### 3. Full-Stack Integration Boundaries
- **API Client:** Use structured, asynchronous fetch layers or Axios wrappers in React hooks. Ensure the TypeScript types matching network responses perfectly mirror the Python Pydantic definitions.
- **State Invalidation:** Following any successful mutation (POST, PUT, DELETE), proactively invalidate affected state caches or trigger explicit view refetches to prevent displaying stale UI data.

### 4. General
- Do NOT write excessive tests or tests that only validate static functionality.
- Keep UI testing to the absolute bare minimum (important!)

---

## 🧪 Verification Workflow

Before reporting a task as complete, agents MUST run the following pipeline locally to verify changes:

1. **Format & Lint:** Run `uv run ruff check . --fix` and `npm run lint -- --fix` to verify style conformances.
2. **Type Invariance:** Run `uv run mypy .` and `npm run type-check` to guarantee complete type-safety across boundaries.
3. **Regression Tests:** Execute `uv run pytest` and ensure all backend and frontend unit tests pass successfully.
