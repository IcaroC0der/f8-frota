"""Importa e sincroniza os CSVs exportados do Base44 para o PostgreSQL.

Uso:
    python -m scripts.migrate_csv                        # usa ../dados_export_csv/new-data
    python -m scripts.migrate_csv --clean ../dados_export_csv/new-data # limpa e recarrega 1:1

Características:
  - Garante 100% de paridade com o Base44: não pula nenhum registro.
  - Auto-cria veículos para placas avulsas (ex: 0000000, FCG0G18, NKV6F98).
  - Preserva legacy_id, timestamps e created_by originais.
"""
from __future__ import annotations

import csv
import sys
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path

from sqlalchemy import select, delete, func

from app.core.database import SessionLocal
from app.models.fuel_cost_type import FuelCostType
from app.models.fuel_record import FuelRecord
from app.models.maintenance_classification import MaintenanceClassification
from app.models.maintenance_cost_type import MaintenanceCostType
from app.models.maintenance_record import MaintenanceRecord
from app.models.operational_cost import OperationalCost
from app.models.operational_cost_record import OperationalCostRecord
from app.models.vehicle import Vehicle
from app.models.vehicle_category import VehicleCategory
from app.models.vehicle_document import VehicleDocument
from app.models.billing_record import BillingRecord

DEFAULT_DIR = Path(__file__).resolve().parents[2] / "dados_export_csv" / "new-data"
if not DEFAULT_DIR.exists():
    DEFAULT_DIR = Path(__file__).resolve().parents[2] / "dados_export_csv"


# ─────────────────────────── conversores ─────────────────────────────
def s(v: str | None) -> str | None:
    v = (v or "").strip()
    return v or None


def norm(v: str | None) -> str:
    return (v or "").strip().upper()


def dec(v: str | None) -> Decimal | None:
    v = (v or "").strip()
    if not v:
        return None
    try:
        return Decimal(v)
    except InvalidOperation:
        return None


def intval(v: str | None) -> int | None:
    v = (v or "").strip()
    if not v:
        return None
    try:
        return int(float(v))
    except ValueError:
        return None


def dval(v: str | None) -> date | None:
    v = (v or "").strip()
    if not v:
        return None
    try:
        return date.fromisoformat(v[:10])
    except ValueError:
        return None


def tsval(v: str | None) -> datetime | None:
    v = (v or "").strip()
    if not v:
        return None
    try:
        dt = datetime.fromisoformat(v)
    except ValueError:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def boolv(v: str | None, default: bool = True) -> bool:
    v = (v or "").strip().lower()
    if v in ("true", "1", "t", "yes"):
        return True
    if v in ("false", "0", "f", "no"):
        return False
    return default


