"""Reusable dropdown definitions and independently stored record selections."""

import re
import sqlite3
from pathlib import Path

from fastapi import HTTPException
from pydantic import TypeAdapter

from app.models.schemas import (
    DropdownAssignment,
    DropdownCatalog,
    DropdownList,
    DropdownListInput,
    DropdownOption,
    Entry,
    ExpenseEntry,
    Record,
    User,
)
from app.services.operations import audit


def import_workbook_dropdowns(connection: sqlite3.Connection) -> None:
    """Import workbook choices once, extending existing lists without replacing admin edits."""
    if connection.execute(
        "SELECT 1 FROM metadata WHERE key='workbook_dropdown_import'"
    ).fetchone():
        return
    definitions = TypeAdapter(list[DropdownListInput]).validate_json(
        (Path(__file__).parents[1] / "core" / "workbook_dropdowns.json").read_text()
    )
    for definition in definitions:
        assignment = definition.assignments[0]
        existing = connection.execute(
            "SELECT l.id FROM dropdown_lists l JOIN dropdown_assignments a "
            "ON a.dropdown_list_id=l.id WHERE a.kind=? AND a.target_field=? "
            "ORDER BY l.active DESC,a.active DESC,a.id LIMIT 1",
            (assignment.kind, assignment.target_field),
        ).fetchone()
        if existing:
            dropdown_id = existing["id"]
        else:
            name = definition.name
            suffix = 1
            while connection.execute(
                "SELECT 1 FROM dropdown_lists WHERE name=?", (name,)
            ).fetchone():
                name = f"{definition.name} (workbook {suffix})"
                suffix += 1
            dropdown_id = connection.execute(
                "INSERT INTO dropdown_lists(name,active) VALUES (?,1)", (name,)
            ).lastrowid
            connection.execute(
                "INSERT INTO dropdown_assignments("
                "dropdown_list_id,kind,field_key,target_field,label,required,sort_order,active) "
                "VALUES (?,?,?,?,?,1,0,1)",
                (
                    dropdown_id,
                    assignment.kind,
                    f"workbook_{assignment.target_field}_{dropdown_id}",
                    assignment.target_field,
                    assignment.label,
                ),
            )
        options = connection.execute(
            "SELECT value,label,sort_order FROM dropdown_options WHERE dropdown_list_id=?",
            (dropdown_id,),
        ).fetchall()
        values = {row["value"].casefold() for row in options}
        labels = {row["label"].casefold() for row in options}
        sort_order = max((row["sort_order"] for row in options), default=-1) + 1
        additions = [
            option.label
            for option in definition.options
            if option.label.casefold() not in values and option.label.casefold() not in labels
        ]
        connection.executemany(
            "INSERT INTO dropdown_options(dropdown_list_id,value,label,sort_order,active) "
            "VALUES (?,?,?,?,1)",
            [
                (dropdown_id, label, label, sort_order + index)
                for index, label in enumerate(additions)
            ],
        )
        if existing and additions:
            connection.execute(
                "UPDATE dropdown_lists SET revision=revision+1,"
                "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
                (dropdown_id,),
            )
    connection.execute(
        "UPDATE metadata SET value=CAST(value AS INTEGER)+1 WHERE key='dropdown_revision'"
    )
    connection.execute(
        "INSERT INTO metadata(key,value) VALUES ('workbook_dropdown_import','2026-12-15')"
    )


def load_dropdowns(connection: sqlite3.Connection) -> DropdownCatalog:
    """Read definition collections in bulk, including historical labels."""
    options: dict[int, list[DropdownOption]] = {}
    for row in connection.execute("SELECT * FROM dropdown_options ORDER BY sort_order, id"):
        options.setdefault(row["dropdown_list_id"], []).append(
            DropdownOption.model_validate(
                {key: row[key] for key in row.keys() if key != "dropdown_list_id"}
            )
        )
    assignments: dict[int, list[DropdownAssignment]] = {}
    for row in connection.execute("SELECT * FROM dropdown_assignments ORDER BY sort_order, id"):
        assignments.setdefault(row["dropdown_list_id"], []).append(
            DropdownAssignment.model_validate(
                {key: row[key] for key in row.keys() if key != "dropdown_list_id"}
            )
        )
    return DropdownCatalog(
        revision=int(
            connection.execute(
                "SELECT value FROM metadata WHERE key='dropdown_revision'"
            ).fetchone()[0]
        ),
        lists=[
            DropdownList.model_validate(
                {
                    **dict(row),
                    "options": options.get(row["id"], []),
                    "assignments": assignments.get(row["id"], []),
                }
            )
            for row in connection.execute(
                "SELECT * FROM dropdown_lists ORDER BY name COLLATE NOCASE"
            )
        ],
    )


