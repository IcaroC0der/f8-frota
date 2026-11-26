from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.api.resolvers import resolve_vehicle_by_plate
from app.core.database import get_db
from app.crud.base import CRUDBase
from app.models.driver import Driver
from app.models.traffic_fine import TrafficFine
from app.schemas.traffic_fine import (
    TrafficFineCreate,
    TrafficFineResponse,
    TrafficFineUpdate,
)

router = APIRouter(
    prefix="/traffic-fines",
    tags=["traffic-fines"],
    dependencies=[Depends(get_current_user)],
)
crud = CRUDBase(TrafficFine)


def _resolve_fks(db: Session, data: dict) -> None:
    if data.get("plate"):
        data["vehicle_id"] = resolve_vehicle_by_plate(db, data["plate"]).id
    if "driver_id" in data:
        if data["driver_id"] is None:
            data["driver_name"] = None
        else:
            driver = db.get(Driver, data["driver_id"])
            if not driver:
                raise HTTPException(status.HTTP_404_NOT_FOUND, "Motorista não encontrado.")
            data["driver_name"] = driver.name


@router.get("", response_model=list[TrafficFineResponse])
def list_items(skip: int = 0, limit: int = 1000, db: Session = Depends(get_db)):
    return crud.get_multi(db, skip=skip, limit=limit)


@router.post("", response_model=TrafficFineResponse, status_code=status.HTTP_201_CREATED)
def create_item(payload: TrafficFineCreate, db: Session = Depends(get_db)):
    data = payload.model_dump()
    _resolve_fks(db, data)
    return crud.create(db, data)


@router.get("/{item_id}", response_model=TrafficFineResponse)
def get_item(item_id: UUID, db: Session = Depends(get_db)):
    obj = crud.get(db, item_id)
    if not obj:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Multa não encontrada.")
    return obj


@router.put("/{item_id}", response_model=TrafficFineResponse)
def update_item(item_id: UUID, payload: TrafficFineUpdate, db: Session = Depends(get_db)):
    obj = crud.get(db, item_id)
    if not obj:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Multa não encontrada.")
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
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Multa não encontrada.")
    crud.remove(db, obj)
