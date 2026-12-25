# AGENTS.md

Lándar is a business operations application. Follow the existing architecture and preserve its financial, authorization, and data integrity rules.

## Engineering principles

- **Think before coding.** State assumptions and material tradeoffs. Ask when ambiguity affects the intended outcome. Prefer the simplest solution that satisfies the request.
- **Simplicity first.** Search existing code and applicable standard-library or dependency APIs before introducing new implementations. Keep logic inline by default. Extract abstractions when meaningful reuse or demonstrable readability warrants them. Consider complexity above 10 a signal to review the design.
- **Surgical changes.** Match existing style, preserve user edits, and limit changes to the requested scope. Remove imports and other code made unused by your changes. Mention unrelated issues without fixing them unless requested.
- **Goal-driven execution.** Define verifiable success criteria before implementing. For multi-step tasks, state a brief plan with a check for each step. Continue until the requested outcome has been verified.
- **File editing.** Use the built-in `apply_patch` tool directly for manual file creation, updates, and deletion. Keep patches targeted. Do not use shell commands or scripts to rewrite files or shell out to `apply_patch`.

## Stack and project boundaries

- Backend: Python 3.12+, FastAPI, Uvicorn, Pydantic v2, and SQLite.
- Frontend: React 18+, TypeScript, Vite, Mantine UI, and TanStack Query.

| Path | Responsibility |
| --- | --- |
| `backend/app/main.py` | Application entry point and middleware |
| `backend/app/api/` | Domain-based API routes |
| `backend/app/core/` | Database initialization, connections, and security |
| `backend/app/models/` | Pydantic request and response schemas |
| `backend/app/services/` | Business logic |
| `backend/tests/` | Pytest regression and API tests |
| `frontend/src/components/` | Reusable Mantine components |
| `frontend/src/hooks/` | API client, data fetching, mutations, and state logic |
| `frontend/src/pages/` | Route-level views |
| `frontend/src/theme/` | Mantine theme and assets |
| `frontend/src/App.tsx` and `frontend/src/main.tsx` | Routing, providers, and mounting |
| `deploy/` | Deployment scripts and instructions |

## Development commands

Use `uv` for Python dependency management and script execution. Do not use `pip` or `venv` directly. Use `npm` for frontend dependencies. Update `backend/pyproject.toml` and `backend/uv.lock` through `uv`, and maintain `frontend/package.json` and `frontend/package-lock.json` through `npm`. These manifests and lockfiles are authoritative.

| Task | Backend (run from `backend/`) | Frontend (run from `frontend/`) |
| --- | --- | --- |
| Install dependencies | `uv sync --locked` | `npm ci` |
| Add dependency | `uv add <package>` | `npm install <package>` |
| Development server | `uv run uvicorn app.main:app --reload --port 8000` | `npm run dev` |
| Tests | `uv run --locked pytest` | `npm test` |
| Type check | `uv run --locked mypy .` | `npm run type-check` |

From the repository root, use `make install` to install both environments, `make start` to build and serve the application, and `make help` for other commands.

## Backend conventions

- Use explicit type hints for function arguments and return values. Preserve strict mypy compliance.
- Validate API request bodies and response data using Pydantic v2 models. Keep API contracts typed.
- Handle expected errors at the appropriate boundary with meaningful HTTP status codes and structured details. Preserve internal diagnostic information and keep stack traces private.
- Document public interfaces and non-obvious behavior with concise docstrings.

## Frontend conventions

- Use functional components and Mantine UI layout and theme primitives. Follow existing styling patterns and avoid introducing raw stylesheets or injected style tags.
- Keep server state and mutation logic in existing hooks. Use the typed API client in `frontend/src/hooks/api.ts` and TanStack Query for server data.
- Maintain strict TypeScript types without `any`. API types must match the serialized Pydantic responses, including optional fields and value representations.
- Reuse existing query keys and invalidation utilities. Invalidate or update all affected queries after successful mutations to prevent stale views.

## Business and data integrity

- Preserve authentication, authorization, administrator-only operations, and reimbursement protections.
- Preserve financial precision, currency representations, and established calculations. See `README.md` for business rules.
- Maintain compatibility with existing SQLite databases and API payloads. Use the existing database initialization and migration patterns.
- Preserve transaction atomicity, audit records, revision-based concurrency checks, and historical dropdown and payment-method selections.
- Preserve unsaved edits and offline drafts, including account ownership and explicit submission after reconnecting.
- Use temporary SQLite databases for tests through the existing test fixtures. Keep test data out of the application database.

## Verification and completion

Use the Makefile targets from the repository root. They run the same validation steps as `.github/workflows/ci.yml` without automatic source edits.

| Scope | Command | Checks |
| --- | --- | --- |
| Backend | `make check-backend` | Ruff formatting and lint, mypy, pytest, deployment shell syntax |
| Frontend | `make check-frontend` | ESLint, TypeScript, Vitest, production build |
| Full stack or shared tooling | `make check` | Both sets of checks |

- Run focused regression tests during implementation where useful. Add tests for meaningful behavioral changes and specific regressions. Keep UI testing minimal and avoid tests of static implementation details.
- Before completion, run the checks for the affected domains. Read-only analysis and documentation-only changes require verification appropriate to their scope.
- Apply lint and formatting fixes only to files within the requested scope. Review the final diff for unrelated changes.
- Report failing test details and a concise overall pass/fail summary. State any checks that could not run or existing failures that remain.

## Code exploration and tooling

- Prefer code-review-graph MCP tools when available. Use semantic search with `include_source=True, expand_neighbors=True`, impact analysis, and graph queries for callers, dependencies, and tests. Use `detect_changes_tool` and `get_review_context_tool` for code reviews.
- Verify relevant implementation and tests in source before non-trivial changes. Source takes precedence over stale, incomplete, or empty graph results. Use targeted `rg` searches and source inspection when graph tools are unavailable or insufficient.
- The generated graph tool reference lives in `.github/instructions/code-review-graph.instructions.md`. Use `--no-instructions` when reinstalling or initializing graph tooling to keep this document concise.

@RTK.md
