from __future__ import annotations

from datetime import date

from sqlalchemy import Boolean, Date, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, Base44Mixin


class Driver(Base44Mixin, Base):
    __tablename__ = "driver"

    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    cnh_number: Mapped[str | None] = mapped_column(String(30), nullable=True)
    cnh_category: Mapped[str | None] = mapped_column(String(5), nullable=True)
    cnh_expiry: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    observation: Mapped[str | None] = mapped_column(String, nullable=True)
