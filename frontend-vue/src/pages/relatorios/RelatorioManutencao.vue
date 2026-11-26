<script setup lang="ts">
/**
 * Relatório de Manutenção por Veículo.
 * Porte fiel de src/components/relatorio/ManutencaoReport.jsx (Base44/React).
 */
import { computed, onMounted, ref } from "vue";
import { Wrench, Filter, X, ChevronDown, ChevronRight, Truck, Download } from "lucide-vue-next";
import { Doughnut } from "vue-chartjs";
import { maintenanceRecords, vehicles, type MaintenanceRecord, type Vehicle } from "@/services/api";
import { formatBRL, formatDate, currentMonthRange } from "@/lib/utils";
import { baseOptions } from "@/lib/charts";
import Spinner from "@/components/ui/Spinner.vue";
import { exportManutencaoPDF } from "@/lib/exportManutencao";

const CLASS_COLORS: Record<string, string> = {
  Preventivo: "#22c55e",
  Corretivo: "#ef4444",
  Outros: "#64748b",
};
const FALLBACK_PALETTE = ["#3b82f6", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#0ea5e9", "#84cc16"];

interface PlateGroup {
  plate: string;
  model: string;
  category: string;
  records: MaintenanceRecord[];
  total: number;
  preventivo: number;
  corretivo: number;
  byClassification: Record<string, number>;
  byGroup: Record<string, number>;
  byType: Record<string, number>;
}

const loading = ref(true);
const records = ref<MaintenanceRecord[]>([]);
const vehicleList = ref<Vehicle[]>([]);

// Visão padrão: mês corrente ("Limpar" volta para todo o período).
const filters = ref({ dateFrom: currentMonthRange().from, dateTo: currentMonthRange().to, classification: "Todos", costGroup: "Todos", plates: [] as string[] });
const search = ref("");
const expanded = ref(new Set<string>());
const showFilters = ref(true);

onMounted(async () => {
  try {
    const [maint, vehs] = await Promise.all([
      maintenanceRecords.list({ limit: 5000 }),
      vehicles.list({ limit: 1000 }),
    ]);
    records.value = maint;
    vehicleList.value = vehs;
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
  classes: ["Todos", ...new Set(records.value.map((r) => r.classification).filter(Boolean))].sort() as string[],
  groups: ["Todos", ...new Set(records.value.map((r) => r.cost_group).filter(Boolean))].sort() as string[],
  plates: [...new Set(records.value.map((r) => r.plate).filter(Boolean))].sort() as string[],
}));

const filtered = computed(() =>
  records.value.filter((r) => {
    const f = filters.value;
    if (f.dateFrom && (r.date ?? "") < f.dateFrom) return false;
    if (f.dateTo && (r.date ?? "") > f.dateTo) return false;
    if (f.classification !== "Todos" && r.classification !== f.classification) return false;
    if (f.costGroup !== "Todos" && r.cost_group !== f.costGroup) return false;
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
        records: [], total: 0, preventivo: 0, corretivo: 0,
        byClassification: {}, byGroup: {}, byType: {},
      };
    }
    const p = map[key];
    const val = Number(r.total_value || 0);
    p.records.push(r);
    p.total += val;
    const cls = r.classification || "Outros";
    p.byClassification[cls] = (p.byClassification[cls] || 0) + val;
    if (cls === "Preventivo") p.preventivo += val;
    if (cls === "Corretivo") p.corretivo += val;
    const grp = r.cost_group || "Outros";
    p.byGroup[grp] = (p.byGroup[grp] || 0) + val;
    const tp = r.cost_type || "Outros";
    p.byType[tp] = (p.byType[tp] || 0) + val;
  }
  return Object.values(map).sort((a, b) => b.total - a.total);
});

const fleetTotal = computed(() => byPlate.value.reduce((s, p) => s + p.total, 0));
const totals = computed(() => ({
  preventivo: byPlate.value.reduce((s, p) => s + p.preventivo, 0),
  corretivo: byPlate.value.reduce((s, p) => s + p.corretivo, 0),
  count: filtered.value.length,
  vehicles: byPlate.value.length,
  avg: byPlate.value.length ? fleetTotal.value / byPlate.value.length : 0,
}));

const classData = computed(() => {
  const map: Record<string, number> = {};
  for (const r of filtered.value) {
    const c = r.classification || "Outros";
    map[c] = (map[c] || 0) + Number(r.total_value || 0);
  }
  return Object.entries(map).map(([name, value]) => ({ name, value }));
});

