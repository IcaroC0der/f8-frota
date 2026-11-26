<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { Fuel, Wrench, DollarSign, Truck, BarChart2, FileCheck2, Receipt, TrendingUp, ArrowRight } from "lucide-vue-next";
import { vehicles, fuelRecords, maintenanceRecords, operationalCostRecords, billingRecords, vehicleDocuments } from "@/services/api";
import { formatBRL, formatNum, currentMonthRange } from "@/lib/utils";
import { getDocStatus, STATUS } from "@/lib/documentStatus";
import Spinner from "@/components/ui/Spinner.vue";

const modules = [
  { label: "Veículos", path: "/veiculos", icon: Truck, desc: "Cadastro e frota" },
  { label: "Documentos", path: "/documentos", icon: FileCheck2, desc: "IPVA e taxas" },
  { label: "Faturamento", path: "/faturamento", icon: Receipt, desc: "Receitas e rentabilidade" },
  { label: "Abastecimento", path: "/abastecimentos", icon: Fuel, desc: "Consumo e postos" },
  { label: "Manutenção", path: "/manutencao", icon: Wrench, desc: "Preventiva e corretiva" },
  { label: "Operacional", path: "/custos-operacionais", icon: DollarSign, desc: "Despesas gerais" },
  { label: "Análises", path: "/analises", icon: BarChart2, desc: "Inteligência da frota" },
];

const loading = ref(true);
const fuel = ref<any[]>([]);
const maint = ref<any[]>([]);
const oper = ref<any[]>([]);
const billings = ref<any[]>([]);
const docs = ref<any[]>([]);
const fleet = ref<any[]>([]);
const period = ref<"month" | "30d" | "all">("month");

onMounted(async () => {
  try {
    [fuel.value, maint.value, oper.value, billings.value, docs.value, fleet.value] = await Promise.all([
      fuelRecords.list({ limit: 10000 }),
      maintenanceRecords.list({ limit: 10000 }),
      operationalCostRecords.list({ limit: 10000 }),
      billingRecords.list({ limit: 10000 }),
      vehicleDocuments.list({ limit: 5000 }),
      vehicles.list({ limit: 1000 }),
    ]);
  } finally {
    loading.value = false;
  }
});

const since = computed(() => {
  if (period.value === "all") return null;
  if (period.value === "month") return currentMonthRange().from;
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().slice(0, 10);
});
const inPeriod = (arr: any[]) => (since.value ? arr.filter((r) => (r.date ?? "") >= since.value!) : arr);

const kpis = computed(() => {
  const maintP = inPeriod(maint.value);
  const opP = inPeriod(oper.value);
  const fuelP = inPeriod(fuel.value);
  const billP = inPeriod(billings.value);
  const today = new Date();

  const totalFuelCost = fuelP.reduce((s, r) => s + Number(r.total_value || 0), 0);
  const totalMaintCost = maintP.reduce((s, r) => s + Number(r.total_value || 0), 0);
  const totalOpCost = opP.reduce((s, r) => s + Number(r.total_value || 0), 0);
  const totalCusto = totalFuelCost + totalMaintCost + totalOpCost;
  const totalFaturamento = billP.reduce((s, r) => s + Number(r.valor_faturado || 0), 0);
  const resultado = totalFaturamento - totalCusto;

  const docsPendentes = docs.value.filter(d => {
    const st = getDocStatus(d, today);
    return st === STATUS.VENCIDO || st === STATUS.VENCENDO;
  }).length;

  return {
    activeVehicles: fleet.value.filter((v) => v.is_active !== false).length,
    totalAbastecido: fuelP.reduce((s, r) => s + Number(r.quantity || 0), 0),
    custoOperacional: totalOpCost,
    custoManutencoes: totalMaintCost,
    totalFaturamento,
    resultado,
    docsPendentes,
  };
});

const now = new Date();
const greeting = now.getHours() < 12 ? "Bom dia" : now.getHours() < 18 ? "Boa tarde" : "Boa noite";
const dateLabel = now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
</script>