def save_dropdown(
    connection: sqlite3.Connection,
    definition: DropdownListInput,
    user: User,
    dropdown_id: int | None = None,
    revision: int | None = None,
) -> DropdownList:
    """Commit an aggregate edit with immutable identifiers and transactional audit events."""
    connection.execute("BEGIN IMMEDIATE")
    catalog = load_dropdowns(connection)
    previous = next((item for item in catalog.lists if item.id == dropdown_id), None)
    if dropdown_id is not None and previous is None:
        raise HTTPException(404, "Dropdown list not found.")
    if previous and previous.revision != revision:
        raise HTTPException(409, "This dropdown list changed. Refresh and try again.")
    option_ids = [option.id for option in definition.options if option.id is not None]
    assignment_ids = [
        assignment.id for assignment in definition.assignments if assignment.id is not None
    ]
    if len(set(option_ids)) != len(option_ids) or len(set(assignment_ids)) != len(assignment_ids):
        raise HTTPException(422, "An option or assignment cannot appear twice.")
    if len({option.label.casefold() for option in definition.options}) != len(definition.options):
        raise HTTPException(422, "Option labels must be unique within a list.")
    old_options = {option.id: option for option in previous.options} if previous else {}
    old_assignments = (
        {assignment.id: assignment for assignment in previous.assignments} if previous else {}
    )
    bound_targets = {
        (assignment.kind, assignment.target_field)
        for item in catalog.lists
        if item.id != dropdown_id and item.active
        for assignment in item.assignments
        if assignment.active and assignment.target_field
    }
    if definition.active:
        for assignment in definition.assignments:
            if assignment.active and assignment.target_field:
                target = (assignment.kind, assignment.target_field)
                if target in bound_targets:
                    raise HTTPException(
                        409,
                        "Another active dropdown configures this existing field. Archive its assignment or list first.",
                    )
                bound_targets.add(target)
    if set(option_ids) != set(old_options) or set(assignment_ids) != set(old_assignments):
        raise HTTPException(
            422, "Keep existing options and assignments; archive them instead of removing them."
        )
    if (
        definition.active
        and any(
            assignment.active and (assignment.required or assignment.target_field)
            for assignment in definition.assignments
        )
        and not any(option.active for option in definition.options)
    ):
        raise HTTPException(422, "Add an active option before enabling a required field.")
    if previous:
        connection.execute(
            "UPDATE dropdown_lists SET name=?,active=?,revision=revision+1,"
            "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
            (definition.name, definition.active, dropdown_id),
        )
    else:
        dropdown_id = connection.execute(
            "INSERT INTO dropdown_lists(name,active) VALUES (?,?)",
            (definition.name, definition.active),
        ).lastrowid
    assert dropdown_id is not None
    for option in definition.options:
        if option.id is None:
            connection.execute(
                "INSERT INTO dropdown_options(dropdown_list_id,value,label,sort_order,active) VALUES (?,?,?,?,?)",
                (dropdown_id, option.label, option.label, option.sort_order, option.active),
            )
            audit(
                connection, user, "Dropdown option created", f"{definition.name} · {option.label}"
            )
        else:
            old_option = old_options[option.id]
            connection.execute(
                "UPDATE dropdown_options SET label=?,sort_order=?,active=? WHERE id=?",
                (option.label, option.sort_order, option.active, option.id),
            )
            if old_option.label != option.label:
                audit(
                    connection,
                    user,
                    "Dropdown option renamed",
                    f"{definition.name} · {old_option.label} → {option.label}",
                )
            if old_option.active != option.active:
                audit(
                    connection,
                    user,
                    "Dropdown option reactivated" if option.active else "Dropdown option archived",
                    f"{definition.name} · {option.label}",
                )
    for assignment_index, assignment in enumerate(definition.assignments):
        if assignment.id is None:
            field_key = (
                assignment.field_key
                or (
                    f"bound_{assignment.target_field}_{dropdown_id}"
                    if assignment.target_field
                    else ""
                )
                or (
                    "custom_"
                    + (
                        re.sub(r"[^a-z0-9]+", "_", assignment.label.lower()).strip("_")[:60]
                        or f"{dropdown_id}_{assignment_index}"
                    )
                )
            )
            connection.execute(
                "INSERT INTO dropdown_assignments(dropdown_list_id,kind,field_key,target_field,label,required,sort_order,active) "
                "VALUES (?,?,?,?,?,?,?,?)",
                (
                    dropdown_id,
                    assignment.kind,
                    field_key,
                    assignment.target_field,
                    assignment.label,
                    assignment.required,
                    assignment.sort_order,
                    assignment.active,
                ),
            )
            audit(
                connection,
                user,
                "Dropdown field assigned",
                f"{definition.name} · {assignment.kind} · {assignment.label}",
            )
        else:
            old_assignment = old_assignments[assignment.id]
            if (assignment.kind, assignment.field_key, assignment.target_field) != (
                old_assignment.kind,
                old_assignment.field_key,
                old_assignment.target_field,
            ):
                raise HTTPException(
                    422,
                    "An assignment's area, key, and target are permanent. Archive it and add another assignment.",
                )
            connection.execute(
                "UPDATE dropdown_assignments SET label=?,required=?,sort_order=?,active=? WHERE id=?",
                (
                    assignment.label,
                    assignment.required,
                    assignment.sort_order,
                    assignment.active,
                    assignment.id,
                ),
            )
            if assignment.model_dump(exclude={"id"}) != old_assignment.model_dump(exclude={"id"}):
                action = "Dropdown field updated"
                if assignment.active != old_assignment.active:
                    action = (
                        "Dropdown field reactivated"
                        if assignment.active
                        else "Dropdown field archived"
                    )
                audit(
                    connection,
                    user,
                    action,
                    f"{definition.name} · {assignment.kind} · {old_assignment.label} → {assignment.label}",
                )
    connection.execute(
        "UPDATE metadata SET value=CAST(value AS INTEGER)+1 WHERE key='dropdown_revision'"
    )
    action = "Dropdown list created" if previous is None else "Dropdown list updated"
    if previous and previous.active != definition.active:
        action = "Dropdown list reactivated" if definition.active else "Dropdown list archived"
    audit(connection, user, action, f"Dropdown #{dropdown_id} · {definition.name}")
    return next(item for item in load_dropdowns(connection).lists if item.id == dropdown_id)


