<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import {
  Receipt, Plus, DollarSign, Route, PackageCheck, TrendingUp, TrendingDown,
  Search, X, Download, Pencil, Trash2, ArrowUpRight, ArrowDownRight, Equal, Car
} from "lucide-vue-next";
import {
  billingRecords, vehicles, fuelRecords, maintenanceRecords, operationalCostRecords,
  type BillingRecord, type Vehicle, type FuelRecord, type MaintenanceRecord, type OperationalCostRecord
} from "@/services/api";
import { toast } from "vue-sonner";
import { useResource } from "@/composables/useResource";
import { formatBRL, formatNum, formatDate, currentMonthRange } from "@/lib/utils";
import { exportFaturamentoPDF } from "@/lib/exportFaturamentoPDF";
import PageHeader from "@/components/ui/PageHeader.vue";
import Modal from "@/components/ui/Modal.vue";
import Button from "@/components/ui/Button.vue";
import FormField from "@/components/ui/FormField.vue";
import Spinner from "@/components/ui/Spinner.vue";

const { items, loading, saving, fetchAll, create, update, remove } = useResource<BillingRecord>(
  billingRecords,
  { created: "Faturamento lançado!", updated: "Faturamento atualizado!", removed: "Faturamento excluído!" }
);

const vehicleList = ref<Vehicle[]>([]);
const fuels = ref<FuelRecord[]>([]);
const maints = ref<MaintenanceRecord[]>([]);
const opers = ref<OperationalCostRecord[]>([]);

const isModalOpen = ref(false);
const editingId = ref<string | null>(null);
const deleteId = ref<string | null>(null);

const PAGE_SIZE = 10;
const currentPage = ref(1);
const search = ref("");
// Visão padrão: mês corrente (a "Limpar" volta para todo o período).
const month = currentMonthRange();
const filters = reactive({ from: month.from, to: month.to, plate: "all", cliente: "all" });

const form = reactive({
  date: new Date().toISOString().slice(0, 10),
  plate: "",
  vehicle_model: "",
  category_name: "",
  km_rodado: "" as string | number,
  num_viagens: "" as string | number,
  qt_entregue: "" as string | number,
  valor_frete: "" as string | number,
  valor_faturado: "" as string | number,
  daily_expenses: "" as string | number,
  helper_name: "",
  km_inicial: "" as string | number,
  km_final: "" as string | number,
  tipo_carga: "",
  motorista: "",
  cliente: "",
  tipo_operacao: "",
  nota_numero: "",
  observation: "",
});

onMounted(async () => {
  await Promise.all([
    fetchAll(),
    vehicles.list({ limit: 1000 }).then((v) => (vehicleList.value = v)),
    fuelRecords.list({ limit: 10000 }).then((f) => (fuels.value = f)),
    maintenanceRecords.list({ limit: 10000 }).then((m) => (maints.value = m)),
    operationalCostRecords.list({ limit: 10000 }).then((o) => (opers.value = o)),
  ]);
});

const vehByPlate = computed(() => {
  const m: Record<string, Vehicle> = {};
  for (const v of vehicleList.value) if (v.plate) m[v.plate] = v;
  return m;
});

const filtered = computed(() => {
  return items.value.filter((r) => {
    if (filters.from && (r.date ?? "") < filters.from) return false;
    if (filters.to && (r.date ?? "") > filters.to) return false;
    if (filters.plate !== "all" && r.plate !== filters.plate) return false;
    if (filters.cliente !== "all" && (r.cliente || "") !== filters.cliente) return false;
    if (search.value.trim()) {
      const q = search.value.toLowerCase();
      const match =
        (r.plate || "").toLowerCase().includes(q) ||
        (r.cliente || "").toLowerCase().includes(q) ||
        (r.motorista || "").toLowerCase().includes(q) ||
        (r.nota_numero || "").toLowerCase().includes(q) ||
        (r.tipo_carga || "").toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });
});

const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const pagedRecords = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE;
  return filtered.value.slice(start, start + PAGE_SIZE);
});