<template>
  <div class="w-full p-6 md:p-8 space-y-8">
    <!-- Saudação no padrão F-Way / Radarf8 -->
    <div class="a-in flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">{{ greeting }}, bem-vindo ao F-Way Frota</h1>
        <p class="mt-1 text-xs uppercase tracking-wider text-muted-foreground font-semibold capitalize">{{ dateLabel }}</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Período:</span>
        <select v-model="period" class="ui-input h-9 w-auto text-xs font-medium">
          <option value="month">Este mês</option>
          <option value="30d">Últimos 30 dias</option>
          <option value="all">Todo o histórico</option>
        </select>
      </div>
    </div>

    <!-- Cards de Acesso Rápido -->
    <div>
      <p class="f8-stat-label mb-3">Módulos do Sistema</p>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
        <RouterLink
          v-for="(m, i) in modules"
          :key="m.label"
          :to="m.path"
          class="a-in group flex flex-col items-center justify-center gap-2.5 rounded-xl border border-border bg-card p-4 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-brand-500 hover:shadow-card"
          :style="{ animationDelay: `${i * 0.04}s` }"
        >
          <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500/15 text-ink dark:text-brand-500 transition-all duration-200 group-hover:bg-brand-500 group-hover:text-ink group-hover:scale-105 shadow-sm">
            <component :is="m.icon" class="h-6 w-6" />
          </div>
          <div>
            <span class="block text-xs font-bold text-foreground leading-tight">{{ m.label }}</span>
            <span class="block text-[10px] text-muted-foreground mt-0.5 leading-tight">{{ m.desc }}</span>
          </div>
        </RouterLink>
      </div>
    </div>

    <!-- Resumo da Frota (KPIs) -->
    <div class="a-in rounded-xl border border-border bg-card p-6 shadow-sm" style="animation-delay: 0.15s">
      <div class="mb-5 flex items-center justify-between">
        <div>
          <h2 class="text-base font-extrabold text-foreground">Indicadores Operacionais</h2>
          <p class="text-xs text-muted-foreground">Consolidado da frota no período selecionado</p>
        </div>
      </div>

      <div v-if="loading" class="flex justify-center py-8"><Spinner /></div>
      <div v-else class="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <div class="flex items-center gap-3.5 rounded-xl border border-border/80 bg-muted/30 p-4">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info"><Truck class="h-5 w-5" /></div>
          <div class="min-w-0">
            <p class="f8-stat text-xl md:text-2xl">{{ formatNum(kpis.activeVehicles) }}</p>
            <p class="f8-stat-label">Veículos Ativos</p>
          </div>
        </div>

        <div class="flex items-center gap-3.5 rounded-xl border border-border/80 bg-muted/30 p-4">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600"><Fuel class="h-5 w-5" /></div>
          <div class="min-w-0">
            <p class="f8-stat text-xl md:text-2xl">{{ formatNum(Math.round(kpis.totalAbastecido)) }} L</p>
            <p class="f8-stat-label">Abastecido</p>
          </div>
        </div>

        <RouterLink to="/faturamento" class="group flex items-center gap-3.5 rounded-xl border border-border/80 bg-muted/30 p-4 transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/5">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600"><Receipt class="h-5 w-5" /></div>
          <div class="min-w-0">
            <p class="f8-stat text-lg md:text-xl text-emerald-600 truncate">{{ formatBRL(kpis.totalFaturamento) }}</p>
            <p class="f8-stat-label">Receita Faturada</p>
          </div>
        </RouterLink>

        <div class="flex items-center gap-3.5 rounded-xl border border-border/80 bg-muted/30 p-4">
          <div
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            :class="kpis.resultado >= 0 ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'"
          >
            <TrendingUp class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <p
              class="f8-stat text-lg md:text-xl truncate"
              :class="kpis.resultado >= 0 ? 'text-emerald-600' : 'text-rose-600'"
            >
              {{ formatBRL(kpis.resultado) }}
            </p>
            <p class="f8-stat-label">Resultado Líquido</p>
          </div>
        </div>

        <div class="flex items-center gap-3.5 rounded-xl border border-border/80 bg-muted/30 p-4">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600"><DollarSign class="h-5 w-5" /></div>
          <div class="min-w-0">
            <p class="f8-stat text-lg md:text-xl truncate">{{ formatBRL(kpis.custoOperacional) }}</p>
            <p class="f8-stat-label">Desp. Operacionais</p>
          </div>
        </div>

        <RouterLink to="/documentos" class="group flex items-center gap-3.5 rounded-xl border border-border/80 bg-muted/30 p-4 transition-colors hover:border-indigo-500/50 hover:bg-indigo-500/5">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600"><FileCheck2 class="h-5 w-5" /></div>
          <div class="min-w-0">
            <p class="f8-stat text-xl md:text-2xl text-indigo-600">{{ kpis.docsPendentes }}</p>
            <p class="f8-stat-label">Docs Pendentes</p>
          </div>
        </RouterLink>
      </div>
    </div>

    <!-- Banner F-Way CTA -->
    <div class="a-in relative overflow-hidden rounded-2xl border border-sidebar-border bg-ink p-6 text-white shadow-sm" style="animation-delay: 0.25s">
      <div class="pointer-events-none absolute right-10 top-1/2 h-64 w-64 -translate-y-1/2 rounded-full bg-brand-500/15 blur-3xl" />
      <div class="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span class="inline-block rounded-md bg-brand-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ink mb-2">
            F-Way Inteligência
          </span>
          <h3 class="text-xl font-extrabold tracking-tight text-white">Análise Operacional e Financeira em Tempo Real</h3>
          <p class="mt-1 text-xs text-white/70 max-w-xl">
            Acompanhe indicadores de custo por quilômetro (R$/KM), rentabilidade por veículo e médias de consumo de combustível.
          </p>
          <div class="mt-4 flex items-center gap-3">
            <RouterLink
              to="/analises"
              class="inline-flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-xs font-bold text-ink transition-all duration-150 hover:bg-brand-600 shadow-sm"
            >
              <BarChart2 class="h-4 w-4" /> Acessar Análises
            </RouterLink>
            <RouterLink
              to="/relatorio/veiculos"
              class="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition-all duration-150 hover:bg-white/10"
            >
              Relatório por Veículo <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
          </div>
        </div>
        <div class="hidden lg:flex items-center gap-4 text-5xl opacity-40 select-none">
          <span>🚛</span>
          <span>⛽</span>
        </div>
      </div>
    </div>
  </div>
</template>
