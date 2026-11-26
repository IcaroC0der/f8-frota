<script setup lang="ts">
/**
 * Relatório de Combustível por Veículo.
 * Porte fiel de src/components/relatorio/CombustivelReport.jsx (Base44).
 */
import { computed, onMounted, ref } from "vue";
import { Fuel, Filter, X, ChevronDown, ChevronRight, Truck, Download } from "lucide-vue-next";
import { Doughnut, Bar } from "vue-chartjs";
import { fuelRecords, vehicles, type FuelRecord, type Vehicle } from "@/services/api";
import { formatBRL, formatDate, currentMonthRange } from "@/lib/utils";
import Spinner from "@/components/ui/Spinner.vue";
import { exportCombustivelPDF } from "@/lib/exportCombustivel";

/** Cores por combustível — idênticas ao Base44 (não remapear). */
const FUEL_COLORS: Record<string, string> = {
  DIESEL: "#0ea5e9",
  GASOLINA: "#22c55e",
  ETANOL: "#84cc16",
  ARLA: "#a855f7",
};
const FALLBACK_PALETTE = ["#0ea5e9", "#22c55e", "#84cc16", "#a855f7", "#f59e0b", "#ef4444", "#14b8a6", "#f97316"];

const fmtL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v || 0);
const fmtPrice = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(v || 0);

const pricePerLiter = (r: any) => (r.unit === "LT" && r.quantity > 0 ? Number(r.total_value || 0) / Number(r.quantity) : 0);

interface FuelBucket { sum: number; qty: number; count: number }
interface PlateGroup {
  plate: string; model: string; category: string;
  records: FuelRecord[]; total: number; liters: number; count: number;
  byFuel: Record<string, FuelBucket>;
  bySupplier: Record<string, FuelBucket>;
  byMonth: Record<string, FuelBucket>;
}

const loading = ref(true);
const records = ref<any[]>([]);
const vehicleList = ref<Vehicle[]>([]);

// Visão padrão: mês corrente ("Limpar" volta para todo o período).
const filters = ref({ dateFrom: currentMonthRange().from, dateTo: currentMonthRange().to, costType: "Todos", supplier: "Todos", plates: [] as string[] });
const search = ref("");
const expanded = ref(new Set<string>());
const showFilters = ref(true);

onMounted(async () => {
  try {
    const [f, v] = await Promise.all([
      fuelRecords.list({ limit: 5000 }),
      vehicles.list({ limit: 1000 }),
    ]);
    records.value = f;
    vehicleList.value = v;
  } finally {
    loading.value = false;
  }
});

const plateVehicleMap = computed(() => {
  const map: Record<string, { category: string; model: string }> = {};
  for (const v of vehicleList.value) {
    if (v.plate) map[v.plate] = { category: v.category_name || "", model: v.vehicle_model || "" };
  }
  return map;
});

const filterOptions = computed(() => ({
  costTypes: ["Todos", ...new Set(records.value.map((r) => r.cost_type).filter(Boolean))].sort() as string[],
  suppliers: ["Todos", ...new Set(records.value.map((r) => r.supplier).filter(Boolean))].sort() as string[],
  plates: [...new Set(records.value.map((r) => r.plate).filter(Boolean))].sort() as string[],
}));

const filtered = computed(() =>
  records.value.filter((r) => {
    const f = filters.value;
    if (f.dateFrom && (r.date ?? "") < f.dateFrom) return false;
    if (f.dateTo && (r.date ?? "") > f.dateTo) return false;
    if (f.costType !== "Todos" && r.cost_type !== f.costType) return false;
    if (f.supplier !== "Todos" && r.supplier !== f.supplier) return false;
    if (f.plates.length > 0 && !f.plates.includes(r.plate ?? "")) return false;
    return true;
  }),
);