const plateList = computed(() => [...new Set(items.value.map((r) => r.plate).filter((p): p is string => Boolean(p)))].sort());
const clientList = computed(() => [...new Set(items.value.map((r) => r.cliente).filter((c): c is string => Boolean(c)))].sort());

// Custos no período filtrado
const custoTotal = computed(() => {
  const inPeriod = (d?: string | null) => {
    if (!d) return true;
    if (filters.from && d < filters.from) return false;
    if (filters.to && d > filters.to) return false;
    return true;
  };
  const matchPlate = (p?: string | null) => filters.plate === "all" || p === filters.plate;

  const fC = fuels.value.filter((r) => inPeriod(r.date) && matchPlate(r.plate)).reduce((s, r) => s + (Number(r.total_value) || 0), 0);
  const mC = maints.value.filter((r) => inPeriod(r.date) && matchPlate(r.plate)).reduce((s, r) => s + (Number(r.total_value) || 0), 0);
  const oC = opers.value.filter((r) => inPeriod(r.date) && matchPlate(r.plate)).reduce((s, r) => s + (Number(r.total_value) || 0), 0);
  return fC + mC + oC;
});

// Estatísticas dos cards
const stats = computed(() => {
  const receita = filtered.value.reduce((s, r) => s + (Number(r.valor_faturado) || 0), 0);
  const frete = filtered.value.reduce((s, r) => s + (Number(r.valor_frete) || 0), 0);
  const km = filtered.value.reduce((s, r) => s + (Number(r.km_rodado) || 0), 0);
  const viagens = filtered.value.reduce((s, r) => s + (Number(r.num_viagens) || 0), 0);
  const entregas = filtered.value.reduce((s, r) => s + (Number(r.qt_entregue) || 0), 0);
  const resultado = receita - custoTotal.value;
  const margem = receita > 0 ? (resultado / receita) * 100 : 0;
  return { receita, frete, km, viagens, entregas, resultado, margem };
});

// Rentabilidade agrupada por veículo
const rentabilidade = computed(() => {
  const map: Record<string, { plate: string; model: string; category: string; receita: number; custo: number; km: number; viagens: number }> = {};

  const inPeriod = (d?: string | null) => {
    if (!d) return true;
    if (filters.from && d < filters.from) return false;
    if (filters.to && d > filters.to) return false;
    return true;
  };

  // Preenche base a partir dos veículos ativos ou lançamentos
  for (const v of vehicleList.value) {
    if (filters.plate !== "all" && v.plate !== filters.plate) continue;
    map[v.plate] = {
      plate: v.plate,
      model: v.vehicle_model || "",
      category: v.category_name || "",
      receita: 0,
      custo: 0,
      km: 0,
      viagens: 0,
    };
  }

  // Soma faturamento
  for (const r of filtered.value) {
    if (!map[r.plate]) {
      map[r.plate] = {
        plate: r.plate,
        model: r.vehicle_model || vehByPlate.value[r.plate]?.vehicle_model || "",
        category: r.category_name || vehByPlate.value[r.plate]?.category_name || "",
        receita: 0,
        custo: 0,
        km: 0,
        viagens: 0,
      };
    }
    map[r.plate].receita += Number(r.valor_faturado) || 0;
    map[r.plate].km += Number(r.km_rodado) || 0;
    map[r.plate].viagens += Number(r.num_viagens) || 0;
  }

  // Soma custos (abastecimento, manutenção, operacional)
  for (const f of fuels.value) {
    if (inPeriod(f.date) && map[f.plate]) map[f.plate].custo += Number(f.total_value) || 0;
  }
  for (const m of maints.value) {
    if (inPeriod(m.date) && map[m.plate]) map[m.plate].custo += Number(m.total_value) || 0;
  }
  for (const o of opers.value) {
    if (inPeriod(o.date) && o.plate && map[o.plate]) map[o.plate].custo += Number(o.total_value) || 0;
  }

  return Object.values(map)
    .map((r) => {
      const resultado = r.receita - r.custo;
      const margem = r.receita > 0 ? (resultado / r.receita) * 100 : 0;
      return { ...r, resultado, margem };
    })
    .sort((a, b) => b.resultado - a.resultado);
});

