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
| **Lint / Format**| `make check-frontend` and `make check-backend` |
| **Type Check**   | `uv run mypy .` | `npm run type-check` (or `npx tsc --noEmit`) |
| **Run Tests**    | `make check`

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
- **File Editing:** Always invoke the built-in `apply_patch` tool directly for creating, updating, or deleting files. NEVER use `python3 -c`, `python3 - <<'PY'`, `sed`, `perl`, or shell heredocs to rewrite files, and never shell out to `apply_patch` inside a bash command. Keep patch hunks minimal and targeted.
- Do NOT write excessive tests or tests that only validate static functionality.
- Keep UI testing to the absolute bare minimum (important!)

---

## 🧪 Verification Workflow

Before reporting a task as complete, agents MUST run the following pipeline locally to verify changes:

** When running tests, filter for ONLY failing tests **

1. **Format & Lint:** Run `uv run ruff check . --fix` and `npm run lint -- --fix` to verify style conformances. Run `uv run ruff format .` to format code.
2. **Regression Tests:** Execute `uv run pytest` and ensure all backend and frontend unit tests pass successfully.

@RTK.md

<!-- code-review-graph MCP tools -->
## MCP Tools: code-review-graph

**This project has a knowledge graph. Start with the code-review-graph
MCP tools to narrow scope, then read the source.** The graph is cheaper than scanning files and
gives you structural context (callers, dependents, test coverage) that file search cannot.

### When to use graph tools FIRST

- **Exploring code**: `semantic_search_nodes_tool(include_source=True, expand_neighbors=True)`
- **Understanding impact**: `get_impact_radius_tool` instead of manually tracing imports
- **Code review**: `detect_changes_tool` + `get_review_context_tool` instead of reading entire files
- **Finding relationships**: `query_graph_tool` with callers_of/callees_of/imports_of/tests_for
- **Architecture questions**: `get_architecture_overview_tool` + `list_communities_tool`

### Verify in the source

- Answer from `include_source=True, expand_neighbors=True`; read a file only if truncated.
- Do not change code from graph output alone: for any non-trivial change,
  read the implementation and the relevant tests before concluding.
- Verify the exact source when touching behavior, database logic, migrations, retries, fallbacks,
  recovery, or compatibility code.
- When the graph and the source disagree, the source wins. The graph may be stale.
- An empty graph result can mean "not indexed" or "not statically visible", not "does not exist".

### Key Tools

| Tool | Use when |
| ------ | ---------- |
| `detect_changes_tool` | Reviewing code changes — gives risk-scored analysis |
| `get_review_context_tool` | Need source snippets for review — token-efficient |
| `get_impact_radius_tool` | Understanding blast radius of a change |
| `get_affected_flows_tool` | Finding which execution paths are impacted |
| `query_graph_tool` | Tracing callers, callees, imports, tests, dependencies |
| `semantic_search_nodes_tool` | Finding functions/classes by name or keyword |
| `get_architecture_overview_tool` | Understanding high-level codebase structure |
| `refactor_tool` | Planning renames, finding dead code |

### Workflow

1. The graph auto-updates on file changes (via hooks).
2. Use `detect_changes_tool` for code review.
3. Use `get_affected_flows_tool` to understand impact.
4. Use `query_graph_tool` pattern="tests_for" to check coverage.
<!-- /code-review-graph MCP tools -->
