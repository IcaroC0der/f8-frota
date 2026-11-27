"""Reservas de veículo: colaborador solicita, gestor (admin) define o carro,
colaborador registra retirada e devolução (KM + 4 fotos). Cada etapa valida o
estado atual e a posse do registro na mesma transação."""
from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.api.resolvers import resolve_vehicle_by_plate
from app.core.database import get_db
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.vehicle_request import VehicleRequest
from app.schemas.vehicle_request import (
    AssignVehicle,
    Availability,
    PickupIn,
    ReturnIn,
    VehicleRequestCreate,
    VehicleRequestDetail,
    VehicleRequestListItem,
)

router = APIRouter(
    prefix="/vehicle-requests",
    tags=["vehicle-requests"],
    dependencies=[Depends(get_current_user)],
)

# Horário de Brasília (sem horário de verão desde 2019); a frota opera em hora local.
BRT = timezone(timedelta(hours=-3))
OPEN_FROM, OPEN_TO = time(7, 0), time(19, 0)
HOLDING = ("definido", "em_uso")  # estados que ocupam um veículo


def _now() -> datetime:
    return datetime.now(BRT).replace(tzinfo=None)


def _err(code: int, msg: str) -> HTTPException:
    return HTTPException(code, msg)


def _reservable(db: Session) -> list[Vehicle]:
    """Só carros leves e ativos podem ser reservados."""
    return list(
        db.scalars(
            select(Vehicle).where(Vehicle.is_active.is_(True), Vehicle.weight_class == "leve")
        ).all()
    )


def _busy(db: Session, day: date, start: time, end: time, exclude_id: UUID | None = None):
    stmt = select(VehicleRequest).where(
        VehicleRequest.use_date == day,
        VehicleRequest.status.in_(HOLDING),
        VehicleRequest.start_time < end,
        VehicleRequest.end_time > start,
    )
    if exclude_id:
        stmt = stmt.where(VehicleRequest.id != exclude_id)
    return list(db.scalars(stmt).all())


def _item(db: Session, req: VehicleRequest, detail: bool = False):
    model = None
    if req.vehicle_id:
        v = db.get(Vehicle, req.vehicle_id)
        model = v.vehicle_model if v else None
    data = {c.name: getattr(req, c.name) for c in req.__table__.columns if c.name != "route"}
    data.update(vehicle_model=model, has_route=bool(req.route))
    if detail:
        return VehicleRequestDetail(**data, route=req.route)
    return VehicleRequestListItem(**data)


def _visible(db: Session, item_id: UUID, user: User) -> VehicleRequest:
    """Dono ou admin; para os demais responde 404 (não revela que existe)."""
    req = db.get(VehicleRequest, item_id)
    if not req or (user.role != "admin" and req.requester_id != user.id):
        raise _err(status.HTTP_404_NOT_FOUND, "Solicitação não encontrada.")
    return req