const byPlate = computed<PlateGroup[]>(() => {
  const map: Record<string, PlateGroup> = {};
  for (const r of filtered.value) {
    const key = r.plate || "Sem Placa";
    if (!map[key]) {
      map[key] = {
        plate: key,
        model: r.vehicle_model || plateVehicleMap.value[key]?.model || "",
        category: r.category_name || plateVehicleMap.value[key]?.category || "Sem Categoria",
        records: [], total: 0, liters: 0, count: 0,
        byFuel: {}, bySupplier: {}, byMonth: {},
      };
    }
    const p = map[key];
    const val = Number(r.total_value || 0);
    const qty = Number(r.quantity || 0);
    p.records.push(r);
    p.total += val;
    p.count += 1;
    if (r.unit === "LT") p.liters += qty;

    const ft = r.cost_type || "Outros";
    if (!p.byFuel[ft]) p.byFuel[ft] = { sum: 0, qty: 0, count: 0 };
    p.byFuel[ft].sum += val;
    if (r.unit === "LT") p.byFuel[ft].qty += qty;
    p.byFuel[ft].count += 1;

    const sup = r.supplier || "Sem Fornecedor";
    if (!p.bySupplier[sup]) p.bySupplier[sup] = { sum: 0, qty: 0, count: 0 };
    p.bySupplier[sup].sum += val;
    if (r.unit === "LT") p.bySupplier[sup].qty += qty;
    p.bySupplier[sup].count += 1;

    if (r.date) {
      const m = r.date.slice(0, 7);
      if (!p.byMonth[m]) p.byMonth[m] = { sum: 0, qty: 0, count: 0 };
      p.byMonth[m].sum += val;
      if (r.unit === "LT") p.byMonth[m].qty += qty;
      p.byMonth[m].count += 1;
    }
  }
  return Object.values(map).sort((a, b) => b.total - a.total);
});

const fleetTotal = computed(() => byPlate.value.reduce((s, p) => s + p.total, 0));
const fleetLiters = computed(() => byPlate.value.reduce((s, p) => s + p.liters, 0));
const totals = computed(() => ({
  count: filtered.value.length,
  vehicles: byPlate.value.length,
  liters: fleetLiters.value,
  avgPrice: fleetLiters.value > 0 ? fleetTotal.value / fleetLiters.value : 0,
  avgPerVehicle: byPlate.value.length ? fleetTotal.value / byPlate.value.length : 0,
}));

const fuelData = computed(() => {
  const map: Record<string, number> = {};
  for (const r of filtered.value) {
    const ft = r.cost_type || "Outros";
    map[ft] = (map[ft] || 0) + Number(r.total_value || 0);
  }
  return Object.entries(map).map(([name, value]) => ({ name, value }));
});

const litersData = computed(() => {
  const map: Record<string, number> = {};
  for (const r of filtered.value) {
    if (r.unit !== "LT") continue;
    const ft = r.cost_type || "Outros";
    map[ft] = (map[ft] || 0) + Number(r.quantity || 0);
  }
  return Object.entries(map).map(([name, value]) => ({ name, value }));
});

/** Preço médio mensal por combustível (média ponderada por volume). */
const monthlyAvg = computed(() => {
  const map: Record<string, Record<string, { sum: number; qty: number }>> = {};
  for (const r of filtered.value) {
    if (r.unit !== "LT" || !r.quantity || !r.date) continue;
    const m = r.date.slice(0, 7);
    if (!map[m]) map[m] = {};
    const ft = r.cost_type || "Outros";
    if (!map[m][ft]) map[m][ft] = { sum: 0, qty: 0 };
    map[m][ft].sum += Number(r.total_value || 0);
    map[m][ft].qty += Number(r.quantity || 0);
  }
  const months = Object.keys(map).sort();
  const fuelTypes = [...new Set(months.flatMap((m) => Object.keys(map[m])))].sort();
  return {
    months,
    fuelTypes,
    rows: fuelTypes.map((ft) => {
      const monthsCells: Record<string, { avg: number; sum: number; qty: number } | null> = {};
      let sumAll = 0, qtyAll = 0;
      for (const m of months) {
        const v = map[m][ft];
        if (v) {
          monthsCells[m] = { avg: v.qty > 0 ? v.sum / v.qty : 0, sum: v.sum, qty: v.qty };
          sumAll += v.sum; qtyAll += v.qty;
        } else {
          monthsCells[m] = null;
        }
      }
      return {
        fuelType: ft,
        months: monthsCells,
        avg: qtyAll > 0 ? sumAll / qtyAll : 0,
        totalValue: sumAll,
        totalQty: qtyAll,
      };
    }),
  };
});