const classChart = computed(() => ({
  labels: classData.value.map((d) => d.name),
  datasets: [{
    data: classData.value.map((d) => d.value),
    backgroundColor: classData.value.map((d, i) => CLASS_COLORS[d.name] || FALLBACK_PALETTE[i % FALLBACK_PALETTE.length]),
    borderWidth: 0,
  }],
}));
const donutOptions = {
  ...baseOptions,
  cutout: "62%",
  plugins: {
    legend: { display: true, position: "bottom" as const, labels: { boxWidth: 12, font: { size: 12 } } },
    tooltip: { callbacks: { label: (c: any) => `${c.label}: ${formatBRL(c.parsed)}` } },
  },
};

const searched = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return byPlate.value;
  return byPlate.value.filter(
    (p) => p.plate.toLowerCase().includes(q) || p.model.toLowerCase().includes(q) || p.category.toLowerCase().includes(q),
  );
});

function toggle(plate: string) {
  const n = new Set(expanded.value);
  if (n.has(plate)) n.delete(plate);
  else n.add(plate);
  expanded.value = n;
}
function togglePlate(plate: string) {
  const f = filters.value;
  f.plates = f.plates.includes(plate) ? f.plates.filter((p) => p !== plate) : [...f.plates, plate];
}
function clearFilters() {
  filters.value = { dateFrom: "", dateTo: "", classification: "Todos", costGroup: "Todos", plates: [] };
}
const hasActive = computed(() => {
  const f = filters.value;
  return !!f.dateFrom || !!f.dateTo || f.classification !== "Todos" || f.costGroup !== "Todos" || f.plates.length > 0;
});

const sortedEntries = (obj: Record<string, number>) => Object.entries(obj).sort((a, b) => b[1] - a[1]);
const sortedRecords = (rs: MaintenanceRecord[]) =>
  [...rs].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));

function handleExportPDF() {
  exportManutencaoPDF({
    byPlate: searched.value,
    totals: totals.value,
    classData: classData.value,
    filters: filters.value,
    fleetTotal: fleetTotal.value,
  });
}
</script>

