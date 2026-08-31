<script setup lang="ts">
/**
 * Card consolidado de um veículo: KPIs, distribuição, evolução mensal,
 * detalhamento por categoria de custo e histórico completo de lançamentos.
 * Porte fiel de src/components/relatorio/VeiculoReportCard.jsx (Base44).
 */
import { computed, ref } from "vue";
import { Truck, Fuel, Wrench, Settings2, ChevronUp, ChevronDown, Search } from "lucide-vue-next";
import { Doughnut, Bar } from "vue-chartjs";
import { formatBRL, formatDate } from "@/lib/utils";
import {
  MODULE_COLORS, CATEGORY_PALETTE, getCostCategory, getDescricao,
  buildMonthSeries, buildCategoryBreakdown, type PlateAggregate, type VeiculoRow,
} from "@/lib/relatorioVeiculo";

const props = withDefaults(defineProps<{
  plate: PlateAggregate;
  fleetTotal: number;
  defaultOpen?: boolean;
}>(), { defaultOpen: false });

const HISTORY_LIMIT = 8;

const open = ref(props.defaultOpen);
const search = ref("");
const sortKey = ref<keyof VeiculoRow>("date");
const sortDir = ref<"asc" | "desc">("desc");
const showAll = ref(false);

const fmtShort = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v || 0);

const catBreakdown = computed(() => buildCategoryBreakdown(props.plate.byCategory, props.plate.total));
const monthSeries = computed(() => buildMonthSeries(props.plate.byMonth));

const donutData = computed(() =>
  [
    { name: "Abastecimento", value: props.plate.fuel },
    { name: "Manutenção", value: props.plate.maint },
    { name: "Operacional", value: props.plate.op },
  ].filter((d) => d.value > 0),
);

const fleetPct = computed(() => (props.fleetTotal > 0 ? (props.plate.total / props.fleetTotal) * 100 : 0));
const pct = (v: number) => (props.plate.total > 0 ? `${((v / props.plate.total) * 100).toFixed(1)}%` : "—");

const donutChart = computed(() => ({
  labels: donutData.value.map((d) => d.name),
  datasets: [{
    data: donutData.value.map((d) => d.value),
    backgroundColor: donutData.value.map((d) => MODULE_COLORS[d.name]),
    borderWidth: 0,
  }],
}));
const donutOptions = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: "62%",
  plugins: {
    legend: { display: true, position: "bottom" as const, labels: { boxWidth: 10, font: { size: 10 } } },
    datalabels: { display: false },
    tooltip: { callbacks: { label: (c: any) => `${c.label}: ${formatBRL(c.parsed)}` } },
  },
};

const barChart = computed(() => ({
  labels: monthSeries.value.map((m) => m.month),
  datasets: [
    { label: "Abastecimento", data: monthSeries.value.map((m) => m.Abastecimento), backgroundColor: MODULE_COLORS.Abastecimento, stack: "a" },
    { label: "Manutenção", data: monthSeries.value.map((m) => m["Manutenção"]), backgroundColor: MODULE_COLORS["Manutenção"], stack: "a" },
    { label: "Operacional", data: monthSeries.value.map((m) => m.Operacional), backgroundColor: MODULE_COLORS.Operacional, stack: "a", borderRadius: 4 },
  ],
}));
const barOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: true, position: "bottom" as const, labels: { boxWidth: 10, font: { size: 10 } } },
    datalabels: { display: false },
    tooltip: { callbacks: { label: (c: any) => `${c.dataset.label}: ${formatBRL(c.parsed.y)}` } },
  },
  scales: {
    x: { stacked: true, grid: { display: false }, ticks: { font: { size: 10 } } },
    y: {
      stacked: true, grid: { display: false },
      ticks: { font: { size: 10 }, callback: (v: any) => fmtShort(Number(v)).replace("R$", "") },
    },
  },
};

const history = computed(() => {
  let rows = props.plate.records;
  const q = search.value.trim().toLowerCase();
  if (q) {
    rows = rows.filter(
      (r) =>
        (r.supplier || "").toLowerCase().includes(q) ||
        getDescricao(r).toLowerCase().includes(q) ||
        getCostCategory(r).toLowerCase().includes(q) ||
        (r.invoice_number || "").toLowerCase().includes(q),
    );
  }
  return [...rows].sort((a, b) => {
    let va: any = a[sortKey.value] ?? "";
    let vb: any = b[sortKey.value] ?? "";
    if (sortKey.value === "total_value") { va = Number(va) || 0; vb = Number(vb) || 0; }
    if (va < vb) return sortDir.value === "asc" ? -1 : 1;
    if (va > vb) return sortDir.value === "asc" ? 1 : -1;
    return 0;
  });
});

