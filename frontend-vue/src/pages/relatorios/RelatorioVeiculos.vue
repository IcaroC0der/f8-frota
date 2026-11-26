<script setup lang="ts">
/**
 * Relatório de Custos por Veículo — visão consolidada por placa.
 * Porte fiel de src/pages/RelatorioVeiculos.jsx (Base44).
 */
import { computed, onMounted, ref } from "vue";
import {
  Truck, Filter, X, FileText, FileSpreadsheet, Download, ArrowUpDown,
  Users, Gauge, Route, Fuel, Search,
} from "lucide-vue-next";
import {
  fuelRecords, maintenanceRecords, operationalCostRecords, vehicles as vehiclesApi,
} from "@/services/api";
import { formatBRL, currentMonthRange } from "@/lib/utils";
import {
  getCostCategory, aggregateByPlate, buildFuelPriceSummary, buildFleetMetrics,
  type VeiculoRow,
} from "@/lib/relatorioVeiculo";
import Spinner from "@/components/ui/Spinner.vue";
import VeiculoReportCard from "./VeiculoReportCard.vue";
import { exportRelatorioVeiculoPDF, exportRelatorioVeiculoExcel } from "@/lib/exportRelatorioVeiculo";

/** Paleta de combustíveis do resumo de preço — idêntica ao Base44. */
const FUEL_COLOR_MAP: Record<string, string> = {
  Etanol: "#ec4899", ETANOL: "#ec4899",
  "Diesel (P)": "#8b5cf6", Diesel: "#8b5cf6", "DIESEL (P)": "#8b5cf6",
  Gasolina: "#22c55e", GASOLINA: "#22c55e",
  Arla: "#ef4444", ARLA: "#ef4444",
};
const FUEL_FALLBACK = ["#3b82f6", "#f59e0b", "#14b8a6", "#f97316", "#6366f1", "#84cc16"];
const colorForFuel = (ct: string, i: number) => FUEL_COLOR_MAP[ct] || FUEL_FALLBACK[i % FUEL_FALLBACK.length];

const loading = ref(true);
const showFilters = ref(true);
const search = ref("");
const sortBy = ref("total_desc");
const plateSearch = ref("");
// Visão padrão: mês corrente ("Limpar" volta para todo o período).
const filters = ref({ dateFrom: currentMonthRange().from, dateTo: currentMonthRange().to, plates: [] as string[], category: "Todos", costType: "Todos", weightClass: "Todos" });

const fuel = ref<any[]>([]);
const maint = ref<any[]>([]);
const oper = ref<any[]>([]);
const vehicleList = ref<any[]>([]);

onMounted(async () => {
  try {
    const [f, m, o, v] = await Promise.all([
      fuelRecords.list({ limit: 5000 }),
      maintenanceRecords.list({ limit: 5000 }),
      operationalCostRecords.list({ limit: 5000 }),
      vehiclesApi.list({ limit: 1000 }),
    ]);
    fuel.value = f; maint.value = m; oper.value = o; vehicleList.value = v;
  } finally {
    loading.value = false;
  }
});

const plateVehicleMap = computed(() => {
  const map: Record<string, { category: string; model: string; weight: string }> = {};
  for (const v of vehicleList.value) {
    if (v.plate) map[v.plate] = { category: v.category_name || "", model: v.vehicle_model || "", weight: v.weight_class || "" };
  }
  return map;
});

const allRecords = computed<VeiculoRow[]>(() => {
  const getCategory = (r: any) =>
    (r.plate ? plateVehicleMap.value[r.plate]?.category : null) || r.category_name || "Sem Categoria";
  const getModel = (r: any) =>
    (r.plate ? plateVehicleMap.value[r.plate]?.model : null) || r.vehicle_model || "";

  return [
    ...fuel.value.map((r) => ({ ...r, _type: "Abastecimento", _category: getCategory(r), vehicle_model: getModel(r) })),
    ...maint.value.map((r) => ({ ...r, _type: "Manutenção", _category: getCategory(r), vehicle_model: getModel(r) })),
    ...oper.value.map((r) => ({ ...r, _type: "Operacional", _category: getCategory(r), vehicle_model: getModel(r) })),
  ];
});