const rentabilidadeTotal = computed(() => {
  const tRec = rentabilidade.value.reduce((s, r) => s + r.receita, 0);
  const tCus = rentabilidade.value.reduce((s, r) => s + r.custo, 0);
  const tRes = tRec - tCus;
  const tMargem = tRec > 0 ? (tRes / tRec) * 100 : 0;
  return { receita: tRec, custo: tCus, resultado: tRes, margem: tMargem };
});

const hasActiveFilters = computed(() =>
  !!filters.from || !!filters.to || filters.plate !== "all" || filters.cliente !== "all" || !!search.value.trim()
);

function clearFilters() {
  filters.from = "";
  filters.to = "";
  filters.plate = "all";
  filters.cliente = "all";
  search.value = "";
  currentPage.value = 1;
}

function handlePlateChange(plate: string) {
  form.plate = plate;
  const v = vehByPlate.value[plate];
  if (v) {
    form.vehicle_model = v.vehicle_model || "";
    form.category_name = v.category_name || "";
  }
}

function openCreate() {
  editingId.value = null;
  Object.assign(form, {
    date: new Date().toISOString().slice(0, 10),
    plate: "",
    vehicle_model: "",
    category_name: "",
    km_rodado: "",
    num_viagens: "",
    qt_entregue: "",
    valor_frete: "",
    valor_faturado: "",
    daily_expenses: "",
    helper_name: "",
    km_inicial: "",
    km_final: "",
    tipo_carga: "",
    motorista: "",
    cliente: "",
    tipo_operacao: "",
    nota_numero: "",
    observation: "",
  });
  isModalOpen.value = true;
}

function openEdit(r: BillingRecord) {
  editingId.value = r.id;
  Object.assign(form, {
    date: r.date ? r.date.slice(0, 10) : "",
    plate: r.plate,
    vehicle_model: r.vehicle_model || "",
    category_name: r.category_name || "",
    km_rodado: r.km_rodado ?? "",
    num_viagens: r.num_viagens ?? "",
    qt_entregue: r.qt_entregue ?? "",
    valor_frete: r.valor_frete ?? "",
    valor_faturado: r.valor_faturado,
    daily_expenses: r.daily_expenses ?? "",
    helper_name: r.helper_name || "",
    km_inicial: r.km_inicial ?? "",
    km_final: r.km_final ?? "",
    tipo_carga: r.tipo_carga || "",
    motorista: r.motorista || "",
    cliente: r.cliente || "",
    tipo_operacao: r.tipo_operacao || "",
    nota_numero: r.nota_numero || "",
    observation: r.observation || "",
  });
  isModalOpen.value = true;
}

const num = (v: string | number) => (v === "" ? null : Number(v));

async function handleSave() {
  const kmInicial = num(form.km_inicial);
  const kmFinal = num(form.km_final);
  if (kmInicial !== null && kmFinal !== null && kmFinal < kmInicial) {
    return toast.error("KM final não pode ser menor que o KM inicial");
  }
  // KM rodado vem da diferença quando não foi informado à mão.
  const kmRodado = num(form.km_rodado) ?? (kmInicial !== null && kmFinal !== null ? kmFinal - kmInicial : null);
  const payload = {
    ...form,
    km_inicial: kmInicial,
    km_final: kmFinal,
    daily_expenses: num(form.daily_expenses),
    helper_name: form.helper_name.trim() || null,
    km_rodado: kmRodado,
    num_viagens: form.num_viagens === "" ? null : Number(form.num_viagens),
    qt_entregue: form.qt_entregue === "" ? null : Number(form.qt_entregue),
    valor_frete: form.valor_frete === "" ? null : Number(form.valor_frete),
    valor_faturado: Number(form.valor_faturado) || 0,
  };
  if (editingId.value) {
    await update(editingId.value, payload);
  } else {
    await create(payload);
  }
  isModalOpen.value = false;
}