@router.get("", response_model=list[VehicleRequestListItem])
def list_items(
    status_filter: str | None = None,
    skip: int = 0,
    limit: int = 1000,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = select(VehicleRequest).order_by(
        VehicleRequest.use_date.desc(), VehicleRequest.start_time.desc()
    )
    if user.role != "admin":
        stmt = stmt.where(VehicleRequest.requester_id == user.id)
    if status_filter:
        stmt = stmt.where(VehicleRequest.status == status_filter)
    return [_item(db, r) for r in db.scalars(stmt.offset(skip).limit(limit)).all()]


@router.get("/availability", response_model=Availability)
def availability(day: date, db: Session = Depends(get_db)):
    """Ocupação do dia sem dados pessoais: serve para mostrar quantos carros estão livres."""
    busy = _busy(db, day, time.min, time.max)
    return Availability(
        date=day,
        reservable=len(_reservable(db)),
        busy=[
            {"vehicle_id": r.vehicle_id, "start_time": r.start_time, "end_time": r.end_time}
            for r in busy
            if r.vehicle_id
        ],
    )


@router.get("/by-vehicle/{plate}", response_model=VehicleRequestDetail)
def pending_by_vehicle(
    plate: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    """Destino do QR Code do carro: a retirada ou devolução pendente do usuário."""
    vehicle = resolve_vehicle_by_plate(db, plate)
    stmt = select(VehicleRequest).where(
        VehicleRequest.vehicle_id == vehicle.id, VehicleRequest.status.in_(HOLDING)
    )
    if user.role != "admin":
        stmt = stmt.where(VehicleRequest.requester_id == user.id)
    rows = list(db.scalars(stmt).all())
    if not rows:
        raise _err(
            status.HTTP_404_NOT_FOUND,
            "Não há retirada nem devolução pendente deste veículo para você.",
        )
    # em uso primeiro (devolução), depois a reserva mais próxima
    rows.sort(key=lambda r: (r.status != "em_uso", r.use_date, r.start_time))
    return _item(db, rows[0], detail=True)


@router.post("", response_model=VehicleRequestListItem, status_code=status.HTTP_201_CREATED)
def create_item(
    payload: VehicleRequestCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if datetime.combine(payload.use_date, payload.start_time) < _now():
        raise _err(status.HTTP_422_UNPROCESSABLE_ENTITY, "Informe uma data e um horário futuros.")
    if payload.end_time <= payload.start_time:
        raise _err(status.HTTP_422_UNPROCESSABLE_ENTITY, "A devolução deve ser posterior à retirada.")
    if payload.start_time < OPEN_FROM or payload.end_time > OPEN_TO:
        raise _err(status.HTTP_422_UNPROCESSABLE_ENTITY, "Informe um horário entre 07:00 e 19:00.")

    own = db.scalar(
        select(func.count()).select_from(VehicleRequest).where(
            VehicleRequest.requester_id == user.id,
            VehicleRequest.status != "devolvido",
            VehicleRequest.use_date == payload.use_date,
            VehicleRequest.start_time < payload.end_time,
            VehicleRequest.end_time > payload.start_time,
        )
    )
    if own:
        raise _err(status.HTTP_409_CONFLICT, "Você já tem uma solicitação nesse período.")

    taken = {r.vehicle_id for r in _busy(db, payload.use_date, payload.start_time, payload.end_time)}
    if not any(v.id not in taken for v in _reservable(db)):
        raise _err(status.HTTP_409_CONFLICT, "Não há veículo livre durante todo o período.")

    data = payload.model_dump(exclude={"route"})
    route = payload.route.model_dump() if payload.route else None
    req = VehicleRequest(
        **data,
        route=route,
        requester_id=user.id,
        requester_name=user.full_name or user.email,
        created_by=user.email,
        status="aguardando",
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return _item(db, req)


@router.get("/{item_id}", response_model=VehicleRequestDetail)
def get_item(
    item_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    return _item(db, _visible(db, item_id, user), detail=True)


@router.put("/{item_id}/assign", response_model=VehicleRequestListItem)
def assign_vehicle(
    item_id: UUID,
    payload: AssignVehicle,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    req = db.get(VehicleRequest, item_id)
    if not req:
        raise _err(status.HTTP_404_NOT_FOUND, "Solicitação não encontrada.")
    if req.status != "aguardando":
        raise _err(status.HTTP_409_CONFLICT, "A solicitação já tem veículo definido.")
    vehicle = next((v for v in _reservable(db) if v.id == payload.vehicle_id), None)
    if not vehicle:
        raise _err(status.HTTP_422_UNPROCESSABLE_ENTITY, "Veículo indisponível para reserva.")
    if any(
        r.vehicle_id == vehicle.id for r in _busy(db, req.use_date, req.start_time, req.end_time, req.id)
    ):
        raise _err(status.HTTP_409_CONFLICT, "Veículo já reservado nesse horário.")
    req.vehicle_id, req.plate, req.status = vehicle.id, vehicle.plate, "definido"
    db.commit()
    db.refresh(req)
    return _item(db, req)


def _last_km(db: Session, vehicle_id: UUID) -> int | None:
    return db.scalar(
        select(func.max(VehicleRequest.km_in)).where(
            VehicleRequest.vehicle_id == vehicle_id, VehicleRequest.status == "devolvido"
        )
    )


@router.post("/{item_id}/pickup", response_model=VehicleRequestListItem)
def pickup(
    item_id: UUID,
    payload: PickupIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    req = _visible(db, item_id, user)
    if req.status != "definido":
        raise _err(status.HTTP_409_CONFLICT, "Esta solicitação não está aguardando retirada.")
    if db.scalar(
        select(func.count()).select_from(VehicleRequest).where(
            VehicleRequest.vehicle_id == req.vehicle_id, VehicleRequest.status == "em_uso"
        )
    ):
        raise _err(status.HTTP_409_CONFLICT, "O carro ainda não foi devolvido.")
    last = _last_km(db, req.vehicle_id)
    if last is not None and payload.km < last:
        raise _err(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"O KM de saída não pode ser menor que o último registro ({last}).",
        )
    req.km_out = payload.km
    req.pickup_at = datetime.combine(payload.date, payload.time)
    req.photos_pickup = payload.photos.model_dump()
    req.status = "em_uso"
    db.commit()
    db.refresh(req)
    return _item(db, req)


@router.post("/{item_id}/return", response_model=VehicleRequestListItem)
def return_vehicle(
    item_id: UUID,
    payload: ReturnIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    req = _visible(db, item_id, user)
    if req.status != "em_uso":
        raise _err(status.HTTP_409_CONFLICT, "Esta solicitação não está com o veículo em uso.")
    returned_at = datetime.combine(payload.date, payload.time)
    if returned_at < req.pickup_at:
        raise _err(status.HTTP_422_UNPROCESSABLE_ENTITY, "A devolução não pode ser anterior à retirada.")
    if payload.km < req.km_out:
        raise _err(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "O KM de entrada não pode ser menor que o KM de saída.",
        )
    req.km_in, req.return_at = payload.km, returned_at
    req.photos_return = payload.photos.model_dump()
    req.status = "devolvido"
    db.commit()
    db.refresh(req)
    return _item(db, req)


@router.delete(
    "/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_admin)],
)
def delete_item(item_id: UUID, db: Session = Depends(get_db)):
    req = db.get(VehicleRequest, item_id)
    if not req:
        raise _err(status.HTTP_404_NOT_FOUND, "Solicitação não encontrada.")
    db.delete(req)
    db.commit()
