
# Events, Transactions and Revenue Integration

## 1. Objective

Extend Lándar Operations to track individual sales from multiple sources, associate them with business events, and consolidate income reporting across retail sales and existing project revenue.

The first implementation will support Square CSV imports, manual sales, and event management. Future website integrations will use the same transaction model.

## 2. Data models

Introduce dedicated SQLite tables and corresponding Pydantic and TypeScript models.

| Model | Responsibility |
|---|---|
| `Event` | Business events, locations and dates |
| `TransactionSource` | Identifies the originating payment platform or manual entry |
| `Transaction` | Normalized sales and payment information |
| `SquareTransactionDetails` | Square-specific transaction metadata |
| `TransactionImport` | Import history, provenance and results |

### Event

- ID, name, start date, end date, location, notes.
- Optional default revenue stream using the existing configurable dropdown.
- Standard creation attribution and revision tracking.
- Allow multiple events on the same date.
- Support single-day pop-ups and multi-day events.

### Transaction

- Source, external identifier, transaction timestamp, local business date, currency, type and status.
- Sales channel, payment methods, description and notes.
- Optional event, partner attribution and associated project revenue record.
- Revenue stream using the existing dropdown.
- Gross sales, discounts, net sales, tax, tips, total collected, processing fees and net proceeds.
- Exact decimal money calculations.
- Import reference and revision tracking.

Keep sales channel, revenue stream, source and payment method independent.

### Source-specific models

Implement a typed `SquareTransactionRow` parser and `SquareTransactionDetails` model that retains relevant source fields, including payment ID, transaction ID, location, description and deposit details.

Seed Square POS and Manual transaction sources. Future providers will implement their own parser and detail model.

## 3. User interface

Add **Events** and **Transactions** alongside Revenue in desktop navigation and the mobile More menu.

### Events

Provide an event register with create, edit, search and date filtering.

Selecting an event opens its detail view with associated financial activity.

| Metric | Source |
|---|---|
| Sales and payments | Transactions |
| Processing fees | Transactions |
| Expenses | Expense records |
| Hours worked | Time records |
| Compensation paid | Time records |
| Project revenue | Revenue records |

Add optional event selection to existing Time, Expense and Revenue editors. Preserve existing free-text project fields for historical records and work without an associated event.

Events may be deleted when they have no associated records.

### Transactions

Provide a transaction register with:

- **Import transactions** and **Record transaction** actions.
- Date, source, channel, payment method, event and revenue stream filters.
- Transaction details and CSV export.
- Import history.
- Editable event, revenue stream and partner attribution.

Imported financial values are updated through the import process. Manually entered transactions support editing with revision checks.

### Import workflow

Implement the three-step interface from the [interactive design mockup](/home/smk/landar/output/transaction-import-mockup.html).

**Upload**

- Select Square POS and upload the CSV.
- Parse and validate the file on the backend.
- Display transaction counts, financial totals and row-level issues.

**Assign events**

Offer three grouping modes:

- One event per day.
- Single event.
- Manual assignment.

Daily grouping uses the transaction's local business date. Each group can create an event, select an existing event, or remain unassociated. Expand groups to override event, stream and partner attribution for individual transactions.

Only create events when the import is confirmed.

**Review and import**

Show financial totals, proposed events, classifications, duplicates and validation errors.

Allow unchanged duplicates to be skipped automatically. Show changed source records with their previous and incoming values, and require explicit confirmation before updating them.

Commit selected transactions, new events and import history atomically. Revalidate selections and duplicate state at commit time to handle concurrent imports safely.

## 4. Revenue integration

### Revenue page

Extend Revenue with three tabs.

| Tab | Purpose |
|---|---|
| Overview | Combined business income and breakdowns by stream, channel, source and event |
| Sales | Aggregated transaction-based revenue with access to underlying transactions |
| Projects | Existing contract revenue and outstanding payments |

### Financial calculations

Calculate combined revenue from net sales on completed transactions and manually recorded project receipts.

- Report tips, taxes, processing fees and settlement amounts separately.
- Use the transaction date for transaction-based revenue reporting.
- Retain zero-dollar completed transactions with zero financial contribution.
- Include processing fees in transaction reporting without automatically generating duplicate Expense entries.
- Keep existing project contribution calculations and separately display transaction processing costs.
- Attribute sales to the business by default, with optional partner attribution.

Update the dashboard's revenue totals, monthly activity chart and partner contributions consistently with the Revenue page.

### Project payment associations

Support associating transactions with an existing Revenue record.

Add a receipt mode to project revenue:

- **Manual** — existing receipt tracking behavior.
- **Transaction-backed** — amount received and payment status calculated from associated transactions.

Require explicit confirmation when converting an existing manual revenue record. Preview the difference between its recorded receipts and its linked payments.

Count linked transaction revenue once. Calculate outstanding contract balances using linked payments while preserving the existing contract-period filtering behavior.

## 5. Backend, verification and rollout

### Backend implementation

- Add authenticated FastAPI endpoints for events, transactions, transaction sources, import preview, import confirmation and import history.
- Use typed JSON requests containing the uploaded CSV text, preview classifications and confirmation decisions.
- Reparse and validate the source data on confirmation.
- Deduplicate Square payments using the source ID and stable payment identifier.
- Use nullable foreign keys for associations and additive startup migrations compatible with existing SQLite databases.
- Record mutations in the existing audit history and invalidate affected frontend queries after successful operations.

### Acceptance criteria

Import the supplied Square export and verify these totals.

| Metric | Expected result |
|---|---:|
| Transactions | 26 |
| Gross sales | $274.00 |
| Discounts | $24.84 |
| Net sales | $249.16 |
| Tips | $10.40 |
| Total collected | $259.56 |
| Processing fees | $10.43 |
| Net proceeds | $249.13 |

With date-based grouping and the grinder manually reclassified, verify:

- Four pop-up events containing $207.16 in net sales.
- One independent retail transaction of $42.00.
- Reimporting the same export creates zero additional transactions and events.
- Manual cash sales can be associated with the existing pop-up events.
- Revenue totals and period reporting remain consistent across the application.
- Project-payment associations produce no duplicate revenue.
- Existing records retain their values and behavior.

Add focused regression coverage for parsing, deduplication, atomic imports, event associations, project receipt conversion and financial calculations. Keep frontend tests limited to important state transitions.

Run the repository's formatting, lint, type-check, build and regression-test pipeline.

### Implementation assumptions

- All authenticated workspace members can manage events and import transactions.
- Imported changes require explicit review and confirmation.
- The first Square importer supports the completed payment format represented in the supplied export. Flag unrecognized refund and split-payment formats for review.
- Website-specific integrations are deferred until their transaction format is available.
- Existing transaction files are imported through the interface after implementation.

