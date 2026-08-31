/**
 * Helpers do Relatório por Veículo.
 * Porte fiel de src/utils/relatorioVeiculoHelpers.js (Base44).
 */

/** Cores dos módulos — idênticas ao Base44 (não remapear para tokens do tema). */
export const MODULE_COLORS: Record<string, string> = {
  Abastecimento: "#f59e0b",
  Manutenção: "#ef4444",
  Operacional: "#10b981",
};

/** Paleta de categorias de custo — idêntica ao Base44. */
export const CATEGORY_PALETTE = [
  "#3b82f6", "#f59e0b", "#ef4444", "#10b981", "#8b5cf6",
  "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16",
];

export interface VeiculoRow {
  id?: string;
  date?: string;
  plate?: string;
  vehicle_model?: string;
  supplier?: string;
  invoice_number?: string;
  total_value?: number;
  quantity?: number;
  unit?: string;
  km?: number;
  cost_type?: string;
  cost_name?: string;
  cost_group?: string;
  classification?: string;
  _type?: string;
  _category?: string;
}

export interface PlateAggregate {
  plate: string;
  model: string;
  category: string;
  fuel: number;
  maint: number;
  op: number;
  total: number;
  count: number;
  byCategory: Record<string, number>;
  byMonth: Record<string, { fuel: number; maint: number; op: number; total: number }>;
  records: VeiculoRow[];
}

export function getCostCategory(r: VeiculoRow): string {
  if (r._type === "Abastecimento") return r.cost_type || r.cost_name || "Outros";
  if (r._type === "Manutenção") return r.cost_type || r.cost_group || r.classification || "Outros";
  if (r._type === "Operacional") return r.cost_name || "Outros";
  return r.cost_type || r.cost_name || r.classification || "Outros";
}

export function getDescricao(r: VeiculoRow): string {
  return r.cost_name || r.cost_type || r.classification || r.cost_group || "—";
}

export function aggregateByPlate(filtered: VeiculoRow[], vehicles: any[] = []): PlateAggregate[] {
  const plateMap: Record<string, PlateAggregate> = {};

  for (const r of filtered) {
    const plate = r.plate || "Sem placa";
    if (!plateMap[plate]) {
      plateMap[plate] = {
        plate,
        model: r.vehicle_model || "",
        category: r._category || "Sem Categoria",
        fuel: 0, maint: 0, op: 0, total: 0, count: 0,
        byCategory: {}, byMonth: {}, records: [],
      };
    }
    const p = plateMap[plate];
    const val = Number(r.total_value || 0);
    p.total += val;
    p.count += 1;
    if (r._type === "Abastecimento") p.fuel += val;
    else if (r._type === "Manutenção") p.maint += val;
    else if (r._type === "Operacional") p.op += val;

    const cat = getCostCategory(r);
    p.byCategory[cat] = (p.byCategory[cat] || 0) + val;

    if (r.date) {
      const m = r.date.slice(0, 7);
      if (!p.byMonth[m]) p.byMonth[m] = { fuel: 0, maint: 0, op: 0, total: 0 };
      p.byMonth[m].total += val;
      if (r._type === "Abastecimento") p.byMonth[m].fuel += val;
      else if (r._type === "Manutenção") p.byMonth[m].maint += val;
      else p.byMonth[m].op += val;
    }
    p.records.push(r);
  }

  // Resolve modelo/categoria a partir da entidade Vehicle quando ausente.
  for (const v of vehicles) {
    if (!v.plate || !plateMap[v.plate]) continue;
    const p = plateMap[v.plate];
    if (!p.model && v.vehicle_model) p.model = v.vehicle_model;
    if ((!p.category || p.category === "Sem Categoria") && v.category_name) p.category = v.category_name;
  }

  return Object.values(plateMap).sort((a, b) => b.total - a.total);
}

export function buildMonthSeries(byMonth: PlateAggregate["byMonth"]) {
  return Object.entries(byMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => ({
      month: `${key.slice(5, 7)}/${key.slice(2, 4)}`,
      Abastecimento: v.fuel,
      Manutenção: v.maint,
      Operacional: v.op,
      Total: v.total,
    }));
}

export function buildFuelPriceSummary(fuelRecords: VeiculoRow[]) {
  const map: Record<string, { sum: number; qty: number; count: number }> = {};
  for (const r of fuelRecords) {
    if (r.unit !== "LT" || !r.quantity) continue;
    const ct = r.cost_type || r.cost_name || "Outros";
    if (!map[ct]) map[ct] = { sum: 0, qty: 0, count: 0 };
    map[ct].sum += Number(r.total_value || 0);
    map[ct].qty += Number(r.quantity || 0);
    map[ct].count += 1;
  }
  return Object.entries(map)
    .map(([fuelType, v]) => ({
      fuelType,
      avgPrice: v.qty > 0 ? v.sum / v.qty : 0,
      totalValue: v.sum,
      totalQty: v.qty,
      count: v.count,
    }))
    .sort((a, b) => b.totalValue - a.totalValue);
}

export function buildFleetMetrics(filtered: VeiculoRow[]) {
  const plates: Record<string, { minKm: number; maxKm: number; liters: number; cost: number }> = {};
  for (const r of filtered) {
    const plate = r.plate || "Sem placa";
    if (!plates[plate]) plates[plate] = { minKm: Infinity, maxKm: -Infinity, liters: 0, cost: 0 };
    if (r.km && r.km > 0) {
      plates[plate].minKm = Math.min(plates[plate].minKm, r.km);
      plates[plate].maxKm = Math.max(plates[plate].maxKm, r.km);
    }
    plates[plate].cost += Number(r.total_value || 0);
    if (r._type === "Abastecimento" && r.unit === "LT") {
      plates[plate].liters += Number(r.quantity || 0);
    }
  }

  let totalKmDriven = 0;
  let totalLiters = 0;
  let totalCost = 0;
  for (const p of Object.values(plates)) {
    const hasKmRange = p.minKm !== Infinity && p.maxKm !== -Infinity && p.maxKm > p.minKm;
    if (hasKmRange) {
      totalKmDriven += p.maxKm - p.minKm;
      totalLiters += p.liters;
    }
    totalCost += p.cost;
  }

  const vehicleCount = Object.keys(plates).length;
  return {
    vehicleCount,
    avgSpendPerVehicle: vehicleCount > 0 ? totalCost / vehicleCount : 0,
    avgConsumption: totalLiters > 0 ? totalKmDriven / totalLiters : 0,
    costPerKm: totalKmDriven > 0 ? totalCost / totalKmDriven : 0,
    totalKmDriven,
    totalLiters,
    totalCost,
  };
}

export function buildCategoryBreakdown(byCategory: Record<string, number>, total: number) {
  return Object.entries(byCategory)
    .map(([name, value]) => ({ name, value, pct: total > 0 ? (value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value);
}