const filterOptions = computed(() => ({
  categories: ["Todos", ...new Set(allRecords.value.map((r) => getCostCategory(r)).filter(Boolean))].sort() as string[],
  plates: [...new Set(allRecords.value.map((r) => r.plate).filter(Boolean))].sort() as string[],
  costTypes: ["Todos", "Abastecimento", "Manutenção", "Operacional"],
}));

const filtered = computed(() =>
  allRecords.value.filter((r) => {
    const f = filters.value;
    if (f.dateFrom && (r.date ?? "") < f.dateFrom) return false;
    if (f.dateTo && (r.date ?? "") > f.dateTo) return false;
    if (f.costType !== "Todos" && r._type !== f.costType) return false;
    if (f.category !== "Todos" && getCostCategory(r) !== f.category) return false;
    if (f.weightClass !== "Todos" && plateVehicleMap.value[r.plate ?? ""]?.weight !== f.weightClass) return false;
    if (f.plates.length > 0 && !f.plates.includes(r.plate ?? "")) return false;
    return true;
  }),
);

const platesData = computed(() => aggregateByPlate(filtered.value, vehicleList.value));
const fleetTotal = computed(() => platesData.value.reduce((s, p) => s + p.total, 0));
const fleetMetrics = computed(() => buildFleetMetrics(filtered.value));
const filteredFuel = computed(() => filtered.value.filter((r) => r._type === "Abastecimento"));
const fuelPriceSummary = computed(() => buildFuelPriceSummary(filteredFuel.value));
const maxAvgPrice = computed(() => Math.max(0, ...fuelPriceSummary.value.map((s) => s.avgPrice)));

const sortedPlates = computed(() => {
  let list = platesData.value;
  const q = search.value.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (p) => p.plate.toLowerCase().includes(q) || (p.model || "").toLowerCase().includes(q) || (p.category || "").toLowerCase().includes(q),
    );
  }
  const sorted = [...list];
  switch (sortBy.value) {
    case "total_asc": sorted.sort((a, b) => a.total - b.total); break;
    case "plate_asc": sorted.sort((a, b) => a.plate.localeCompare(b.plate)); break;
    case "plate_desc": sorted.sort((a, b) => b.plate.localeCompare(a.plate)); break;
    case "count_desc": sorted.sort((a, b) => b.count - a.count); break;
    default: sorted.sort((a, b) => b.total - a.total);
  }
  return sorted;
});

const visiblePlateOptions = computed(() => {
  const q = plateSearch.value.trim().toUpperCase();
  return q ? filterOptions.value.plates.filter((p) => p.includes(q)) : filterOptions.value.plates;
});

const hasActiveFilters = computed(() => {
  const f = filters.value;
  return !!f.dateFrom || !!f.dateTo || f.plates.length > 0 || f.category !== "Todos" || f.costType !== "Todos" || f.weightClass !== "Todos";
});
function clearFilters() {
  filters.value = { dateFrom: "", dateTo: "", plates: [], category: "Todos", costType: "Todos", weightClass: "Todos" };
}
function togglePlate(p: string) {
  const f = filters.value;
  f.plates = f.plates.includes(p) ? f.plates.filter((x) => x !== p) : [...f.plates, p];
}

const sortOptions = [
  { value: "total_desc", label: "Maior custo" },
  { value: "total_asc", label: "Menor custo" },
  { value: "plate_asc", label: "Placa (A-Z)" },
  { value: "plate_desc", label: "Placa (Z-A)" },
  { value: "count_desc", label: "Mais lançamentos" },
];

