"""FastAPI application, security headers and production frontend serving."""

import logging
import os
import sqlite3
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from app.api import admin, auth, dropdowns, payment_methods, records, transactions
from app.core.database import initialize
from app.models.schemas import Message


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    """Initialize persistent storage before serving requests."""
    initialize()
    yield


app = FastAPI(title="Lándar Operations", version="0.1.0", lifespan=lifespan)


@app.middleware("http")
async def guard_requests(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Enforce same-origin mutations and avoid exposing internal failures."""
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        origin = request.headers.get("origin")
        if origin and urlsplit(origin).netloc != request.headers.get("host"):
            return JSONResponse(
                status_code=403, content={"detail": "Cross-origin requests are not permitted."}
            )
        if request.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse(
                status_code=403, content={"detail": "Cross-site requests are not permitted."}
            )
    try:
        response = await call_next(request)
    except sqlite3.OperationalError:
        logging.exception("Database operation failed")
        response = JSONResponse(
            status_code=503, content={"detail": "Storage is temporarily unavailable. Please retry."}
        )
    except Exception:
        logging.exception("Unexpected request failure")
        response = JSONResponse(
            status_code=500, content={"detail": "The request could not be completed. Please retry."}
        )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(records.router)
app.include_router(transactions.router)
app.include_router(payment_methods.router)
app.include_router(dropdowns.router)


@app.get("/api/health")
def health() -> Message:
    """Report application availability."""
    return Message(message="ok")


frontend = Path(
    os.environ.get(
        "LANDAR_FRONTEND", str(Path(__file__).resolve().parents[2] / "frontend" / "dist")
    )
)
if frontend.is_dir():
    app.mount("/assets", StaticFiles(directory=frontend / "assets"), name="assets")

    @app.get("/{path:path}", response_model=None)
    def frontend_page(path: str) -> Response:
        """Serve the React entrypoint for client-side application routes."""
        if path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Endpoint not found."})
        if path in {
            "sw.js",
            "manifest.webmanifest",
            "icon-192.png",
            "icon-512.png",
            "apple-touch-icon.png",
        }:
            return FileResponse(frontend / path, headers={"Cache-Control": "no-cache"})
        return FileResponse(frontend / "index.html")