const searched = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return byPlate.value;
  return byPlate.value.filter(
    (p) => p.plate.toLowerCase().includes(q) || p.model.toLowerCase().includes(q) || p.category.toLowerCase().includes(q),
  );
});

const colorFor = (name: string, i: number) => FUEL_COLORS[name] || FALLBACK_PALETTE[i % FALLBACK_PALETTE.length];

const fuelChart = computed(() => ({
  labels: fuelData.value.map((d) => d.name),
  datasets: [{
    data: fuelData.value.map((d) => d.value),
    backgroundColor: fuelData.value.map((d, i) => colorFor(d.name, i)),
    borderWidth: 0,
  }],
}));
const donutOptions = {
  responsive: true, maintainAspectRatio: false, cutout: "62%",
  plugins: {
    legend: { display: true, position: "bottom" as const, labels: { boxWidth: 12, font: { size: 12 } } },
    datalabels: { display: false },
    tooltip: { callbacks: { label: (c: any) => `${c.label}: ${formatBRL(c.parsed)}` } },
  },
};

const litersChart = computed(() => ({
  labels: litersData.value.map((d) => d.name),
  datasets: [{
    data: litersData.value.map((d) => d.value),
    backgroundColor: litersData.value.map((d, i) => colorFor(d.name, i)),
    borderRadius: 6,
  }],
}));
const litersOptions = {
  responsive: true, maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    datalabels: { display: false },
    tooltip: { callbacks: { label: (c: any) => `${fmtL(c.parsed.y)} L` } },
  },
  scales: {
    x: { grid: { display: false }, ticks: { font: { size: 11 } } },
    y: { grid: { color: "rgba(148,163,184,0.15)" }, ticks: { font: { size: 11 } } },
  },
};

function toggle(plate: string) {
  const n = new Set(expanded.value);
  if (n.has(plate)) n.delete(plate); else n.add(plate);
  expanded.value = n;
}
function togglePlate(plate: string) {
  const f = filters.value;
  f.plates = f.plates.includes(plate) ? f.plates.filter((p) => p !== plate) : [...f.plates, plate];
}
function clearFilters() {
  filters.value = { dateFrom: "", dateTo: "", costType: "Todos", supplier: "Todos", plates: [] };
}
const hasActive = computed(() => {
  const f = filters.value;
  return !!f.dateFrom || !!f.dateTo || f.costType !== "Todos" || f.supplier !== "Todos" || f.plates.length > 0;
});

const sortedFuel = (obj: Record<string, FuelBucket>) => Object.entries(obj).sort((a, b) => b[1].sum - a[1].sum);
const sortedRecords = (rs: any[]) => [...rs].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
const avgPriceOf = (p: PlateGroup) => (p.liters > 0 ? p.total / p.liters : 0);
const monthLabel = (m: string) => `${m.slice(5, 7)}/${m.slice(2, 4)}`;

function handleExportPDF() {
  exportCombustivelPDF({
    byPlate: searched.value,
    totals: totals.value,
    fuelData: fuelData.value,
    litersData: litersData.value,
    monthlyAvg: monthlyAvg.value,
    filters: filters.value,
    fleetTotal: fleetTotal.value,
    fleetLiters: fleetLiters.value,
  });
}
</script>