<template>
  <div v-if="loading" class="flex h-64 items-center justify-center"><Spinner /></div>

  <div v-else class="space-y-5">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-600 to-orange-500 shadow-lg shadow-rose-500/25">
          <Wrench class="h-5 w-5 text-white" />
        </div>
        <div>
          <h1 class="text-xl font-extrabold tracking-tight text-foreground">Relatório de Manutenção por Veículo</h1>
          <p class="mt-0.5 text-xs uppercase tracking-widest text-muted-foreground">Detalhamento de custos · Preventivo / Corretivo</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button v-if="hasActive" class="flex items-center gap-1.5 rounded-lg bg-warning/15 px-3 py-2 text-xs font-semibold text-warning transition-colors hover:bg-warning/25" @click="clearFilters">
          <X class="h-3.5 w-3.5" /> Limpar filtros
        </button>
        <button
          class="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors"
          :class="showFilters ? 'border-rose-600 bg-rose-600 text-white' : 'border-border bg-card text-muted-foreground hover:border-rose-300'"
          @click="showFilters = !showFilters"
        >
          <Filter class="h-3.5 w-3.5" /> Filtros
          <span v-if="hasActive" class="h-2 w-2 rounded-full bg-amber-400" />
        </button>
        <button
          class="flex items-center gap-2 rounded-lg bg-gradient-to-r from-rose-600 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:shadow-lg disabled:opacity-50"
          :disabled="searched.length === 0"
          @click="handleExportPDF"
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
        <label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Classificação</label>
        <select v-model="filters.classification" class="ui-input mt-1 text-xs">
          <option v-for="c in filterOptions.classes" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>
      <div>
        <label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Grupo de Custo</label>
        <select v-model="filters.costGroup" class="ui-input mt-1 text-xs">
          <option v-for="g in filterOptions.groups" :key="g" :value="g">{{ g }}</option>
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
            :class="filters.plates.includes(p) ? 'border-rose-600 bg-rose-600 text-white' : 'border-border bg-muted/50 text-muted-foreground hover:border-rose-300'"
            @click="togglePlate(p)"
          >
            {{ p }}
          </button>
        </div>
      </div>
    </div>

    <!-- KPIs -->
    <div class="grid grid-cols-2 gap-3">
      <div class="rounded-2xl border bg-card p-4 shadow-sm">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-orange-500 shadow-md">
            <Wrench class="h-5 w-5 text-white" />
          </div>
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total Manutenção</p>
            <p class="text-lg font-extrabold leading-tight text-foreground">{{ formatBRL(fleetTotal) }}</p>
          </div>
        </div>
      </div>
      <div class="rounded-2xl border bg-card p-4 shadow-sm">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 shadow-md">
            <Truck class="h-5 w-5 text-white" />
          </div>
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Veículos</p>
            <p class="text-lg font-extrabold leading-tight text-foreground">{{ totals.vehicles }}</p>
            <p class="text-[11px] text-muted-foreground">{{ totals.count }} lançamentos</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Distribuição por classificação -->
    <div v-if="classData.length > 0" class="rounded-2xl border bg-card p-4 shadow-sm">
      <h3 class="mb-3 text-sm font-bold text-foreground">Distribuição por Classificação</h3>
      <div class="h-48"><Doughnut :data="classChart" :options="donutOptions" /></div>
    </div>

    <!-- Tabela por veículo -->
    <div v-if="searched.length === 0" class="rounded-2xl border bg-card p-12 text-center shadow-sm">
      <Truck class="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
      <p class="text-sm text-muted-foreground">Nenhuma manutenção encontrada com os filtros aplicados.</p>
    </div>

    <div v-else class="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div class="scrollbar-brand overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b bg-muted/50">
            <tr class="text-[11px] uppercase tracking-wider text-muted-foreground">
              <th class="w-8 px-3 py-2 text-left"></th>
              <th class="px-3 py-2 text-left">Placa</th>
              <th class="px-3 py-2 text-left">Modelo</th>
              <th class="px-3 py-2 text-left">Categoria</th>
              <th class="px-3 py-2 text-right">Lançamentos</th>
              <th class="px-3 py-2 text-right">Total</th>
              <th class="px-3 py-2 text-right">% Frota</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="p in searched" :key="p.plate">
              <tr class="border-b transition-colors hover:bg-muted/40">
                <td class="px-3 py-2">
                  <button class="text-muted-foreground transition-colors hover:text-rose-500" @click="toggle(p.plate)">
                    <ChevronDown v-if="expanded.has(p.plate)" class="h-4 w-4" />
                    <ChevronRight v-else class="h-4 w-4" />
                  </button>
                </td>
                <td class="px-3 py-2 font-bold text-foreground">{{ p.plate }}</td>
                <td class="px-3 py-2 text-muted-foreground">{{ p.model || "—" }}</td>
                <td class="px-3 py-2 text-xs text-muted-foreground">{{ p.category }}</td>
                <td class="px-3 py-2 text-right text-muted-foreground">{{ p.records.length }}</td>
                <td class="px-3 py-2 text-right font-extrabold text-foreground">{{ formatBRL(p.total) }}</td>
                <td class="px-3 py-2 text-right text-xs text-muted-foreground">
                  {{ fleetTotal ? ((p.total / fleetTotal) * 100).toFixed(1) : 0 }}%
                </td>
              </tr>
              <tr v-if="expanded.has(p.plate)" class="bg-muted/30">
                <td colspan="7" class="px-3 py-3">
                  <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <!-- Por grupo de custo -->
                    <div class="rounded-xl border bg-card p-3">
                      <h4 class="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Por Grupo de Custo</h4>
                      <div class="space-y-1.5">
                        <div v-for="[g, v] in sortedEntries(p.byGroup)" :key="g" class="flex items-center justify-between text-xs">
                          <span class="text-muted-foreground">{{ g }}</span>
                          <span class="font-semibold text-foreground">{{ formatBRL(v) }}</span>
                        </div>
                      </div>
                    </div>
                    <!-- Por classificação -->
                    <div class="rounded-xl border bg-card p-3">
                      <h4 class="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Por Classificação</h4>
                      <div class="space-y-1.5">
                        <div v-for="[c, v] in sortedEntries(p.byClassification)" :key="c" class="flex items-center justify-between text-xs">
                          <span class="flex items-center gap-1.5 text-muted-foreground">
                            <span class="h-2 w-2 rounded-full" :style="{ background: CLASS_COLORS[c] || '#94a3b8' }" />
                            {{ c }}
                          </span>
                          <span class="font-semibold text-foreground">{{ formatBRL(v) }}</span>
                        </div>
                      </div>
                    </div>
                    <!-- Lançamentos -->
                    <div class="rounded-xl border bg-card p-3">
                      <h4 class="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Lançamentos ({{ p.records.length }})</h4>
                      <div class="scrollbar-brand max-h-44 space-y-1.5 overflow-y-auto pr-1">
                        <div v-for="(r, i) in sortedRecords(p.records)" :key="i" class="border-b pb-1 text-xs">
                          <div class="flex items-center justify-between">
                            <span class="text-muted-foreground">{{ formatDate(r.date) }}</span>
                            <span class="font-semibold text-foreground">{{ formatBRL(r.total_value) }}</span>
                          </div>
                          <div class="text-[11px] text-muted-foreground">{{ r.classification }} · {{ r.cost_group }} · {{ r.cost_type }}</div>
                          <div v-if="r.supplier" class="text-[11px] text-muted-foreground">Fornecedor: {{ r.supplier }}</div>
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
              <td class="px-3 py-2 text-right">{{ formatBRL(fleetTotal) }}</td>
              <td class="px-3 py-2 text-right">100%</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  </div>
</template>