async function handleDelete() {
  if (!deleteId.value) return;
  await remove(deleteId.value);
  deleteId.value = null;
}

function handleExportPDF() {
  exportFaturamentoPDF({
    filtered: filtered.value,
    rentabilidade: rentabilidade.value,
    custoTotal: custoTotal.value,
    filters,
  });
}
</script>

<template>
  <div class="w-full p-6 md:p-10 space-y-6">
    <PageHeader
      title="Faturamento e Rentabilidade"
      subtitle="Controle de receitas por veículo, fretes e resultado operacional da frota"
      :icon="Receipt"
    >
      <template #actions>
        <div class="flex items-center gap-2.5">
          <Button variant="outline" @click="handleExportPDF" class="gap-2">
            <Download class="w-4 h-4" />
            Exportar PDF
          </Button>
          <Button variant="default" @click="openCreate" class="gap-2 shadow-sm">
            <Plus class="w-4 h-4" />
            Novo Faturamento
          </Button>
        </div>
      </template>
    </PageHeader>

    <!-- Summary Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
      <div class="bg-card border border-border rounded-xl shadow-sm p-4 flex items-center gap-3.5">
        <div class="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
          <DollarSign class="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <p class="f8-stat-label">Receita Faturada</p>
          <p class="f8-stat text-lg md:text-xl text-emerald-600 mt-0.5 truncate">{{ formatBRL(stats.receita) }}</p>
        </div>
      </div>

      <div class="bg-card border border-border rounded-xl shadow-sm p-4 flex items-center gap-3.5">
        <div class="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-600 flex items-center justify-center shrink-0">
          <TrendingUp class="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <p class="f8-stat-label">Frete</p>
          <p class="f8-stat text-lg md:text-xl text-teal-600 mt-0.5 truncate">{{ formatBRL(stats.frete) }}</p>
        </div>
      </div>

      <div class="bg-card border border-border rounded-xl shadow-sm p-4 flex items-center gap-3.5">
        <div class="w-10 h-10 rounded-xl bg-info/15 text-info flex items-center justify-center shrink-0">
          <Route class="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <p class="f8-stat-label">KM Rodado</p>
          <p class="f8-stat text-lg md:text-xl mt-0.5 truncate">{{ formatNum(stats.km) }}</p>
          <p class="text-[10px] text-muted-foreground mt-0.5">{{ stats.viagens }} viagens</p>
        </div>
      </div>

      <div class="bg-card border border-border rounded-xl shadow-sm p-4 flex items-center gap-3.5">
        <div class="w-10 h-10 rounded-xl bg-violet-500/15 text-violet-600 flex items-center justify-center shrink-0">
          <PackageCheck class="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <p class="f8-stat-label">Entregas</p>
          <p class="f8-stat text-lg md:text-xl mt-0.5 truncate">{{ formatNum(stats.entregas) }}</p>
        </div>
      </div>

      <div class="bg-card border border-border rounded-xl shadow-sm p-4 flex items-center gap-3.5">
        <div class="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0">
          <TrendingDown class="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <p class="f8-stat-label">Custo Frota</p>
          <p class="f8-stat text-lg md:text-xl text-rose-600 mt-0.5 truncate">{{ formatBRL(custoTotal) }}</p>
          <p class="text-[10px] text-muted-foreground mt-0.5">no período</p>
        </div>
      </div>

      <div class="bg-card border border-border rounded-xl shadow-sm p-4 flex items-center gap-3.5">
        <div
          class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          :class="stats.resultado >= 0 ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'"
        >
          <component :is="stats.resultado >= 0 ? TrendingUp : TrendingDown" class="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <p class="f8-stat-label">Resultado</p>
          <p
            class="f8-stat text-lg md:text-xl mt-0.5 truncate"
            :class="stats.resultado >= 0 ? 'text-emerald-600' : 'text-rose-600'"
          >
            {{ formatBRL(stats.resultado) }}
          </p>
          <p class="text-[10px] text-muted-foreground mt-0.5">{{ stats.margem.toFixed(1) }}% margem</p>
        </div>
      </div>
    </div>

    <!-- Tabela de Rentabilidade -->
    <div class="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
      <div class="flex items-center gap-2 p-4 border-b border-border bg-muted/30">
        <ArrowUpRight class="w-4 h-4 text-emerald-600" />
        <h3 class="text-sm font-bold text-foreground uppercase tracking-wider">Rentabilidade por Veículo</h3>
        <span class="text-xs text-muted-foreground">· Receita x Custo no período</span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead>
            <tr class="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              <th class="py-2.5 px-4">Veículo</th>
              <th class="py-2.5 px-3">Categoria</th>
              <th class="py-2.5 px-3 text-right">KM / Viagens</th>
              <th class="py-2.5 px-3 text-right text-emerald-600">Receita</th>
              <th class="py-2.5 px-3 text-right text-rose-600">Custo</th>
              <th class="py-2.5 px-3 text-right">Resultado</th>
              <th class="py-2.5 px-3 text-right">Margem</th>
              <th class="py-2.5 px-3 text-center">Cobre?</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="rentabilidade.length === 0">
              <td colSpan="8" class="text-center py-8 text-slate-400 text-xs">
                Nenhum dado de faturamento no período.
              </td>
            </tr>
            <tr v-for="r in rentabilidade" :key="r.plate" class="hover:bg-slate-50/80 transition-colors">
              <td class="py-2.5 px-4">
                <span class="font-bold font-mono text-slate-800 tracking-wider">{{ r.plate }}</span>
                <span v-if="r.model" class="block text-[11px] text-slate-400 leading-tight">{{ r.model }}</span>
              </td>
              <td class="py-2.5 px-3 text-xs text-slate-500">{{ r.category || '—' }}</td>
              <td class="py-2.5 px-3 text-right text-xs tabular-nums text-slate-600">
                {{ formatNum(r.km) }} km <span class="text-slate-400">· {{ r.viagens }} v</span>
              </td>
              <td class="py-2.5 px-3 text-right text-xs font-semibold tabular-nums text-emerald-600">
                {{ formatBRL(r.receita) }}
              </td>
              <td class="py-2.5 px-3 text-right text-xs font-semibold tabular-nums text-rose-600">
                {{ formatBRL(r.custo) }}
              </td>
              <td
                class="py-2.5 px-3 text-right text-xs font-bold tabular-nums"
                :class="r.receita === 0 && r.custo === 0 ? 'text-slate-400' : r.resultado >= 0 ? 'text-emerald-600' : 'text-rose-600'"
              >
                {{ formatBRL(r.resultado) }}
              </td>
              <td
                class="py-2.5 px-3 text-right text-xs font-semibold tabular-nums"
                :class="r.resultado >= 0 ? 'text-emerald-600' : 'text-rose-600'"
              >
                {{ r.receita > 0 ? `${r.margem.toFixed(1)}%` : '—' }}
              </td>
              <td class="py-2.5 px-3 text-center">
                <Equal v-if="r.receita === 0 && r.custo === 0" class="w-4 h-4 text-slate-300 mx-auto" />
                <ArrowUpRight v-else-if="r.receita > 0 && r.resultado >= 0" class="w-4 h-4 text-emerald-500 mx-auto" />
                <ArrowDownRight v-else class="w-4 h-4 text-rose-500 mx-auto" />
              </td>
            </tr>
          </tbody>
          <tfoot v-if="rentabilidade.length > 0">
            <tr class="bg-slate-50/80 border-t-2 border-slate-200">
              <td colSpan="3" class="py-3 px-4 text-xs font-bold uppercase tracking-wider text-slate-600">
                Total Geral
              </td>
              <td class="py-3 px-3 text-right text-xs font-bold tabular-nums text-emerald-700">
                {{ formatBRL(rentabilidadeTotal.receita) }}
              </td>
              <td class="py-3 px-3 text-right text-xs font-bold tabular-nums text-rose-700">
                {{ formatBRL(rentabilidadeTotal.custo) }}
              </td>
              <td
                class="py-3 px-3 text-right text-xs font-extrabold tabular-nums"
                :class="rentabilidadeTotal.resultado >= 0 ? 'text-emerald-700' : 'text-rose-700'"
              >
                {{ formatBRL(rentabilidadeTotal.resultado) }}
              </td>
              <td
                class="py-3 px-3 text-right text-xs font-bold tabular-nums"
                :class="rentabilidadeTotal.resultado >= 0 ? 'text-emerald-700' : 'text-rose-700'"
              >
                {{ rentabilidadeTotal.receita > 0 ? `${rentabilidadeTotal.margem.toFixed(1)}%` : '—' }}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>

    <!-- Filtros e Lançamentos -->
    <div class="bg-card border border-border rounded-xl p-4 shadow-sm space-y-3">
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2">
          <Receipt class="w-4 h-4 text-primary" />
          <h3 class="font-bold text-foreground text-sm uppercase tracking-wider">Lançamentos de Faturamento</h3>
          <span class="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-semibold">
            {{ filtered.length }}
          </span>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <div class="relative">
            <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input
              v-model="search"
              placeholder="Buscar cliente, placa, nota..."
              class="ui-input pl-8 h-8 text-xs w-48"
            />
          </div>
          <input
            type="date"
            v-model="filters.from"
            class="ui-input h-8 text-xs w-auto"
          />
          <input
            type="date"
            v-model="filters.to"
            class="ui-input h-8 text-xs w-auto"
          />
          <select v-model="filters.plate" class="ui-input h-8 text-xs w-auto">
            <option value="all">Todas as placas</option>
            <option v-for="p in plateList" :key="p" :value="p">{{ p }}</option>
          </select>
          <select v-model="filters.cliente" class="ui-input h-8 text-xs w-auto">
            <option value="all">Todos os clientes</option>
            <option v-for="c in clientList" :key="c" :value="c">{{ c }}</option>
          </select>
          <Button
            v-if="hasActiveFilters"
            variant="ghost"
            size="sm"
            @click="clearFilters"
            class="h-8 text-xs gap-1 text-muted-foreground hover:text-destructive"
          >
            <X class="w-3.5 h-3.5" />
            Limpar
          </Button>
        </div>
      </div>

      <div v-if="loading" class="flex justify-center py-16">
        <Spinner />
      </div>
      <div v-else-if="filtered.length === 0" class="text-center py-12 text-slate-400 text-sm">
        Nenhum faturamento registrado no período.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead>
            <tr class="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              <th class="py-3 px-3">Data</th>
              <th class="py-3 px-3">Veículo</th>
              <th class="py-3 px-3">Cliente / Motorista</th>
              <th class="py-3 px-3">Carga / Operação</th>
              <th class="py-3 px-3 text-right">KM / Viagens</th>
              <th class="py-3 px-3 text-right">Entregas</th>
              <th class="py-3 px-3 text-right">Frete</th>
              <th class="py-3 px-3 text-right text-emerald-600">Faturado</th>
              <th class="py-3 px-3">Nota</th>
              <th class="py-3 px-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="r in pagedRecords" :key="r.id" class="hover:bg-slate-50/80 transition-colors">
              <td class="py-3 px-3 whitespace-nowrap text-slate-600 font-medium">
                {{ formatDate(r.date) }}
              </td>
              <td class="py-3 px-3 whitespace-nowrap">
                <div class="flex items-center gap-2">
                  <div class="w-7 h-7 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0 text-emerald-600">
                    <Car class="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span class="font-bold font-mono text-slate-800 tracking-wider">{{ r.plate }}</span>
                    <p v-if="r.vehicle_model || (r.plate && vehByPlate[r.plate]?.vehicle_model)" class="text-[11px] text-slate-400 leading-tight">
                      {{ r.vehicle_model || (r.plate ? vehByPlate[r.plate]?.vehicle_model : '') }}
                    </p>
                  </div>
                </div>
              </td>
              <td class="py-3 px-3">
                <span class="font-semibold text-slate-800">{{ r.cliente || '—' }}</span>
                <p v-if="r.motorista" class="text-xs text-slate-400">{{ r.motorista }}</p>
                <p v-if="r.helper_name" class="text-xs text-slate-400">Ajudante: {{ r.helper_name }}</p>
              </td>
              <td class="py-3 px-3 text-xs text-slate-600">
                <span>{{ r.tipo_carga || '—' }}</span>
                <span v-if="r.tipo_operacao" class="text-slate-400 block text-[11px]">{{ r.tipo_operacao }}</span>
              </td>
              <td class="py-3 px-3 text-right text-xs tabular-nums text-slate-600 whitespace-nowrap">
                {{ formatNum(r.km_rodado) }} km
                <span v-if="r.km_inicial != null && r.km_final != null" class="text-slate-400 block text-[11px]">
                  {{ formatNum(r.km_inicial) }} → {{ formatNum(r.km_final) }}
                </span>
                <span class="text-slate-400 block text-[11px]">{{ r.num_viagens || 0 }} vg</span>
              </td>
              <td class="py-3 px-3 text-right text-xs tabular-nums text-slate-600 whitespace-nowrap">
                {{ formatNum(r.qt_entregue) }}
              </td>
              <td class="py-3 px-3 text-right text-xs tabular-nums text-slate-600 whitespace-nowrap">
                {{ r.valor_frete ? formatBRL(r.valor_frete) : '—' }}
                <span v-if="r.daily_expenses" class="text-slate-400 block text-[11px]">Desp.: {{ formatBRL(r.daily_expenses) }}</span>
              </td>
              <td class="py-3 px-3 text-right font-bold text-sm tabular-nums text-emerald-600 whitespace-nowrap">
                {{ formatBRL(r.valor_faturado) }}
              </td>
              <td class="py-3 px-3 text-xs text-slate-500 whitespace-nowrap">
                {{ r.nota_numero || '—' }}
              </td>
              <td class="py-3 px-3 text-right whitespace-nowrap">
                <div class="flex items-center justify-end gap-1">
                  <button @click="openEdit(r)" class="p-1 text-slate-400 hover:text-blue-600 transition-colors" title="Editar">
                    <Pencil class="w-4 h-4" />
                  </button>
                  <button @click="deleteId = r.id" class="p-1 text-slate-400 hover:text-rose-600 transition-colors" title="Excluir">
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Paginação -->
      <div v-if="totalPages > 1" class="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
        <span>Mostrando página {{ currentPage }} de {{ totalPages }}</span>
        <div class="flex gap-1">
          <Button variant="outline" size="sm" :disabled="currentPage === 1" @click="currentPage--">
            Anterior
          </Button>
          <Button variant="outline" size="sm" :disabled="currentPage === totalPages" @click="currentPage++">
            Próxima
          </Button>
        </div>
      </div>
    </div>

    <!-- Modal Form -->
    <Modal
      :open="isModalOpen"
      :title="editingId ? 'Editar Faturamento' : 'Novo Faturamento'"
      @close="isModalOpen = false"
    >
      <form @submit.prevent="handleSave" class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <FormField label="Data" required>
            <input
              type="date"
              v-model="form.date"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
              required
            />
          </FormField>

          <FormField label="Veículo" required>
            <select
              :value="form.plate"
              @change="handlePlateChange(($event.target as HTMLSelectElement).value)"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
              required
            >
              <option value="">Selecione...</option>
              <option v-for="v in vehicleList" :key="v.id" :value="v.plate">
                {{ v.plate }} {{ v.vehicle_model ? `· ${v.vehicle_model}` : '' }}
              </option>
            </select>
          </FormField>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <FormField label="Cliente">
            <input
              v-model="form.cliente"
              placeholder="Nome do cliente"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>

          <FormField label="Motorista">
            <input
              v-model="form.motorista"
              placeholder="Nome do motorista"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <FormField label="Tipo de Carga">
            <input
              v-model="form.tipo_carga"
              placeholder="Ex: Seca, Frigorificada..."
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>

          <FormField label="Tipo de Operação">
            <input
              v-model="form.tipo_operacao"
              placeholder="Ex: Entrega, Transferência..."
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>
        </div>

        <div class="grid grid-cols-3 gap-3">
          <FormField label="KM Rodado">
            <input
              type="number"
              step="0.1"
              v-model="form.km_rodado"
              placeholder="0"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>

          <FormField label="KM Inicial">
            <input
              type="number"
              min="0"
              v-model="form.km_inicial"
              placeholder="0"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>

          <FormField label="KM Final">
            <input
              type="number"
              min="0"
              v-model="form.km_final"
              placeholder="0"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>

          <FormField label="Despesas Diárias (R$)">
            <input
              type="number"
              step="0.01"
              min="0"
              v-model="form.daily_expenses"
              placeholder="0,00"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>

          <FormField label="Nome do Ajudante">
            <input
              v-model="form.helper_name"
              placeholder="Nome do ajudante"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>

          <FormField label="Nº de Viagens">
            <input
              type="number"
              v-model="form.num_viagens"
              placeholder="1"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>

          <FormField label="Qt. Entregue">
            <input
              type="number"
              step="0.01"
              v-model="form.qt_entregue"
              placeholder="0"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>
        </div>

        <div class="grid grid-cols-3 gap-3">
          <FormField label="Valor Frete (R$)">
            <input
              type="number"
              step="0.01"
              v-model="form.valor_frete"
              placeholder="0,00"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>

          <FormField label="Valor Faturado (R$)" required>
            <input
              type="number"
              step="0.01"
              v-model="form.valor_faturado"
              placeholder="0,00"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300 font-bold text-emerald-700"
              required
            />
          </FormField>

          <FormField label="Número da Nota">
            <input
              v-model="form.nota_numero"
              placeholder="NF-e..."
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </FormField>
        </div>

        <FormField label="Observação">
          <textarea
            v-model="form.observation"
            rows="2"
            placeholder="Detalhes adicionais..."
            class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-300"
          ></textarea>
        </FormField>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button variant="ghost" type="button" @click="isModalOpen = false">Cancelar</Button>
          <Button variant="default" type="submit" :disabled="saving" class="bg-emerald-600 hover:bg-emerald-700">
            {{ editingId ? 'Salvar Alterações' : 'Lançar Faturamento' }}
          </Button>
        </div>
      </form>
    </Modal>

    <!-- Modal Delete -->
    <Modal :open="!!deleteId" title="Confirmar Exclusão" @close="deleteId = null">
      <div class="space-y-4">
        <p class="text-sm text-slate-600">
          Tem certeza de que deseja excluir este lançamento de faturamento?
        </p>
        <div class="flex justify-end gap-2">
          <Button variant="ghost" @click="deleteId = null">Cancelar</Button>
          <Button variant="destructive" @click="handleDelete" :disabled="saving">Excluir</Button>
        </div>
      </div>
    </Modal>
  </div>
</template>
