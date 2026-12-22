"""SQLite schema, connection lifecycle and initial workbook records."""

import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from app.models.schemas import TimeEntry
from app.services.dropdowns import import_workbook_dropdowns


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """Open a transaction with foreign keys and a bounded busy timeout."""
    path = Path(os.environ.get("LANDAR_DB", "data/landar.sqlite3"))
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def initialize() -> None:
    """Create the schema and import verified workbook time entries once."""
    with connect() as db:
        db.executescript("""
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY, name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('admin', 'member')),
                active INTEGER NOT NULL DEFAULT 1
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                expires_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS records (
                id INTEGER PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL,
                created_by INTEGER REFERENCES users(id), updated_by INTEGER REFERENCES users(id),
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                revision INTEGER NOT NULL DEFAULT 1, source TEXT NOT NULL DEFAULT 'Application'
            );
            CREATE TABLE IF NOT EXISTS receipts (
                record_id INTEGER PRIMARY KEY REFERENCES records(id) ON DELETE CASCADE,
                jpeg BLOB NOT NULL
            );
            CREATE VIEW IF NOT EXISTS record_details AS
                SELECT records.*, receipts.record_id IS NOT NULL AS has_receipt
                FROM records LEFT JOIN receipts ON records.id = receipts.record_id;
            CREATE TABLE IF NOT EXISTS audit (
                id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL,
                target TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS login_attempts (
                identifier TEXT PRIMARY KEY, failures INTEGER NOT NULL, expires_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS payment_methods (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                default_paid_by TEXT NOT NULL DEFAULT '',
                payment_source TEXT NOT NULL CHECK(payment_source IN ('Business', 'Personal')),
                active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)),
                revision INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE TABLE IF NOT EXISTS dropdown_lists (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                active INTEGER NOT NULL CHECK(active IN (0, 1)),
                revision INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE TABLE IF NOT EXISTS dropdown_options (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dropdown_list_id INTEGER NOT NULL REFERENCES dropdown_lists(id),
                value TEXT NOT NULL COLLATE NOCASE,
                label TEXT NOT NULL COLLATE NOCASE,
                sort_order INTEGER NOT NULL CHECK(sort_order >= 0),
                active INTEGER NOT NULL CHECK(active IN (0, 1)),
                UNIQUE(dropdown_list_id, value), UNIQUE(dropdown_list_id, label),
                UNIQUE(id, dropdown_list_id)
            );
            CREATE TABLE IF NOT EXISTS dropdown_assignments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dropdown_list_id INTEGER NOT NULL REFERENCES dropdown_lists(id),
                kind TEXT NOT NULL CHECK(kind IN ('time', 'expense', 'revenue', 'asset')),
                field_key TEXT NOT NULL,
                target_field TEXT,
                label TEXT NOT NULL,
                required INTEGER NOT NULL CHECK(required IN (0, 1)),
                sort_order INTEGER NOT NULL CHECK(sort_order >= 0),
                active INTEGER NOT NULL CHECK(active IN (0, 1)),
                UNIQUE(kind, field_key), UNIQUE(id, dropdown_list_id)
            );
            CREATE TABLE IF NOT EXISTS record_dropdown_values (
                record_id INTEGER NOT NULL REFERENCES records(id) ON DELETE CASCADE,
                assignment_id INTEGER NOT NULL,
                dropdown_list_id INTEGER NOT NULL,
                option_id INTEGER NOT NULL,
                PRIMARY KEY(record_id, assignment_id),
                FOREIGN KEY(assignment_id, dropdown_list_id)
                    REFERENCES dropdown_assignments(id, dropdown_list_id),
                FOREIGN KEY(option_id, dropdown_list_id)
                    REFERENCES dropdown_options(id, dropdown_list_id)
            );
            CREATE INDEX IF NOT EXISTS record_dropdown_options ON record_dropdown_values(option_id);
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY, payload TEXT NOT NULL,
                created_by INTEGER NOT NULL REFERENCES users(id),
                updated_by INTEGER NOT NULL REFERENCES users(id),
                revision INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE TABLE IF NOT EXISTS transaction_sources (
                id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE
            );
            INSERT OR IGNORE INTO transaction_sources VALUES (1, 'Square POS'), (2, 'Manual');
            CREATE TABLE IF NOT EXISTS transaction_imports (
                id INTEGER PRIMARY KEY, filename TEXT NOT NULL,
                source_id INTEGER NOT NULL REFERENCES transaction_sources(id),
                created_by INTEGER NOT NULL REFERENCES users(id),
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                inserted INTEGER NOT NULL, updated INTEGER NOT NULL, skipped INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS transactions (
                id INTEGER PRIMARY KEY, source_id INTEGER NOT NULL REFERENCES transaction_sources(id),
                external_id TEXT, payload TEXT NOT NULL,
                event_id INTEGER REFERENCES events(id),
                project_revenue_id INTEGER REFERENCES records(id),
                import_id INTEGER REFERENCES transaction_imports(id),
                created_by INTEGER NOT NULL REFERENCES users(id),
                updated_by INTEGER NOT NULL REFERENCES users(id),
                revision INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                UNIQUE(source_id, external_id)
            );
            CREATE TABLE IF NOT EXISTS square_transaction_details (
                transaction_id INTEGER PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,
                payload TEXT NOT NULL
            );
            INSERT OR IGNORE INTO metadata(key, value) VALUES ('dropdown_revision', '0');
        """)
        db.execute("BEGIN IMMEDIATE")
        if "event_id" not in {row["name"] for row in db.execute("PRAGMA table_info(records)")}:
            db.execute("ALTER TABLE records ADD COLUMN event_id INTEGER REFERENCES events(id)")
        import_workbook_dropdowns(db)
        if not db.execute("SELECT 1 FROM metadata WHERE key = 'workbook_import'").fetchone():
            for partner, category in [
                ("Annalou", "Administration"),
                ("Nathalie", "Business Strategy & Planning"),
            ]:
                entry = TimeEntry.model_validate(
                    {
                        "date": "2026-12-14",
                        "partner": partner,
                        "category": category,
                        "hours": "2.25",
                        "hourly_rate": "50.00",
                    }
                )
                db.execute(
                    "INSERT INTO records(kind, payload, source) VALUES ('time', ?, ?)",
                    (entry.model_dump_json(), "Google Sheets · Time Tracker"),
                )
            db.execute("INSERT INTO metadata VALUES ('workbook_import', '2026-12-14')")
