"""Movimentações de pneu. Cada movimentação atualiza o estado do pneu na mesma
transação. Não há edição/exclusão: corrigir = lançar a movimentação contrária."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.resolvers import resolve_vehicle_by_plate
from app.core.database import get_db
from app.models.tire import Tire, TireMovement
from app.schemas.tire import TireMovementCreate, TireMovementResponse

router = APIRouter(
    prefix="/tire-movements",
    tags=["tire-movements"],
    dependencies=[Depends(get_current_user)],
)


def _conflict(msg: str) -> HTTPException:
    return HTTPException(status.HTTP_409_CONFLICT, msg)


def _invalid(msg: str) -> HTTPException:
    return HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, msg)


def _apply(db: Session, tire: Tire, data: dict) -> None:
    """Valida a regra do tipo de movimentação e atualiza o pneu (sem commit)."""
    kind = data["movement_type"]

    if tire.status == "descartado":
        raise _conflict("Pneu descartado: reative-o antes de movimentar.")

    if kind == "montagem":
        if tire.status == "em_uso":
            raise _conflict("Pneu já está montado: registre a retirada antes.")
        if not data.get("plate") or not data.get("position"):
            raise _invalid("Informe a placa e a posição.")
        vehicle = resolve_vehicle_by_plate(db, data["plate"])
        data["vehicle_id"], data["plate"] = vehicle.id, vehicle.plate
        tire.status = "em_uso"
        tire.vehicle_id, tire.plate, tire.position = (
            vehicle.id,
            vehicle.plate,
            data["position"],
        )

    elif kind == "retirada":
        if tire.status != "em_uso":
            raise _conflict("Pneu não está montado em nenhum veículo.")
        # registra de onde o pneu saiu
        data["vehicle_id"], data["plate"], data["position"] = (
            tire.vehicle_id,
            tire.plate,
            tire.position,
        )
        tire.status = "estoque"
        tire.vehicle_id = tire.plate = tire.position = None

    elif kind == "recapagem":
        if tire.status == "em_uso":
            raise _conflict("Pneu montado: registre a retirada antes da recapagem.")
        tire.retread_count += 1
        tire.status = "estoque"

    elif kind == "troca_posicao":
        if tire.status != "em_uso":
            raise _conflict("Pneu não está montado em nenhum veículo.")
        if not data.get("position"):
            raise _invalid("Informe a nova posição.")
        data["vehicle_id"], data["plate"] = tire.vehicle_id, tire.plate
        tire.position = data["position"]


@router.get("", response_model=list[TireMovementResponse])
def list_items(
    tire_id: UUID | None = None,
    skip: int = 0,
    limit: int = 5000,
    db: Session = Depends(get_db),
):
    stmt = select(TireMovement).order_by(
        TireMovement.date.desc(), TireMovement.created_at.desc()
    )
    if tire_id:
        stmt = stmt.where(TireMovement.tire_id == tire_id)
    return list(db.scalars(stmt.offset(skip).limit(limit)).all())


@router.post(
    "", response_model=TireMovementResponse, status_code=status.HTTP_201_CREATED
)
def create_item(payload: TireMovementCreate, db: Session = Depends(get_db)):
    tire = db.get(Tire, payload.tire_id)
    if not tire:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pneu não encontrado.")
    data = payload.model_dump()
    _apply(db, tire, data)
    movement = TireMovement(**data)
    db.add(movement)
    db.commit()
    db.refresh(movement)
    return movement
