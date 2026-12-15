"""Authenticated dropdown lookup and administrator-only list configuration."""

import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from app.core.database import connect
from app.core.security import admin_user, current_user
from app.models.schemas import (
    DropdownCatalog,
    DropdownList,
    DropdownListInput,
    DropdownListUpdate,
    User,
)
from app.services.dropdowns import load_dropdowns, save_dropdown

router = APIRouter(prefix="/api", tags=["Dropdowns"])


@router.get("/dropdowns")
def list_dropdowns(user: User = Depends(current_user)) -> DropdownCatalog:
    """Expose definitions and archived labels to signed-in record editors."""
    with connect() as connection:
        connection.execute("BEGIN")
        return load_dropdowns(connection)


@router.post("/admin/dropdowns", status_code=201)
def create_dropdown(payload: DropdownListInput, user: User = Depends(admin_user)) -> DropdownList:
    """Create and audit a reusable list, choices, and area assignments together."""
    try:
        with connect() as connection:
            return save_dropdown(connection, payload, user)
    except sqlite3.IntegrityError as error:
        raise HTTPException(
            409, "List names, option labels/stored values, and area field keys must be unique."
        ) from error


@router.put("/admin/dropdowns/{dropdown_id}")
def update_dropdown(
    dropdown_id: int, payload: DropdownListUpdate, user: User = Depends(admin_user)
) -> DropdownList:
    """Save an audited edit only if its aggregate revision remains current."""
    try:
        with connect() as connection:
            return save_dropdown(connection, payload, user, dropdown_id, payload.revision)
    except sqlite3.IntegrityError as error:
        raise HTTPException(
            409, "List names, option labels/stored values, and area field keys must be unique."
        ) from error
