# Lándar

A shared business operations workspace built from the Lándar Google Sheets workbook. FastAPI, Python 3.12, SQLite, React 18, TypeScript, Vite, and Mantine.

## Run locally

From the repository root:

```bash
make install   # First run: install Python and frontend dependencies
make start     # Build and start the whole app on 0.0.0.0:8000
make status    # Check the managed server
make logs      # Follow server logs; Ctrl+C leaves the log viewer
make stop      # Stop the server and its child processes
make restart   # Stop, rebuild, and start again after making changes
```

Open [localhost:8000](http://localhost:8000), or `http://<server-ip>:8000` from another device. The frontend and API are served together. `make start` runs in the background, rebuilds the frontend before starting, and waits for the health check. Repeated starts leave an already running server alone. `make stop` only stops the process group recorded by this Makefile; it does not stop unrelated servers or delete business data.

Use `make start HOST=127.0.0.1 PORT=9000` to override the bind address and port. Restart with the same overrides to keep them. Other application environment variables, including `LANDAR_DB` and `LANDAR_SECURE_COOKIES`, are inherited. Runtime files are in `.run/` (ignored by Git): `landar.pid`, `landar.log`, and a start/stop lock. The commands use GNU Make, Bash, and the Linux `setsid`, `flock`, `ss`, `ps`, and `readlink` utilities, plus `curl`, `uv`, and `npm`. `make help` lists commands; `make check` runs the required lint, type, and test checks.

### Development with hot reload

For backend and frontend hot reload, start the API in one terminal:

```bash
cd backend
uv sync --locked
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Install and start the frontend in another terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173) for the frontend development server. Stop the Makefile-managed server first to free port 8000.

The first visit creates the administrator account. There are no default credentials. Subsequent accounts are created under **Administration → Users**. Use the account menu to change your own password or sign out.

The database is created at `backend/data/landar.sqlite3`. Its path can be overridden with `LANDAR_DB`. The original workbook's two verified time entries are imported once when a database is initialized. Test data and test passwords are never imported into the application database.

## Mobile app and offline drafts

Open the production build over HTTPS and use the browser’s install or Add to Home Screen action. Sign in once in the installed app while online. For local testing, `make start` serves the production build on localhost. The Vite development server does not register the service worker.

- **Overview** opens on this month on phones. Use the period picker for older records. Tap **+** to add a record. **More** includes revenue, assets, account settings, and administration for admins.
- **Add receipt** accepts a photo or image file. The browser resizes the image and sends a JPEG with the expense. The server stores one image per expense in SQLite. Signed-in workspace members can view it. Editing or deleting it follows the same approval and revision checks as the expense. Receipt URLs still work.
- **Save draft on device** keeps new time and expense entries, including attached photos, in local browser storage. An offline restart offers a shorter form for the last signed-in account. Reconnect, sign in to that account, then choose **Review drafts** to complete and submit each entry. Reconnecting alone never submits a draft. Editing existing records and making approval decisions require a connection.
- The service worker caches only the app shell and static files. Drafts persist on the device across sign-outs until submitted or deleted. Use a trusted device. Clearing site data can erase unsent drafts.

## What is included

- Overview with contribution totals, monthly time and cash activity, contributor shares, and reimbursements awaiting review.
- Create, view, edit, and delete time, expense, revenue, and asset records using the workbook's fields.
- Search the entire workspace, or filter each register by text, category/stream, and dates; sort, paginate, and export filtered records to CSV.
- Receipt links, exact decimal financial calculations, automatic time value and project contribution, and clear empty/loading/error states.
- Optional expense payment methods, managed under **Administration → Payment methods**. Methods have a name, optional default payer, Personal/Business source, and active status. Selecting a method prefills payer/source; users can override those defaults. Inactive methods stay linked to historical expenses but cannot be newly assigned. Renaming or changing defaults never rewrites historical expense amounts, payers, or funding sources. Expenses can be searched, filtered, and exported by payment method.
- **Administration → Dropdown lists** manages reusable choices and their assignments to Time, Expenses, Revenue, and Assets. Add custom fields or configure existing Category/Revenue stream fields. Selections appear in forms, search, filters, and CSV exports; archived choices remain readable. List creation and configuration changes are audited.
- Administrator and member accounts. All active users can view and edit shared business records, including records created by other people.
- Administrator-only user creation, role changes, account deactivation/reactivation, password resets, and audit history. Administrator-only reimbursement decisions; decided expenses require an administrator to change or delete them, protecting approved amounts.
- Revocable server-side sessions in HTTP-only cookies, scrypt password hashing, login throttling, same-origin mutation checks, account session revocation, and protection against accidental concurrent overwrites.
- Compact desktop/mobile layouts, with records and contribution totals ahead of optional charts, plus an administration tab showing current workspace configuration.

## Interface conventions

Interface copy should be functional: page names, field labels, totals, statuses, and necessary instructions. Do not add invented slogans, motivational quotes, welcome banners, or decorative copy. The supplied tagline, “Everything is better outside,” is used only on the sign-in screen. Keep business screens focused on tracking and planning, with compact spacing and tables visible before optional charts.

## Workbook analysis

Source: [Lándar | Business Operations Tracker](https://docs.google.com/spreadsheets/d/1kWMAlp9N_Su6y5__mUUBNNDEfFW8WdCF48Hrm7GlnyU/edit). Inspected December 14, 2026. Analysis covered every tab's headers, populated data, and calculation cells, plus the remaining rows in the tracking tabs.

| Workbook tab | Application screen | Fields and behavior |
| --- | --- | --- |
| Dashboard | Overview | Hours, share of hours, time value, compensation, personal expenses, approved reimbursements owed, cash capital contributions, and individually generated revenue, grouped by partner, plus combined totals |
| Time Tracker | Time tracker | Date, partner, category, project/event, description, hours, internal hourly rate, calculated contribution value, compensation paid, notes |
| Expense Tracker | Expenses | Date, paid by, vendor, category, project/event, description, amount, payment source, financial treatment, reimbursement status, receipt URL, notes |
| Revenue Tracker | Revenue | Date, stream, project/event, client, generated by, delivered by, contract value, amount received, direct expenses, member compensation, calculated project contribution, payment status, notes |
| Asset Register | Asset register | Asset name, category, quantity, legal owner, assigned user, original purchase price, current market value, ownership classification, purchase date, maintenance and insurance responsibilities, notes |

The only completed source rows were Annalou's 2.25 hours in Administration and Nathalie's 2.25 hours in Business Strategy & Planning, both on December 14, 2026, at $50/hour. These produce **4.5 hours, $225 time value, and a 50% share each**. The expense tab had a standalone “Marketing & Advertising” category without an expense; this is not imported as a transaction. Revenue and asset registers were empty.

### Calculations and decisions

- **Time value:** hours × internal hourly rate. The default rate for a new entry is $50, matching the workbook, and can be changed per entry.
- **Hours share:** partner hours ÷ total hours, with zero when no time is recorded.
- **Personal expenses:** expenses paid by the partner with Personal funding, regardless of financial treatment.
- **Reimbursements owed:** Personal funding + Reimbursement treatment + Approved status. Paid reimbursements are no longer owed.
- **Cash capital:** Personal funding + Capital Contribution treatment.
- **Revenue generated:** amount received attributed to Generated By. Delivered By remains a separate field. The workbook's unused sentinel SUMIF term is excluded.
- **Project contribution:** amount received − direct expenses − member compensation. This can be negative and is not presented as business profit.
- **Asset values:** total prices/values per row, across the stated quantity. Quantity is counted separately and does not multiply the row's value. The original workbook did not specify unit versus row pricing; the interface labels this decision explicitly.
- **Periods:** business activity follows the selected period; current asset holdings include all dates. The monthly chart displays the current calendar year, explicitly labeled. Dates use the viewer's local calendar; amounts use USD, matching the source workbook's US locale and currency.
- Partner names remain independent of sign-in accounts. Contributor dropdowns include the workbook partners, the current user, payment-method payers, and saved names, preserving historical contributions.
- Time categories (25), expense categories (20), and revenue streams (14) come from the source workbook's validation lists, verified through its Excel export on December 15, 2026. Startup imports the snapshot in `backend/app/core/workbook_dropdowns.json` once and extends existing category lists without replacing renamed or archived choices. Administrators can manage the imported lists. Defined-choice fields use selects in the add/edit forms; legacy selections remain available on existing records. The workbook has no asset-category validation list, so that field remains descriptive text unless an administrator assigns a list.
- Financial dropdowns include the workbook's missing Member Loan, Pending Review, and all six ownership classifications. Company, Company Expense, Pending Approval, Reimbursed, and Not Applicable display the workbook wording while retaining the existing stored values Business, Business Expense, Pending, Paid, and Not applicable. Rejected remains an additional administrator decision. Legacy ownership values remain readable and selectable on their saved records. Loans require Personal funding and do not count as capital contributions or approved reimbursements.

The source workbook is unchanged. This is an independent database application with a one-time import of its existing complete records. Live Google Sheets synchronization, email invitations, and password recovery by email are not implemented. Admins create accounts and set or reset passwords. Users can change their own password.

## Verify

From the repository root, run the applicable checks:

```bash
make check            # All CI validation steps
make check-backend    # Ruff, mypy, pytest, deployment script syntax
make check-frontend   # ESLint, TypeScript, Vitest, production build
```

The check targets report formatting and lint problems without automatically editing source files.

Backend tests cover setup and workbook totals, shared editing and concurrency, role boundaries, reimbursement integrity, financial arithmetic, date filters, asset value semantics, account/session revocation, input validation, same-origin protection, and login throttling. Frontend tests cover mutation-driven refetches, preserving unsaved edits after conflicts, and reimbursement form transitions.

Payment-method regression tests cover administrator-only configuration, member lookup and expense assignment, duplicate names, stale configuration edits, inactive method handling, preserved historical values, optional legacy assignments, defaults, and manual overrides. The payment-method table is added automatically at startup; existing expense payloads remain valid without a method. Historical records store a stable method ID and display its current name. Methods are deactivated rather than deleted.

Dropdown configuration and selections use four supporting tables created at startup; the existing record table and business payload schemas are unchanged. Record selections patch by assignment ID: omitted keys preserve saved values and explicit `null` clears an optional selection. New required fields allow existing records to remain unassigned. List edits and their audit events commit together, with revision checks for concurrent edits.

## Production serving

For the GitHub Actions → Artifact Registry → Compute Engine deployment matching the finances repository, see [deployment setup](deploy/README.md). The production domain is `landar-ops.stephenknoth.com`, with its own Docker Compose project and persistent SQLite directory. Deployment stays disabled until `DEPLOY_ENABLED=true` and the required cloud/VM settings are configured.

Build the frontend with `npm run build` from `frontend/`, then start FastAPI from `backend/`:

```bash
LANDAR_SECURE_COOKIES=true uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

FastAPI serves the built frontend and API from one origin, including direct navigation to client routes. Place it behind an HTTPS reverse proxy which preserves the original Host header. Complete the initial administrator setup before exposing the site publicly. Do not use the Vite development server for production.

Store SQLite on a persistent local volume and back it up with SQLite's online backup API (or stop the app before copying the database and its WAL files). Restrict access to the database, which contains business records, credential hashes, session digests, and audit events. One instance is sufficient for this SQLite deployment; horizontal scaling would require a shared database architecture. This repository does not provision hosting or backups.