<template>
  <div v-if="loading" class="flex h-64 items-center justify-center"><Spinner /></div>

  <div v-else class="space-y-5">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-500 shadow-lg shadow-emerald-500/25">
          <Fuel class="h-5 w-5 text-white" />
        </div>
        <div>
          <h1 class="text-xl font-extrabold tracking-tight text-foreground">Relatório de Combustível por Veículo</h1>
          <p class="mt-0.5 text-xs uppercase tracking-widest text-muted-foreground">Consumo, preço médio e detalhamento por abastecimento</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button v-if="hasActive" class="flex items-center gap-1.5 rounded-lg bg-warning/15 px-3 py-2 text-xs font-semibold text-warning transition-colors hover:bg-warning/25" @click="clearFilters">
          <X class="h-3.5 w-3.5" /> Limpar filtros
        </button>
        <button
          class="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors"
          :class="showFilters ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-border bg-card text-muted-foreground hover:border-emerald-300'"
          @click="showFilters = !showFilters"
        >
          <Filter class="h-3.5 w-3.5" /> Filtros
          <span v-if="hasActive" class="h-2 w-2 rounded-full bg-amber-400" />
        </button>
        <button
          class="flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:shadow-lg disabled:opacity-50"
          :disabled="searched.length === 0" @click="handleExportPDF"
        >
          <Download class="h-3.5 w-3.5" /> PDF
        </button>
      </div>
    </div>

    <!-- Filtros -->
    <div v-if="showFilters" class="a-in grid grid-cols-1 gap-3 rounded-2xl border bg-card p-4 shadow-sm md:grid-cols-2 lg:grid-cols-5">
      <div>
        <label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">De</label>
        <input v-model="filters.dateFrom" type="date" class="ui-input mt-1 text-xs" />
      </div>
      <div>
        <label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Até</label>
        <input v-model="filters.dateTo" type="date" class="ui-input mt-1 text-xs" />
      </div>
      <div>
        <label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Combustível</label>
        <select v-model="filters.costType" class="ui-input mt-1 text-xs">
          <option v-for="c in filterOptions.costTypes" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>
      <div>
        <label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Fornecedor</label>
        <select v-model="filters.supplier" class="ui-input mt-1 text-xs">
          <option v-for="s in filterOptions.suppliers" :key="s" :value="s">{{ s }}</option>
        </select>
      </div>
      <div>
        <label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Buscar</label>
        <input v-model="search" type="text" placeholder="Placa/modelo..." class="ui-input mt-1 text-xs" />
      </div>
      <div v-if="filterOptions.plates.length > 0" class="lg:col-span-5">
        <label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Placas</label>
        <div class="scrollbar-brand mt-1 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
          <button
            v-for="p in filterOptions.plates" :key="p"
            class="rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
            :class="filters.plates.includes(p) ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-border bg-muted/50 text-muted-foreground hover:border-emerald-300'"
            @click="togglePlate(p)"
          >
            {{ p }}
          </button>
        </div>
      </div>
    </div>

    <!-- KPIs -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="rounded-2xl border bg-card p-4 shadow-sm">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-md">
            <Fuel class="h-5 w-5 text-white" />
          </div>
          <div class="min-w-0">
            <p class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total Combustível</p>
            <p class="truncate text-lg font-extrabold leading-tight text-foreground">{{ formatBRL(fleetTotal) }}</p>
          </div>
        </div>
      </div>
      <div class="rounded-2xl border bg-card p-4 shadow-sm">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-cyan-500 shadow-md">
            <Fuel class="h-5 w-5 text-white" />
          </div>
          <div class="min-w-0">
            <p class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total Litros</p>
            <p class="truncate text-lg font-extrabold leading-tight text-foreground">{{ fmtL(fleetLiters) }} L</p>
          </div>
        </div>
      </div>
      <div class="rounded-2xl border bg-card p-4 shadow-sm">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 shadow-md">
            <Fuel class="h-5 w-5 text-white" />
          </div>
          <div class="min-w-0">
            <p class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Preço Médio R$/L</p>
            <p class="truncate text-lg font-extrabold leading-tight text-foreground">{{ fmtPrice(totals.avgPrice) }}</p>
            <p class="text-[11px] text-muted-foreground">{{ totals.count }} abastecimentos</p>
          </div>
        </div>
      </div>
      <div class="rounded-2xl border bg-card p-4 shadow-sm">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 shadow-md">
            <Truck class="h-5 w-5 text-white" />
          </div>
          <div class="min-w-0">
            <p class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Veículos</p>
            <p class="truncate text-lg font-extrabold leading-tight text-foreground">{{ totals.vehicles }}</p>
            <p class="text-[11px] text-muted-foreground">Média {{ formatBRL(totals.avgPerVehicle) }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Distribuição + volume -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div v-if="fuelData.length > 0" class="rounded-2xl border bg-card p-4 shadow-sm">
        <h3 class="mb-3 text-sm font-bold text-foreground">Distribuição de Custos por Combustível</h3>
        <div class="h-56"><Doughnut :data="fuelChart" :options="donutOptions" /></div>
      </div>
      <div v-if="litersData.length > 0" class="rounded-2xl border bg-card p-4 shadow-sm">
        <h3 class="mb-3 text-sm font-bold text-foreground">Volume por Combustível (Litros)</h3>
        <div class="h-56"><Bar :data="litersChart" :options="litersOptions" /></div>
      </div>
    </div>

    <!-- Preço Médio Mensal por Combustível -->
    <div v-if="monthlyAvg.rows.length > 0" class="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div class="border-b px-4 py-3">
        <h3 class="text-sm font-bold text-foreground">Preço Médio Mensal por Combustível (R$/L)</h3>
        <p class="mt-0.5 text-[11px] text-muted-foreground">
          Média ponderada por volume abastecido · {{ monthlyAvg.months.length }} mês(es)
        </p>
      </div>
      <div class="scrollbar-brand overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b bg-muted/50">
            <tr class="text-[11px] uppercase tracking-wider text-muted-foreground">
              <th class="sticky left-0 bg-muted/50 px-3 py-2 text-left">Combustível</th>
              <th v-for="m in monthlyAvg.months" :key="m" class="px-3 py-2 text-right">{{ monthLabel(m) }}</th>
              <th class="bg-emerald-50 px-3 py-2 text-right dark:bg-emerald-500/10">Média Geral</th>
              <th class="px-3 py-2 text-right">Total (R$)</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in monthlyAvg.rows" :key="row.fuelType" class="border-b transition-colors hover:bg-muted/40">
              <td class="sticky left-0 bg-card px-3 py-2 font-bold text-foreground">
                <span class="flex items-center gap-1.5">
                  <span class="h-2.5 w-2.5 rounded-full" :style="{ background: FUEL_COLORS[row.fuelType] || '#94a3b8' }" />
                  {{ row.fuelType }}
                </span>
              </td>
              <td v-for="m in monthlyAvg.months" :key="m" class="px-3 py-2 text-right text-xs text-muted-foreground">
                {{ row.months[m] ? fmtPrice(row.months[m]!.avg) : "—" }}
              </td>
              <td class="bg-emerald-50/50 px-3 py-2 text-right font-bold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                {{ fmtPrice(row.avg) }}
              </td>
              <td class="px-3 py-2 text-right font-semibold text-foreground">{{ formatBRL(row.totalValue) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Detalhamento por veículo -->
    <div v-if="searched.length === 0" class="rounded-2xl border bg-card p-12 text-center shadow-sm">
      <Truck class="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
      <p class="text-sm text-muted-foreground">Nenhum abastecimento encontrado com os filtros aplicados.</p>
    </div>

    <div v-else class="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div class="border-b px-4 py-3">
        <h3 class="text-sm font-bold text-foreground">Detalhamento por Veículo</h3>
        <p class="mt-0.5 text-[11px] text-muted-foreground">{{ searched.length }} veículo(s) · Expanda para ver análise completa</p>
      </div>
      <div class="scrollbar-brand overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b bg-muted/50">
            <tr class="text-[11px] uppercase tracking-wider text-muted-foreground">
              <th class="w-8 px-3 py-2 text-left"></th>
              <th class="px-3 py-2 text-left">Placa</th>
              <th class="px-3 py-2 text-left">Modelo</th>
              <th class="px-3 py-2 text-left">Categoria</th>
              <th class="px-3 py-2 text-right">Abastec.</th>
              <th class="px-3 py-2 text-right">Litros</th>
              <th class="px-3 py-2 text-right">Preço Médio R$/L</th>
              <th class="px-3 py-2 text-right">Total</th>
              <th class="px-3 py-2 text-right">% Frota</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="p in searched" :key="p.plate">
              <tr class="border-b transition-colors hover:bg-muted/40">
                <td class="px-3 py-2">
                  <button class="text-muted-foreground transition-colors hover:text-emerald-500" @click="toggle(p.plate)">
                    <ChevronDown v-if="expanded.has(p.plate)" class="h-4 w-4" />
                    <ChevronRight v-else class="h-4 w-4" />
                  </button>
                </td>
                <td class="px-3 py-2 font-bold text-foreground">{{ p.plate }}</td>
                <td class="px-3 py-2 text-muted-foreground">{{ p.model || "—" }}</td>
                <td class="px-3 py-2 text-xs text-muted-foreground">{{ p.category }}</td>
                <td class="px-3 py-2 text-right text-muted-foreground">{{ p.count }}</td>
                <td class="px-3 py-2 text-right text-muted-foreground">{{ fmtL(p.liters) }}</td>
                <td class="px-3 py-2 text-right font-semibold text-emerald-700 dark:text-emerald-400">{{ fmtPrice(avgPriceOf(p)) }}</td>
                <td class="px-3 py-2 text-right font-extrabold text-foreground">{{ formatBRL(p.total) }}</td>
                <td class="px-3 py-2 text-right text-xs text-muted-foreground">
                  {{ fleetTotal ? ((p.total / fleetTotal) * 100).toFixed(1) : 0 }}%
                </td>
              </tr>
              <tr v-if="expanded.has(p.plate)" class="bg-muted/30">
                <td colspan="9" class="px-3 py-3">
                  <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <!-- Por combustível -->
                    <div class="rounded-xl border bg-card p-3">
                      <h4 class="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Por Combustível</h4>
                      <div class="space-y-1.5">
                        <div v-for="[ft, v] in sortedFuel(p.byFuel)" :key="ft" class="flex items-center justify-between border-b pb-1 text-xs">
                          <span class="flex items-center gap-1.5 text-muted-foreground">
                            <span class="h-2 w-2 rounded-full" :style="{ background: FUEL_COLORS[ft] || '#94a3b8' }" />
                            {{ ft }}
                          </span>
                          <div class="text-right">
                            <div class="font-semibold text-foreground">{{ formatBRL(v.sum) }}</div>
                            <div class="text-[10px] text-muted-foreground">{{ fmtL(v.qty) }} L · {{ fmtPrice(v.qty > 0 ? v.sum / v.qty : 0) }}/L</div>
                          </div>
                        </div>
                      </div>
                    </div>
                    <!-- Por fornecedor -->
                    <div class="rounded-xl border bg-card p-3">
                      <h4 class="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Por Fornecedor</h4>
                      <div class="scrollbar-brand max-h-44 space-y-1.5 overflow-y-auto pr-1">
                        <div v-for="[sup, v] in sortedFuel(p.bySupplier)" :key="sup" class="flex items-center justify-between border-b pb-1 text-xs">
                          <span class="max-w-[120px] truncate text-muted-foreground">{{ sup }}</span>
                          <div class="text-right">
                            <div class="font-semibold text-foreground">{{ formatBRL(v.sum) }}</div>
                            <div class="text-[10px] text-muted-foreground">{{ v.count }} abast. · {{ fmtPrice(v.qty > 0 ? v.sum / v.qty : 0) }}/L</div>
                          </div>
                        </div>
                      </div>
                    </div>
                    <!-- Abastecimentos -->
                    <div class="rounded-xl border bg-card p-3">
                      <h4 class="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Abastecimentos ({{ p.records.length }})</h4>
                      <div class="scrollbar-brand max-h-44 space-y-1.5 overflow-y-auto pr-1">
                        <div v-for="(r, i) in sortedRecords(p.records)" :key="i" class="border-b pb-1 text-xs">
                          <div class="flex items-center justify-between">
                            <span class="text-muted-foreground">{{ formatDate(r.date) }}</span>
                            <span class="font-semibold text-foreground">{{ formatBRL(r.total_value) }}</span>
                          </div>
                          <div class="text-[11px] text-muted-foreground">
                            {{ r.cost_type }} · {{ fmtL(r.quantity) }} L · {{ fmtPrice(pricePerLiter(r)) }}/L
                          </div>
                          <div v-if="r.supplier" class="text-[11px] text-muted-foreground">Fornecedor: {{ r.supplier }}</div>
                          <div v-if="r.km > 0" class="text-[11px] text-muted-foreground">KM: {{ Number(r.km).toLocaleString("pt-BR") }}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
          <tfoot class="border-t-2 bg-muted/50">
            <tr class="text-xs font-bold text-foreground">
              <td></td>
              <td class="px-3 py-2" colspan="3">TOTAL</td>
              <td class="px-3 py-2 text-right">{{ totals.count }}</td>
              <td class="px-3 py-2 text-right">{{ fmtL(fleetLiters) }}</td>
              <td class="px-3 py-2 text-right text-emerald-700 dark:text-emerald-400">{{ fmtPrice(totals.avgPrice) }}</td>
              <td class="px-3 py-2 text-right">{{ formatBRL(fleetTotal) }}</td>
              <td class="px-3 py-2 text-right">100%</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  </div>
</template>