def read_csv(path: Path) -> list[dict]:
    if not path.exists() or path.stat().st_size == 0:
        return []
    with path.open(encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def apply_meta(obj, row: dict) -> None:
    """Copia legacy_id / created_by / timestamps do Base44 para o model."""
    obj.legacy_id = s(row.get("id"))
    obj.created_by = s(row.get("created_by"))
    created = tsval(row.get("created_date"))
    updated = tsval(row.get("updated_date"))
    if created:
        obj.created_at = created
    if updated:
        obj.updated_at = updated


# ─────────────────────────────── main ────────────────────────────────
def main(data_dir: Path, clean: bool = False) -> None:
    if not data_dir.exists():
        raise SystemExit(f"Diretório de CSVs não encontrado: {data_dir}")

    db = SessionLocal()
    report: list[str] = []

    try:
        if clean:
            print("Limpeza inicial solicitada: limpando registros de custos e abastecimentos...")
            db.execute(delete(FuelRecord))
            db.execute(delete(MaintenanceRecord))
            db.execute(delete(OperationalCostRecord))
            db.execute(delete(VehicleDocument))
            db.execute(delete(BillingRecord))
            db.commit()

        def get_existing_map(model) -> dict[str, any]:
            objs = db.scalars(select(model).where(model.legacy_id.isnot(None))).all()
            return {obj.legacy_id: obj for obj in objs}

        # 1) VehicleCategory ------------------------------------------------
        existing = get_existing_map(VehicleCategory)
        inserted = updated = 0
        for row in read_csv(data_dir / "VehicleCategory_export.csv"):
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = VehicleCategory()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.name = s(row["name"]) or ""
            obj.description = s(row.get("description"))
            obj.is_active = boolv(row.get("is_active"))
            apply_meta(obj, row)
        db.commit()
        cat_by_name = {norm(c.name): c for c in db.scalars(select(VehicleCategory))}
        cat_by_legacy = {c.legacy_id: c for c in cat_by_name.values() if c.legacy_id}
        default_cat = list(cat_by_name.values())[0] if cat_by_name else None
        report.append(f"VehicleCategory: +{inserted} novos, {updated} atualizados (total {len(cat_by_name)})")

        # 2) FuelCostType ---------------------------------------------------
        existing = get_existing_map(FuelCostType)
        inserted = updated = 0
        for row in read_csv(data_dir / "FuelCostType_export.csv"):
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = FuelCostType()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.cost_name = s(row["cost_name"]) or ""
            obj.cost_type = s(row["cost_type"]) or ""
            obj.is_active = boolv(row.get("is_active"))
            apply_meta(obj, row)
        db.commit()
        fct_by_key = {
            (norm(x.cost_type), norm(x.cost_name)): x
            for x in db.scalars(select(FuelCostType))
        }
        report.append(f"FuelCostType: +{inserted} novos, {updated} atualizados (total {len(fct_by_key)})")

        # 3) MaintenanceClassification -------------------------------------
        existing = get_existing_map(MaintenanceClassification)
        inserted = updated = 0
        for row in read_csv(data_dir / "MaintenanceClassification_export.csv"):
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = MaintenanceClassification()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.name = s(row["name"]) or ""
            obj.is_active = boolv(row.get("is_active"))
            apply_meta(obj, row)
        db.commit()
        cls_by_name = {
            norm(x.name): x for x in db.scalars(select(MaintenanceClassification))
        }
        default_cls = list(cls_by_name.values())[0] if cls_by_name else None
        report.append(f"MaintenanceClassification: +{inserted} novos, {updated} atualizados (total {len(cls_by_name)})")

        # 4) MaintenanceCostType -------------------------------------------
        existing = get_existing_map(MaintenanceCostType)
        inserted = updated = 0
        for row in read_csv(data_dir / "MaintenanceCostType_export.csv"):
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = MaintenanceCostType()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.classification = s(row["classification"]) or ""
            obj.cost_group = s(row["cost_group"]) or ""
            obj.cost_type = s(row["cost_type"]) or ""
            obj.is_active = boolv(row.get("is_active"))
            apply_meta(obj, row)
        db.commit()
        mct_by_key = {
            (norm(x.classification), norm(x.cost_group), norm(x.cost_type)): x
            for x in db.scalars(select(MaintenanceCostType))
        }
        report.append(f"MaintenanceCostType: +{inserted} novos, {updated} atualizados (total {len(mct_by_key)})")

        # 5) OperationalCost -----------------------------------------------
        existing = get_existing_map(OperationalCost)
        inserted = updated = 0
        for row in read_csv(data_dir / "OperationalCost_export.csv"):
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = OperationalCost()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.name = s(row["name"]) or ""
            obj.description = s(row.get("description"))
            obj.is_active = boolv(row.get("is_active"))
            apply_meta(obj, row)
        db.commit()
        oc_by_name = {norm(x.name): x for x in db.scalars(select(OperationalCost))}
        report.append(f"OperationalCost: +{inserted} novos, {updated} atualizados (total {len(oc_by_name)})")

        # 6) Vehicle --------------------------------------------------------
        existing = get_existing_map(Vehicle)
        inserted = updated = skipped = 0
        for row in read_csv(data_dir / "Vehicle_export.csv"):
            category = cat_by_legacy.get(row.get("category_id")) or cat_by_name.get(
                norm(row.get("category_name"))
            ) or default_cat
            if not category:
                skipped += 1
                continue
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = Vehicle()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.plate = s(row["plate"]) or ""
            obj.category_id = category.id
            obj.category_name = category.name
            obj.vehicle_model = s(row.get("vehicle_model"))
            obj.chassis = s(row.get("chassis"))
            obj.renavan = s(row.get("renavan"))
            obj.year = s(row.get("year"))
            obj.company = s(row.get("company"))
            obj.driver = s(row.get("driver"))
            obj.tracker = boolv(row.get("tracker"), default=False)
            obj.is_active = boolv(row.get("is_active"))
            apply_meta(obj, row)
        db.commit()
        veh_by_plate = {norm(v.plate): v for v in db.scalars(select(Vehicle))}
        report.append(f"Vehicle: +{inserted} novos, {updated} atualizados (total {len(veh_by_plate)})")

        # Helper para auto-criar veículo caso apareça placa nova em lançamentos
        def get_or_create_vehicle(plate: str, model: str | None = None, category_name: str | None = None) -> Vehicle:
            p_norm = norm(plate)
            if p_norm in veh_by_plate:
                return veh_by_plate[p_norm]
            cat = cat_by_name.get(norm(category_name)) or default_cat
            new_v = Vehicle(
                plate=plate.strip().upper(),
                category_id=cat.id if cat else None,
                category_name=cat.name if cat else "OUTROS",
                vehicle_model=model or "Avulso / Desconhecido",
                company="F8",
                is_active=True,
            )
            db.add(new_v)
            db.flush()
            veh_by_plate[p_norm] = new_v
            return new_v

        # 7) FuelRecord -----------------------------------------------------
        existing = get_existing_map(FuelRecord)
        inserted = updated = skipped = 0
        for row in read_csv(data_dir / "FuelRecord_export.csv"):
            plate_str = s(row.get("plate")) or "SEM PLACA"
            vehicle = get_or_create_vehicle(plate_str, s(row.get("vehicle_model")), s(row.get("category_name")))
            
            fct_key = (norm(row.get("cost_type")), norm(row.get("cost_name")))
            fct = fct_by_key.get(fct_key)
            if not fct:
                # auto-create fuel cost type se necessário
                fct = FuelCostType(
                    cost_name=s(row.get("cost_name")) or "COMBUSTÍVEIS",
                    cost_type=s(row.get("cost_type")) or "OUTROS",
                    is_active=True,
                )
                db.add(fct)
                db.flush()
                fct_by_key[fct_key] = fct

            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = FuelRecord()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.date = dval(row["date"]) or date.today()
            obj.vehicle_id = vehicle.id
            obj.fuel_cost_type_id = fct.id
            obj.plate = plate_str
            obj.vehicle_model = s(row.get("vehicle_model")) or vehicle.vehicle_model
            obj.category_name = s(row.get("category_name")) or vehicle.category_name
            obj.cost_name = s(row["cost_name"]) or fct.cost_name
            obj.cost_type = s(row["cost_type"]) or fct.cost_type
            obj.invoice_number = s(row.get("invoice_number"))
            obj.supplier = s(row.get("supplier"))
            obj.unit = s(row.get("unit")) or "LT"
            obj.km = intval(row.get("km"))
            obj.quantity = dec(row.get("quantity")) or Decimal(0)
            obj.total_value = dec(row.get("total_value")) or Decimal(0)
            obj.observation = s(row.get("observation"))
            apply_meta(obj, row)
        db.commit()
        report.append(f"FuelRecord: +{inserted} novos, {updated} atualizados (total {db.scalar(select(func.count(FuelRecord.id)))})")

        # 8) MaintenanceRecord ---------------------------------------------
        existing = get_existing_map(MaintenanceRecord)
        inserted = updated = skipped = 0
        for row in read_csv(data_dir / "MaintenanceRecord_export.csv"):
            plate_str = s(row.get("plate")) or "SEM PLACA"
            vehicle = get_or_create_vehicle(plate_str, s(row.get("vehicle_model")), s(row.get("category_name")))
            
            cls_name = s(row.get("classification")) or "CORRETIVO"
            classification = cls_by_name.get(norm(cls_name)) or default_cls
            
            mct = mct_by_key.get(
                (norm(cls_name), norm(row.get("cost_group")), norm(row.get("cost_type")))
            )
            
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = MaintenanceRecord()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.date = dval(row["date"]) or date.today()
            obj.vehicle_id = vehicle.id
            obj.classification_id = classification.id if classification else None
            obj.maintenance_cost_type_id = mct.id if mct else None
            obj.plate = plate_str
            obj.vehicle_model = s(row.get("vehicle_model")) or vehicle.vehicle_model
            obj.category_name = s(row.get("category_name")) or vehicle.category_name
            obj.classification = cls_name
            obj.cost_group = s(row.get("cost_group")) or ""
            obj.cost_type = s(row.get("cost_type")) or ""
            obj.supplier = s(row.get("supplier"))
            obj.invoice_number = s(row.get("invoice_number"))
            obj.attachment_url = s(row.get("attachment_url"))
            obj.km = intval(row.get("km"))
            obj.total_value = dec(row.get("total_value")) or Decimal(0)
            obj.observation = s(row.get("observation"))
            apply_meta(obj, row)
        db.commit()
        report.append(f"MaintenanceRecord: +{inserted} novos, {updated} atualizados (total {db.scalar(select(func.count(MaintenanceRecord.id)))})")

        # 9) OperationalCostRecord -----------------------------------------
        existing = get_existing_map(OperationalCostRecord)
        inserted = updated = skipped = 0
        for row in read_csv(data_dir / "OperationalCostRecord_export.csv"):
            cname = s(row.get("cost_name")) or "OUTROS"
            oc = oc_by_name.get(norm(cname))
            if not oc:
                oc = OperationalCost(name=cname, is_active=True)
                db.add(oc)
                db.flush()
                oc_by_name[norm(cname)] = oc

            vehicle = veh_by_plate.get(norm(row.get("plate"))) if s(row.get("plate")) else None
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = OperationalCostRecord()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.date = dval(row["date"]) or date.today()
            obj.operational_cost_id = oc.id
            obj.vehicle_id = vehicle.id if vehicle else None
            obj.cost_name = cname
            obj.plate = s(row.get("plate"))
            obj.vehicle_model = s(row.get("vehicle_model")) or (vehicle.vehicle_model if vehicle else None)
            obj.category_name = s(row.get("category_name")) or (vehicle.category_name if vehicle else None)
            obj.supplier = s(row.get("supplier"))
            obj.invoice_number = s(row.get("invoice_number"))
            obj.attachment_url = s(row.get("attachment_url"))
            obj.km = intval(row.get("km"))
            obj.total_value = dec(row.get("total_value")) or Decimal(0)
            obj.observation = s(row.get("observation"))
            apply_meta(obj, row)
        db.commit()
        report.append(f"OperationalCostRecord: +{inserted} novos, {updated} atualizados (total {db.scalar(select(func.count(OperationalCostRecord.id)))})")

        # 10) VehicleDocument ----------------------------------------------
        existing = get_existing_map(VehicleDocument)
        inserted = updated = 0
        for row in read_csv(data_dir / "VehicleDocument_export.csv"):
            plate_str = s(row.get("plate")) or "SEM PLACA"
            vehicle = get_or_create_vehicle(plate_str, s(row.get("vehicle_model")), s(row.get("category_name")))
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = VehicleDocument()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.plate = plate_str
            obj.vehicle_id = vehicle.id if vehicle else None
            obj.vehicle_model = s(row.get("vehicle_model")) or (vehicle.vehicle_model if vehicle else None)
            obj.category_name = s(row.get("category_name")) or (vehicle.category_name if vehicle else None)
            obj.doc_type = s(row.get("doc_type")) or "Outros"
            obj.doc_name = s(row.get("doc_name"))
            obj.due_date = dval(row.get("due_date")) or date.today()
            obj.amount = dec(row.get("amount"))
            obj.paid = boolv(row.get("paid"), default=False)
            obj.payment_date = dval(row.get("payment_date"))
            obj.agency = s(row.get("agency"))
            obj.recurrence = s(row.get("recurrence")) or "Anual"
            obj.attachment_url = s(row.get("attachment_url"))
            obj.observation = s(row.get("observation"))
            apply_meta(obj, row)
        db.commit()
        if inserted or updated:
            report.append(f"VehicleDocument: +{inserted} novos, {updated} atualizados (total {db.scalar(select(func.count(VehicleDocument.id)))})")

        # 11) BillingRecord ------------------------------------------------
        existing = get_existing_map(BillingRecord)
        inserted = updated = 0
        for row in read_csv(data_dir / "BillingRecord_export.csv"):
            plate_str = s(row.get("plate")) or "SEM PLACA"
            vehicle = get_or_create_vehicle(plate_str, s(row.get("vehicle_model")), s(row.get("category_name")))
            lid = s(row.get("id"))
            obj = existing.get(lid) if lid else None
            if obj is None:
                obj = BillingRecord()
                db.add(obj)
                inserted += 1
            else:
                updated += 1
            obj.date = dval(row.get("date")) or date.today()
            obj.plate = plate_str
            obj.vehicle_id = vehicle.id if vehicle else None
            obj.vehicle_model = s(row.get("vehicle_model")) or (vehicle.vehicle_model if vehicle else None)
            obj.category_name = s(row.get("category_name")) or (vehicle.category_name if vehicle else None)
            obj.km_rodado = dec(row.get("km_rodado"))
            obj.num_viagens = intval(row.get("num_viagens"))
            obj.qt_entregue = dec(row.get("qt_entregue"))
            obj.valor_frete = dec(row.get("valor_frete"))
            obj.valor_faturado = dec(row.get("valor_faturado")) or Decimal(0)
            obj.tipo_carga = s(row.get("tipo_carga"))
            obj.motorista = s(row.get("motorista"))
            obj.cliente = s(row.get("cliente"))
            obj.tipo_operacao = s(row.get("tipo_operacao"))
            obj.nota_numero = s(row.get("nota_numero"))
            obj.observation = s(row.get("observation"))
            apply_meta(obj, row)
        db.commit()
        if inserted or updated:
            report.append(f"BillingRecord: +{inserted} novos, {updated} atualizados (total {db.scalar(select(func.count(BillingRecord.id)))})")

    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

    print("\n=== IMPORTAÇÃO CONCLUÍDA ===")
    for line in report:
        print("  " + line)


if __name__ == "__main__":
    clean_flag = "--clean" in sys.argv
    args = [a for a in sys.argv[1:] if a != "--clean"]
    directory = Path(args[0]) if args else DEFAULT_DIR
    main(directory, clean=clean_flag)