const fmtNum = (v: number, d = 2) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v || 0);
const fmtBRL0 = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v || 0);
const fmtBRL4 = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(v || 0);
const fmtQty = (v: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(v || 0);

function handleExportPDF() {
  exportRelatorioVeiculoPDF({ filtered: filtered.value, vehicles: vehicleList.value, filters: filters.value });
}
function handleExportExcel() {
  exportRelatorioVeiculoExcel({ filtered: filtered.value, vehicles: vehicleList.value, filters: filters.value });
}
</script>

<template>
  <div class="w-full p-6 md:p-10 space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 shadow-lg shadow-blue-500/25">
          <Truck class="h-5 w-5 text-white" />
        </div>
        <div>
          <h1 class="text-xl font-extrabold tracking-tight text-foreground">Relatório de Custos por Veículo</h1>
          <p class="mt-0.5 text-xs uppercase tracking-widest text-muted-foreground">
            Agrupado por placa · Abastecimentos, Manutenções e Custos Operacionais
          </p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button v-if="hasActiveFilters" class="flex items-center gap-1.5 rounded-lg bg-warning/15 px-3 py-2 text-xs font-semibold text-warning transition-colors hover:bg-warning/25" @click="clearFilters">
          <X class="h-3.5 w-3.5" /> Limpar filtros
        </button>
        <button
          class="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors"
          :class="showFilters ? 'border-blue-600 bg-blue-600 text-white' : 'border-border bg-card text-muted-foreground hover:border-blue-300'"
          @click="showFilters = !showFilters"
        >
          <Filter class="h-3.5 w-3.5" /> Filtros
          <span v-if="hasActiveFilters" class="h-2 w-2 rounded-full bg-amber-400" />
        </button>
        <button
          class="flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-green-500 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:shadow-lg disabled:opacity-50"
          :disabled="filtered.length === 0" @click="handleExportExcel"
        >
          <FileSpreadsheet class="h-3.5 w-3.5" /> Excel
        </button>
        <button
          class="flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:shadow-lg disabled:opacity-50"
          :disabled="filtered.length === 0" @click="handleExportPDF"
        >
          <Download class="h-3.5 w-3.5" /> PDF
        </button>
      </div>
    </div>

    <!-- Filtros -->
    <div v-if="showFilters" class="a-in rounded-2xl border bg-card p-4 shadow-sm">
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <label class="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Período</label>
          <div class="flex gap-2">
            <input v-model="filters.dateFrom" type="date" class="ui-input text-xs" />
            <input v-model="filters.dateTo" type="date" class="ui-input text-xs" />
          </div>
        </div>
        <div>
          <label class="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tipo de Custo</label>
          <select v-model="filters.costType" class="ui-input text-xs">
            <option v-for="t in filterOptions.costTypes" :key="t" :value="t">{{ t }}</option>
          </select>
        </div>
        <div>
          <label class="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Categoria de Custo</label>
          <select v-model="filters.category" class="ui-input text-xs">
            <option v-for="c in filterOptions.categories" :key="c" :value="c">{{ c }}</option>
          </select>
        </div>
        <div>
          <label class="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Porte do Veículo</label>
          <select v-model="filters.weightClass" class="ui-input text-xs">
            <option value="Todos">Leves e pesados</option>
            <option value="leve">Leves</option>
            <option value="pesado">Pesados</option>
          </select>
        </div>
        <div>
          <label class="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Placas <span v-if="filters.plates.length" class="text-blue-600">({{ filters.plates.length }})</span>
          </label>
          <div class="relative mb-1.5">
            <Search class="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
            <input v-model="plateSearch" type="text" placeholder="Buscar placa..." class="ui-input pl-8 text-xs" />
          </div>
          <div class="scrollbar-brand max-h-28 space-y-0.5 overflow-y-auto rounded-lg border p-1.5">
            <label
              v-for="p in visiblePlateOptions" :key="p"
              class="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-muted"
            >
              <input type="checkbox" class="h-3 w-3 accent-blue-600" :checked="filters.plates.includes(p)" @change="togglePlate(p)" />
              <span class="text-xs text-foreground">{{ p }}</span>
            </label>
            <p v-if="!visiblePlateOptions.length" class="px-1 py-1 text-xs text-muted-foreground">Nenhuma placa</p>
          </div>
        </div>
      </div>
    </div>

    <div v-if="loading" class="flex h-64 items-center justify-center"><Spinner /></div>

    <template v-else>
      <!-- Busca / ordenação + resumo -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-sm">
        <div class="flex flex-wrap items-center gap-4">
          <div>
            <span class="text-2xl font-extrabold text-foreground">{{ sortedPlates.length }}</span>
            <span class="ml-1 text-xs uppercase tracking-wider text-muted-foreground">veículos</span>
          </div>
          <div class="h-8 w-px bg-border" />
          <div>
            <span class="text-2xl font-extrabold text-foreground">{{ filtered.length }}</span>
            <span class="ml-1 text-xs uppercase tracking-wider text-muted-foreground">lançamentos</span>
          </div>
          <div class="h-8 w-px bg-border" />
          <div>
            <span class="text-2xl font-extrabold text-blue-600">{{ fmtBRL0(fleetTotal) }}</span>
            <span class="ml-1 text-xs uppercase tracking-wider text-muted-foreground">total</span>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <div class="relative">
            <FileText class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input v-model="search" type="text" placeholder="Buscar placa/modelo..." class="ui-input w-48 pl-8 text-xs" />
          </div>
          <div class="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ArrowUpDown class="h-3.5 w-3.5" />
            <select v-model="sortBy" class="ui-input text-xs">
              <option v-for="o in sortOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Indicadores da frota -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm">
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 shadow-md">
            <Users class="h-5 w-5 text-white" />
          </div>
          <div class="min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Média de Gasto por Veículo</p>
            <p class="truncate text-lg font-extrabold leading-tight text-foreground">{{ formatBRL(fleetMetrics.avgSpendPerVehicle) }}</p>
            <p class="mt-0.5 text-[10px] text-muted-foreground">{{ fleetMetrics.vehicleCount }} veículos</p>
          </div>
        </div>
        <div class="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm">
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-400 shadow-md">
            <Gauge class="h-5 w-5 text-white" />
          </div>
          <div class="min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Consumo Médio</p>
            <p class="truncate text-lg font-extrabold leading-tight text-foreground">{{ fmtNum(fleetMetrics.avgConsumption) }} km/L</p>
            <p class="mt-0.5 text-[10px] text-muted-foreground">{{ fmtNum(fleetMetrics.totalLiters, 0) }} L abastecidos</p>
          </div>
        </div>
        <div class="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm">
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-green-400 shadow-md">
            <Route class="h-5 w-5 text-white" />
          </div>
          <div class="min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Custo por km Rodado</p>
            <p class="truncate text-lg font-extrabold leading-tight text-foreground">{{ formatBRL(fleetMetrics.costPerKm) }}/km</p>
            <p class="mt-0.5 text-[10px] text-muted-foreground">{{ fmtNum(fleetMetrics.totalKmDriven, 0) }} km rodados</p>
          </div>
        </div>
      </div>

      <!-- Preço médio por combustível -->
      <div v-if="fuelPriceSummary.length" class="rounded-2xl border bg-card p-5 shadow-sm">
        <div class="mb-4 flex items-center gap-2">
          <Fuel class="h-4 w-4 text-cyan-500" />
          <h3 class="text-sm font-bold uppercase tracking-widest text-foreground">Preço Médio por Combustível (R$/L)</h3>
        </div>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="(s, i) in fuelPriceSummary" :key="s.fuelType" class="rounded-xl border bg-muted/30 p-3">
            <div class="mb-2 flex items-center gap-2">
              <span class="h-2.5 w-2.5 rounded-full" :style="{ backgroundColor: colorForFuel(s.fuelType, i) }" />
              <span class="truncate text-[11px] font-bold uppercase tracking-wide text-foreground">{{ s.fuelType }}</span>
            </div>
            <div class="text-lg font-extrabold leading-tight text-foreground">{{ fmtBRL4(s.avgPrice) }}</div>
            <div class="mt-0.5 text-[10px] text-muted-foreground">média por litro</div>
            <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                class="h-full rounded-full"
                :style="{ width: `${maxAvgPrice > 0 ? (s.avgPrice / maxAvgPrice) * 100 : 0}%`, backgroundColor: colorForFuel(s.fuelType, i) }"
              />
            </div>
            <div class="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
              <span>{{ fmtQty(s.totalQty) }} L</span>
              <span>{{ s.count }} abast.</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Cards por placa -->
      <div v-if="sortedPlates.length === 0" class="rounded-2xl border bg-card p-12 text-center shadow-sm">
        <Truck class="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
        <p class="text-sm text-muted-foreground">Nenhum veículo encontrado com os filtros aplicados.</p>
      </div>
      <div v-else class="space-y-4">
        <VeiculoReportCard
          v-for="(p, i) in sortedPlates" :key="p.plate"
          :plate="p" :fleet-total="fleetTotal" :default-open="i === 0"
        />
      </div>
    </template>
  </div>
</template>