const visibleHistory = computed(() => (showAll.value ? history.value : history.value.slice(0, HISTORY_LIMIT)));
const historyTotal = computed(() => history.value.reduce((s, r) => s + Number(r.total_value || 0), 0));

const columns: { k: keyof VeiculoRow; l: string }[] = [
  { k: "date", l: "Data" },
  { k: "_type", l: "Tipo" },
  { k: "cost_type", l: "Descrição" },
  { k: "_category", l: "Categoria" },
  { k: "supplier", l: "Fornecedor" },
  { k: "total_value", l: "Valor" },
];

function toggleSort(key: keyof VeiculoRow) {
  if (sortKey.value === key) sortDir.value = sortDir.value === "asc" ? "desc" : "asc";
  else { sortKey.value = key; sortDir.value = "desc"; }
}
</script>

<template>
  <div class="a-in overflow-hidden rounded-2xl border bg-card shadow-sm">
    <!-- Header -->
    <div class="flex flex-wrap items-center gap-3 border-b p-5">
      <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-500/15">
        <Truck class="h-5 w-5 text-blue-600" />
      </div>
      <div class="min-w-0">
        <div class="font-mono text-sm font-extrabold text-foreground">{{ plate.plate }}</div>
        <div class="truncate text-[11px] text-muted-foreground">{{ plate.model || "Sem modelo" }} · {{ plate.category }}</div>
      </div>
      <div class="ml-auto flex items-center gap-5">
        <div class="text-right">
          <div class="text-[10px] uppercase tracking-wider text-muted-foreground">Total Gasto</div>
          <div class="text-lg font-extrabold text-foreground">{{ formatBRL(plate.total) }}</div>
        </div>
        <div class="hidden text-right sm:block">
          <div class="text-[10px] uppercase tracking-wider text-muted-foreground">% Frota</div>
          <div class="text-sm font-bold text-blue-600">{{ fleetPct.toFixed(1) }}%</div>
        </div>
        <div class="hidden text-right sm:block">
          <div class="text-[10px] uppercase tracking-wider text-muted-foreground">Lançamentos</div>
          <div class="text-sm font-bold text-foreground">{{ plate.count }}</div>
        </div>
        <button class="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted" @click="open = !open">
          <ChevronUp v-if="open" class="h-4 w-4" />
          <ChevronDown v-else class="h-4 w-4" />
        </button>
      </div>
    </div>

    <!-- KPIs -->
    <div class="grid grid-cols-3 gap-3 p-5">
      <div class="rounded-xl border border-amber-100 bg-amber-50 p-3 dark:border-amber-500/20 dark:bg-amber-500/10">
        <div class="mb-1 flex items-center gap-1.5">
          <Fuel class="h-3.5 w-3.5 text-amber-600" />
          <span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Abastecimento</span>
        </div>
        <div class="flex items-end justify-between">
          <span class="text-sm font-extrabold text-foreground">{{ fmtShort(plate.fuel) }}</span>
          <span class="text-[10px] font-semibold text-muted-foreground">{{ pct(plate.fuel) }}</span>
        </div>
      </div>
      <div class="rounded-xl border border-red-100 bg-red-50 p-3 dark:border-red-500/20 dark:bg-red-500/10">
        <div class="mb-1 flex items-center gap-1.5">
          <Wrench class="h-3.5 w-3.5 text-red-600" />
          <span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Manutenção</span>
        </div>
        <div class="flex items-end justify-between">
          <span class="text-sm font-extrabold text-foreground">{{ fmtShort(plate.maint) }}</span>
          <span class="text-[10px] font-semibold text-muted-foreground">{{ pct(plate.maint) }}</span>
        </div>
      </div>
      <div class="rounded-xl border border-emerald-100 bg-emerald-50 p-3 dark:border-emerald-500/20 dark:bg-emerald-500/10">
        <div class="mb-1 flex items-center gap-1.5">
          <Settings2 class="h-3.5 w-3.5 text-emerald-600" />
          <span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Operacional</span>
        </div>
        <div class="flex items-end justify-between">
          <span class="text-sm font-extrabold text-foreground">{{ fmtShort(plate.op) }}</span>
          <span class="text-[10px] font-semibold text-muted-foreground">{{ pct(plate.op) }}</span>
        </div>
      </div>
    </div>

    <div v-if="open" class="space-y-5 px-5 pb-5">
      <!-- Gráficos -->
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div class="rounded-xl border p-3">
          <p class="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Distribuição por Tipo</p>
          <div v-if="donutData.length > 0" class="h-[180px]"><Doughnut :data="donutChart" :options="donutOptions" /></div>
          <div v-else class="flex h-[180px] items-center justify-center text-xs text-muted-foreground">Sem dados</div>
        </div>
        <div class="rounded-xl border p-3 lg:col-span-2">
          <p class="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Evolução Mensal</p>
          <div v-if="monthSeries.length > 0" class="h-[180px]"><Bar :data="barChart" :options="barOptions" /></div>
          <div v-else class="flex h-[180px] items-center justify-center text-xs text-muted-foreground">Sem dados</div>
        </div>
      </div>

      <!-- Detalhamento por categoria de custo -->
      <div class="rounded-xl border p-4">
        <p class="mb-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Detalhamento por Categoria de Custo</p>
        <div class="space-y-2">
          <div v-for="(c, i) in catBreakdown" :key="c.name" class="flex items-center gap-3">
            <span class="w-32 truncate text-xs text-muted-foreground" :title="c.name">{{ c.name }}</span>
            <div class="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                class="h-full rounded-full transition-all duration-500"
                :style="{ width: `${c.pct}%`, backgroundColor: CATEGORY_PALETTE[i % CATEGORY_PALETTE.length] }"
              />
            </div>
            <span class="w-28 text-right text-xs font-bold text-foreground">{{ formatBRL(c.value) }}</span>
            <span class="w-12 text-right text-[10px] text-muted-foreground">{{ c.pct.toFixed(1) }}%</span>
          </div>
          <p v-if="catBreakdown.length === 0" class="py-2 text-center text-xs text-muted-foreground">Nenhum detalhamento</p>
        </div>
      </div>

      <!-- Histórico de lançamentos -->
      <div class="rounded-xl border p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Histórico de Lançamentos</p>
          <div class="relative">
            <Search class="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
            <input v-model="search" type="text" placeholder="Buscar..." class="ui-input w-44 py-1.5 pl-7 text-xs" />
          </div>
        </div>
        <div class="scrollbar-brand overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-muted/50">
                <th
                  v-for="col in columns" :key="col.k"
                  class="cursor-pointer select-none whitespace-nowrap px-2 py-2 text-left font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
                  @click="toggleSort(col.k)"
                >
                  <div class="flex items-center gap-1">
                    {{ col.l }}
                    <ChevronUp v-if="sortKey !== col.k" class="h-3 w-3 text-muted-foreground/40" />
                    <ChevronUp v-else-if="sortDir === 'asc'" class="h-3 w-3 text-blue-500" />
                    <ChevronDown v-else class="h-3 w-3 text-blue-500" />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(r, i) in visibleHistory" :key="r.id || i"
                class="border-b transition-colors hover:bg-blue-50/30 dark:hover:bg-blue-500/10"
                :class="i % 2 !== 0 && 'bg-muted/30'"
              >
                <td class="whitespace-nowrap px-2 py-2 text-muted-foreground">{{ formatDate(r.date) }}</td>
                <td class="whitespace-nowrap px-2 py-2">
                  <span
                    class="rounded px-1.5 py-0.5 text-[10px] font-bold"
                    :style="{ color: MODULE_COLORS[r._type || ''], backgroundColor: (MODULE_COLORS[r._type || ''] || '#94a3b8') + '1a' }"
                  >{{ r._type }}</span>
                </td>
                <td class="max-w-[160px] truncate px-2 py-2 text-muted-foreground" :title="getDescricao(r)">{{ getDescricao(r) }}</td>
                <td class="max-w-[120px] truncate px-2 py-2 text-muted-foreground">{{ getCostCategory(r) }}</td>
                <td class="max-w-[140px] truncate px-2 py-2 text-muted-foreground" :title="r.supplier">{{ r.supplier || "—" }}</td>
                <td class="whitespace-nowrap px-2 py-2 text-right font-bold text-foreground">{{ formatBRL(r.total_value) }}</td>
              </tr>
              <tr v-if="visibleHistory.length === 0">
                <td colspan="6" class="py-6 text-center text-muted-foreground">Nenhum lançamento</td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="border-t-2 bg-muted/50">
                <td colspan="5" class="px-2 py-2 text-[10px] font-bold uppercase tracking-wider text-foreground">
                  Total ({{ history.length }} lançamentos)
                </td>
                <td class="px-2 py-2 text-right font-bold text-foreground">{{ formatBRL(historyTotal) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <button
          v-if="history.length > HISTORY_LIMIT"
          class="mt-2 w-full rounded-lg py-1.5 text-[11px] font-semibold text-blue-600 transition-colors hover:bg-blue-50 dark:hover:bg-blue-500/10"
          @click="showAll = !showAll"
        >
          {{ showAll ? "Ver menos" : `Ver todos os ${history.length} lançamentos` }}
        </button>
      </div>
    </div>
  </div>
</template>
