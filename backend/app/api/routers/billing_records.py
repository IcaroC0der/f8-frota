from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.api.resolvers import resolve_vehicle_by_plate
from app.core.database import get_db
from app.crud.base import CRUDBase
from app.models.billing_record import BillingRecord
from app.schemas.billing_record import (
    BillingRecordCreate,
    BillingRecordResponse,
    BillingRecordUpdate,
)

router = APIRouter(
    prefix="/billing-records",
    tags=["billing-records"],
    dependencies=[Depends(get_current_user)],
)
crud = CRUDBase(BillingRecord)


def _resolve_fks(db: Session, data: dict) -> None:
    if not data.get("vehicle_id") and data.get("plate"):
        data["vehicle_id"] = resolve_vehicle_by_plate(db, data["plate"]).id


@router.get("", response_model=list[BillingRecordResponse])
def list_items(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return crud.get_multi(db, skip=skip, limit=limit)


@router.post("", response_model=BillingRecordResponse, status_code=status.HTTP_201_CREATED)
def create_item(payload: BillingRecordCreate, db: Session = Depends(get_db)):
    data = payload.model_dump()
    _resolve_fks(db, data)
    return crud.create(db, data)


@router.get("/{item_id}", response_model=BillingRecordResponse)
def get_item(item_id: UUID, db: Session = Depends(get_db)):
    obj = crud.get(db, item_id)
    if not obj:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Faturamento não encontrado.")
    return obj


@router.put("/{item_id}", response_model=BillingRecordResponse)
def update_item(item_id: UUID, payload: BillingRecordUpdate, db: Session = Depends(get_db)):
    obj = crud.get(db, item_id)
    if not obj:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Faturamento não encontrado.")
    data = payload.model_dump(exclude_unset=True)
    _resolve_fks(db, data)
    return crud.update(db, obj, data)


@router.delete(
    "/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_admin)],
)
def delete_item(item_id: UUID, db: Session = Depends(get_db)):
    obj = crud.get(db, item_id)
    if not obj:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Faturamento não encontrado.")
    crud.remove(db, obj)
