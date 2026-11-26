from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.core.database import get_db
from app.crud.base import CRUDBase
from app.models.tire import Tire
from app.schemas.tire import TireCreate, TireResponse, TireUpdate

router = APIRouter(
    prefix="/tires", tags=["tires"], dependencies=[Depends(get_current_user)]
)
crud = CRUDBase(Tire)


def _ensure_unique_code(db: Session, code: str, current_id: UUID | None = None) -> None:
    existing = db.scalar(select(Tire).where(Tire.code == code))
    if existing and existing.id != current_id:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Já existe um pneu com o código '{code}'."
        )


@router.get("", response_model=list[TireResponse])
def list_items(skip: int = 0, limit: int = 2000, db: Session = Depends(get_db)):
    return crud.get_multi(db, skip=skip, limit=limit)


@router.post("", response_model=TireResponse, status_code=status.HTTP_201_CREATED)
def create_item(payload: TireCreate, db: Session = Depends(get_db)):
    _ensure_unique_code(db, payload.code)
    return crud.create(db, {**payload.model_dump(), "status": "estoque"})


@router.get("/{item_id}", response_model=TireResponse)
def get_item(item_id: UUID, db: Session = Depends(get_db)):
    obj = crud.get(db, item_id)
    if not obj:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pneu não encontrado.")
    return obj


@router.put("/{item_id}", response_model=TireResponse)
def update_item(item_id: UUID, payload: TireUpdate, db: Session = Depends(get_db)):
    obj = crud.get(db, item_id)
    if not obj:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pneu não encontrado.")
    data = payload.model_dump(exclude_unset=True)
    if data.get("code"):
        _ensure_unique_code(db, data["code"], obj.id)
    if obj.status == "em_uso" and data.get("status"):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Pneu em uso: registre a retirada antes de mudar o status.",
        )
    return crud.update(db, obj, data)


@router.delete(
    "/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_admin)],
)
def delete_item(item_id: UUID, db: Session = Depends(get_db)):
    obj = crud.get(db, item_id)
    if not obj:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pneu não encontrado.")
    crud.remove(db, obj)