def read_dropdown_values(
    connection: sqlite3.Connection, record_id: int | None = None
) -> dict[int, dict[int, int]]:
    """Load selections in bulk, including archived fields and choices."""
    values: dict[int, dict[int, int]] = {}
    for row in connection.execute(
        "SELECT record_id,assignment_id,option_id FROM record_dropdown_values WHERE (? IS NULL OR record_id=?)",
        (record_id, record_id),
    ):
        values.setdefault(row["record_id"], {})[row["assignment_id"]] = row["option_id"]
    return values


def save_record_dropdowns(
    connection: sqlite3.Connection,
    record_id: int,
    data: Entry,
    submitted: dict[int, int | None] | None,
    configuration_revision: int | None,
    user: User,
    previous: Record | None = None,
) -> None:
    """Validate area/option membership and preserve omitted historical selections."""
    catalog = load_dropdowns(connection)
    if configuration_revision is not None and catalog.revision != configuration_revision:
        raise HTTPException(409, "Dropdown settings changed. Refresh dropdowns and try again.")
    assignments = {
        assignment.id: (dropdown, assignment)
        for dropdown in catalog.lists
        for assignment in dropdown.assignments
    }
    old_values = previous.dropdown_values if previous else {}
    values = dict(old_values)
    for assignment_id, option_id in (submitted or {}).items():
        definition = assignments.get(assignment_id)
        if not definition or definition[1].kind != data.kind or definition[1].target_field:
            raise HTTPException(422, "This dropdown field does not belong to this record's area.")
        dropdown, assignment = definition
        if option_id == old_values.get(assignment_id):
            continue
        if not dropdown.active or not assignment.active:
            raise HTTPException(
                422, f"{assignment.label} is archived; preserve its historical value."
            )
        if option_id is None:
            values.pop(assignment_id, None)
        else:
            option = next((item for item in dropdown.options if item.id == option_id), None)
            if option is None or not option.active:
                raise HTTPException(
                    422, f"{assignment.label}: choose an active option from its list."
                )
            values[assignment_id] = option_id
    for dropdown, assignment in assignments.values():
        if assignment.kind != data.kind or not dropdown.active or not assignment.active:
            continue
        if assignment.target_field:
            value = str(getattr(data, assignment.target_field))
            if previous and value == str(getattr(previous.data, assignment.target_field)):
                continue
            if not any(option.active and option.value == value for option in dropdown.options):
                raise HTTPException(
                    422, f"{assignment.label}: choose an active option from its list."
                )
        elif (
            assignment.required
            and assignment.id not in values
            and (previous is None or assignment.id in old_values)
        ):
            raise HTTPException(422, f"{assignment.label} is required.")
    if (
        previous
        and isinstance(previous.data, ExpenseEntry)
        and user.role != "admin"
        and (previous.data.reimbursement_status in ("Approved", "Paid", "Rejected"))
        and values != old_values
    ):
        raise HTTPException(
            403, "An administrator must change dropdowns on an approved, paid or rejected expense."
        )
    connection.execute("DELETE FROM record_dropdown_values WHERE record_id=?", (record_id,))
    connection.executemany(
        "INSERT INTO record_dropdown_values(record_id,assignment_id,dropdown_list_id,option_id) VALUES (?,?,?,?)",
        [
            (record_id, assignment_id, assignments[assignment_id][0].id, option_id)
            for assignment_id, option_id in values.items()
        ],
    )
