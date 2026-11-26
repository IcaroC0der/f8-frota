<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { CircleDot, Plus, AlertTriangle, Warehouse, Truck, ArrowLeftRight, History } from "lucide-vue-next";
import { toast } from "vue-sonner";
import {
  tires, tireMovements, vehicles,
  type Tire, type TireMovement, type TireMovementType, type Vehicle,
} from "@/services/api";
import { useResource, apiErrorMessage } from "@/composables/useResource";
import { formatDate } from "@/lib/utils";
import PageHeader from "@/components/ui/PageHeader.vue";
import DataTable from "@/components/ui/DataTable.vue";
import Modal from "@/components/ui/Modal.vue";
import Button from "@/components/ui/Button.vue";
import Badge from "@/components/ui/Badge.vue";
import StatCard from "@/components/ui/StatCard.vue";
import FilterBar from "@/components/ui/FilterBar.vue";
import FormField from "@/components/ui/FormField.vue";
import Spinner from "@/components/ui/Spinner.vue";

const { items, loading, saving, fetchAll, create, update, remove } = useResource<Tire>(tires, {
  created: "Pneu cadastrado!",
  updated: "Pneu atualizado!",
  removed: "Pneu excluído!",
});
const vehicleList = ref<Vehicle[]>([]);

const POSITIONS = ["Dianteiro Esquerdo", "Dianteiro Direito", "Traseiro Esquerdo", "Traseiro Direito", "Estepe"];
const STATUS_LABEL: Record<string, string> = { estoque: "Estoque", em_uso: "Em uso", descartado: "Descartado" };
const STATUS_TONE: Record<string, string> = {
  estoque: "bg-info/10 text-info border-info/20",
  em_uso: "bg-success/10 text-success border-success/20",
  descartado: "bg-muted text-muted-foreground",
};
const MOVEMENT_LABEL: Record<TireMovementType, string> = {
  montagem: "Montagem", retirada: "Retirada", recapagem: "Recapagem", troca_posicao: "Troca de posição",
};

onMounted(async () => {
  await Promise.all([fetchAll(), vehicles.list({ limit: 1000 }).then((v) => (vehicleList.value = v))]);
});

/* ---------------- Filtros e indicadores ---------------- */
const filterStatus = ref("all");
const filterBrand = ref("all");
const onlyAlert = ref(false);
const brands = computed(() => [...new Set(items.value.map((t) => t.brand).filter(Boolean))].sort() as string[]);
const alerted = computed(() => items.value.filter((t) => t.retread_alert && t.status !== "descartado"));
const filtered = computed(() =>
  items.value.filter(
    (t) =>
      (filterStatus.value === "all" || t.status === filterStatus.value) &&
      (filterBrand.value === "all" || t.brand === filterBrand.value) &&
      (!onlyAlert.value || (t.retread_alert && t.status !== "descartado")),
  ),
);
const hasFilters = computed(() => filterStatus.value !== "all" || filterBrand.value !== "all" || onlyAlert.value);
function clearFilters() {
  filterStatus.value = filterBrand.value = "all";
  onlyAlert.value = false;
}

const stats = computed(() => [
  { label: "Pneus", value: items.value.length, icon: CircleDot, tone: "bg-brand-500/15 text-ink dark:text-brand-400", highlight: true },
  { label: "Em uso", value: items.value.filter((t) => t.status === "em_uso").length, icon: Truck, tone: "bg-success/15 text-success" },
  { label: "No estoque", value: items.value.filter((t) => t.status === "estoque").length, icon: Warehouse, tone: "bg-info/15 text-info" },
  { label: "Limite de recapagem", value: alerted.value.length, icon: AlertTriangle, tone: "bg-destructive/15 text-destructive" },
]);

const columns = [
  { key: "code", label: "Pneu" },
  { key: "dot", label: "DOT" },
  { key: "brand", label: "Marca / Modelo" },
  { key: "status", label: "Situação" },
  { key: "retread_count", label: "Recapagens" },
  { key: "plate", label: "Veículo / Posição" },
  { key: "_acoes", label: "" },
];

/* ---------------- Cadastro do pneu ---------------- */
const dialogOpen = ref(false);
const editing = ref<Tire | null>(null);
const emptyForm = () => ({
  code: "", dot: "", brand: "", model: "", retread_count: 0 as number | string, observation: "", discarded: false,
});
const form = reactive(emptyForm());

function openAdd() {
  editing.value = null;
  Object.assign(form, emptyForm());
  dialogOpen.value = true;
}
function openEdit(t: Tire) {
  editing.value = t;
  Object.assign(form, {
    code: t.code, dot: t.dot ?? "", brand: t.brand ?? "", model: t.model ?? "",
    retread_count: t.retread_count, observation: t.observation ?? "", discarded: t.status === "descartado",
  });
  dialogOpen.value = true;
}
async function submit() {
  if (!form.code.trim()) return toast.error("Informe o código do pneu");
  const payload: Record<string, unknown> = {
    code: form.code.trim(),
    dot: form.dot.trim() || null,
    brand: form.brand.trim() || null,
    model: form.model.trim() || null,
    retread_count: Number(form.retread_count) || 0,
    observation: form.observation.trim() || null,
  };
  // em_uso é controlado pelas movimentações; aqui só alterna estoque <-> descartado.
  if (editing.value && editing.value.status !== "em_uso") {
    payload.status = form.discarded ? "descartado" : "estoque";
  }
  const ok = editing.value ? await update(editing.value.id, payload) : await create(payload);
  if (ok) dialogOpen.value = false;
}

/* ---------------- Movimentação ---------------- */
const moveOpen = ref(false);
const moveTire = ref<Tire | null>(null);
const moveSaving = ref(false);
const today = () => new Date().toISOString().slice(0, 10);
const emptyMove = () => ({
  movement_type: "montagem" as TireMovementType, date: today(), plate: "", position: "",
  km: "" as number | string, reason: "", service: "", observation: "",
});
const move = reactive(emptyMove());

const allowedTypes = computed<TireMovementType[]>(() => {
  const s = moveTire.value?.status;
  if (s === "estoque") return ["montagem", "recapagem"];
  if (s === "em_uso") return ["retirada", "troca_posicao"];
  return [];
});

function openMove(t: Tire) {
  moveTire.value = t;
  Object.assign(move, emptyMove());
  const first = (t.status === "em_uso" ? "retirada" : "montagem") as TireMovementType;
  move.movement_type = first;
  if (t.status === "em_uso") move.position = t.position ?? "";
  moveOpen.value = true;
}

async function submitMove() {
  const t = moveTire.value;
  if (!t) return;
  const m = move;
  if (m.movement_type === "montagem" && (!m.plate || !m.position)) return toast.error("Informe o veículo e a posição");
  if (m.movement_type === "troca_posicao" && !m.position) return toast.error("Informe a nova posição");
  moveSaving.value = true;
  try {
    const created = await tireMovements.create({
      tire_id: t.id,
      date: m.date,
      movement_type: m.movement_type,
      plate: m.movement_type === "montagem" ? m.plate : null,
      position: ["montagem", "troca_posicao"].includes(m.movement_type) ? m.position : null,
      km: m.km === "" ? null : Number(m.km),
      reason: m.movement_type === "retirada" ? m.reason.trim() || null : null,
      service: m.movement_type === "recapagem" ? m.service.trim() || null : null,
      observation: m.observation.trim() || null,
    });
    toast.success(`${MOVEMENT_LABEL[created.movement_type]} registrada!`);
    moveOpen.value = false;
    await fetchAll();
    const fresh = items.value.find((x) => x.id === t.id);
    if (fresh?.retread_alert && created.movement_type === "recapagem") {
      toast.warning(`Pneu ${fresh.code} atingiu o limite de ${fresh.max_retreads} recapagens.`);
    }
  } catch (e) {
    toast.error(apiErrorMessage(e));
  } finally {
    moveSaving.value = false;
  }
}

/* ---------------- Histórico ---------------- */
const historyOpen = ref(false);
const historyTire = ref<Tire | null>(null);
const history = ref<TireMovement[]>([]);
const historyLoading = ref(false);
async function openHistory(t: Tire) {
  historyTire.value = t;
  history.value = [];
  historyOpen.value = true;
  historyLoading.value = true;
  try {
    history.value = await tireMovements.list({ tire_id: t.id });
  } catch (e) {
    toast.error(apiErrorMessage(e, "Erro ao carregar o histórico"));
  } finally {
    historyLoading.value = false;
  }
}
</script>

<template>
  <div class="w-full p-6 md:p-10">
    <PageHeader title="Pneus" subtitle="Cadastro, movimentações e controle de recapagens" :icon="CircleDot">
      <template #actions>
        <Button @click="openAdd"><Plus class="h-4 w-4" /> Novo Pneu</Button>
      </template>
    </PageHeader>

    <div
      v-if="alerted.length"
      class="mb-6 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm"
    >
      <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
      <div class="flex-1">
        <p class="font-semibold text-destructive">
          {{ alerted.length }} pneu(s) no limite de recapagens
        </p>
        <p class="text-xs text-muted-foreground">{{ alerted.map((t) => t.code).join(", ") }}</p>
      </div>
      <Button variant="outline" size="sm" @click="onlyAlert = true">Ver</Button>
    </div>

    <div class="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        v-for="(s, i) in stats" :key="s.label"
        :label="s.label" :value="s.value" :icon="s.icon" :tone="s.tone"
        :highlight="s.highlight" :delay="0.05 + i * 0.05"
      />
    </div>

    <FilterBar :has-active="hasFilters" :delay="0.1" @clear="clearFilters">
      <label class="block"><span class="mb-1 block text-xs font-medium text-muted-foreground">Situação</span>
        <select v-model="filterStatus" class="ui-input">
          <option value="all">Todas</option>
          <option value="estoque">Estoque</option>
          <option value="em_uso">Em uso</option>
          <option value="descartado">Descartado</option>
        </select>
      </label>
      <label class="block"><span class="mb-1 block text-xs font-medium text-muted-foreground">Marca</span>
        <select v-model="filterBrand" class="ui-input">
          <option value="all">Todas</option>
          <option v-for="b in brands" :key="b" :value="b">{{ b }}</option>
        </select>
      </label>
      <label class="flex items-end gap-2 pb-2">
        <input v-model="onlyAlert" type="checkbox" class="h-4 w-4 accent-primary" />
        <span class="text-xs font-medium">Só no limite de recapagem</span>
      </label>
    </FilterBar>

    <div v-if="loading" class="flex justify-center py-20"><Spinner /></div>

    <DataTable
      v-else
      :columns="columns"
      :data="filtered"
      search-placeholder="Buscar por código, DOT, marca, placa..."
      @edit="openEdit"
      @delete="remove"
    >
      <template #cell-code="{ value }"><span class="font-bold tracking-wide">{{ value }}</span></template>
      <template #cell-brand="{ row }">
        {{ [row.brand, row.model].filter(Boolean).join(" · ") || "—" }}
      </template>
      <template #cell-status="{ value }">
        <Badge :tone="STATUS_TONE[value]">{{ STATUS_LABEL[value] }}</Badge>
      </template>
      <template #cell-retread_count="{ row }">
        <Badge
          :tone="row.retread_alert ? 'bg-destructive/10 text-destructive border-destructive/20' : 'bg-muted text-muted-foreground border-border'"
        >
          <AlertTriangle v-if="row.retread_alert" class="h-3 w-3" />
          {{ row.retread_count }}/{{ row.max_retreads }}
        </Badge>
      </template>
      <template #cell-plate="{ row }">
        <span v-if="row.plate" class="text-sm">
          <b class="tracking-widest">{{ row.plate }}</b>
          <span v-if="row.position" class="text-xs text-muted-foreground"> · {{ row.position }}</span>
        </span>
        <span v-else class="text-muted-foreground">—</span>
      </template>
      <template #cell-_acoes="{ row }">
        <div class="flex items-center gap-1">
          <Button
            v-if="row.status !== 'descartado'"
            variant="outline" size="sm" class="h-7 gap-1 text-xs"
            @click="openMove(row)"
          >
            <ArrowLeftRight class="h-3 w-3" /> Movimentar
          </Button>
          <Button variant="ghost" size="icon" title="Histórico" @click="openHistory(row)">
            <History class="h-3.5 w-3.5" />
          </Button>
        </div>
      </template>
    </DataTable>

    <!-- Cadastro -->
    <Modal
      :open="dialogOpen"
      :title="editing ? 'Editar Pneu' : 'Novo Pneu'"
      :saving="saving"
      @close="dialogOpen = false"
      @submit="submit"
    >
      <div class="grid grid-cols-2 gap-3">
        <FormField label="Código / nº de identificação" required class="col-span-2 sm:col-span-1">
          <input v-model="form.code" class="ui-input uppercase" placeholder="Ex: P-0001" />
        </FormField>
        <FormField label="DOT (lote)" class="col-span-2 sm:col-span-1">
          <input v-model="form.dot" class="ui-input uppercase" placeholder="Ex: 2324" />
        </FormField>
        <FormField label="Marca"><input v-model="form.brand" class="ui-input" /></FormField>
        <FormField label="Modelo"><input v-model="form.model" class="ui-input" /></FormField>
        <FormField label="Recapagens já feitas" class="col-span-2">
          <input v-model="form.retread_count" type="number" min="0" class="ui-input" />
        </FormField>
        <FormField label="Observação" class="col-span-2">
          <textarea v-model="form.observation" rows="2" class="ui-input" />
        </FormField>
        <label
          v-if="editing && editing.status !== 'em_uso'"
          class="col-span-2 flex items-center justify-between rounded-xl border bg-muted/30 p-3"
        >
          <span class="text-sm font-medium">Pneu descartado</span>
          <input v-model="form.discarded" type="checkbox" class="h-5 w-5 accent-primary" />
        </label>
        <p v-if="editing?.status === 'em_uso'" class="col-span-2 text-xs text-muted-foreground">
          Pneu montado em {{ editing.plate }}: para descartar, registre antes a retirada.
        </p>
      </div>
    </Modal>

    <!-- Movimentação -->
    <Modal
      :open="moveOpen"
      :title="`Movimentar pneu ${moveTire?.code ?? ''}`"
      :saving="moveSaving"
      submit-label="Registrar"
      @close="moveOpen = false"
      @submit="submitMove"
    >
      <div class="grid grid-cols-2 gap-3">
        <FormField label="Movimentação" required>
          <select v-model="move.movement_type" class="ui-input">
            <option v-for="t in allowedTypes" :key="t" :value="t">{{ MOVEMENT_LABEL[t] }}</option>
          </select>
        </FormField>
        <FormField label="Data" required><input v-model="move.date" type="date" class="ui-input" /></FormField>

        <template v-if="move.movement_type === 'montagem'">
          <FormField label="Veículo" required>
            <select v-model="move.plate" class="ui-input">
              <option value="">Selecione...</option>
              <option v-for="v in vehicleList" :key="v.id" :value="v.plate">
                {{ v.plate }}{{ v.vehicle_model ? ` · ${v.vehicle_model}` : "" }}
              </option>
            </select>
          </FormField>
        </template>
        <FormField v-if="['montagem', 'troca_posicao'].includes(move.movement_type)" label="Posição" required>
          <input v-model="move.position" list="pneu-posicoes" class="ui-input" placeholder="Ex: Dianteiro Esquerdo" />
          <datalist id="pneu-posicoes"><option v-for="p in POSITIONS" :key="p" :value="p" /></datalist>
        </FormField>
        <FormField v-if="move.movement_type !== 'recapagem'" label="KM do veículo">
          <input v-model="move.km" type="number" min="0" class="ui-input" />
        </FormField>
        <FormField v-if="move.movement_type === 'retirada'" label="Motivo da retirada" class="col-span-2">
          <input v-model="move.reason" class="ui-input" placeholder="Ex: Desgaste, furo, estouro..." />
        </FormField>
        <FormField v-if="move.movement_type === 'recapagem'" label="Trabalho realizado" class="col-span-2">
          <input v-model="move.service" class="ui-input" placeholder="Ex: Recapagem a quente" />
        </FormField>
        <FormField label="Observação" class="col-span-2">
          <textarea v-model="move.observation" rows="2" class="ui-input" />
        </FormField>
        <p
          v-if="move.movement_type === 'recapagem' && moveTire && moveTire.retread_count + 1 >= moveTire.max_retreads"
          class="col-span-2 flex items-center gap-2 rounded-lg bg-warning/10 p-2 text-xs text-warning"
        >
          <AlertTriangle class="h-3.5 w-3.5" />
          Esta será a recapagem {{ moveTire.retread_count + 1 }}/{{ moveTire.max_retreads }}: o pneu entra em alerta.
        </p>
      </div>
    </Modal>

    <!-- Histórico -->
    <Modal
      :open="historyOpen"
      :title="`Histórico do pneu ${historyTire?.code ?? ''}`"
      submit-label="Fechar"
      @close="historyOpen = false"
      @submit="historyOpen = false"
    >
      <div v-if="historyLoading" class="flex justify-center py-10"><Spinner /></div>
      <p v-else-if="!history.length" class="py-8 text-center text-sm text-muted-foreground">
        Nenhuma movimentação registrada.
      </p>
      <ol v-else class="space-y-3">
        <li v-for="h in history" :key="h.id" class="rounded-lg border p-3 text-sm">
          <div class="flex items-center justify-between gap-2">
            <Badge>{{ MOVEMENT_LABEL[h.movement_type] }}</Badge>
            <span class="text-xs text-muted-foreground">{{ formatDate(h.date) }}</span>
          </div>
          <p v-if="h.plate" class="mt-1.5">
            <b class="tracking-widest">{{ h.plate }}</b>
            <span v-if="h.position" class="text-muted-foreground"> · {{ h.position }}</span>
            <span v-if="h.km != null" class="text-muted-foreground"> · {{ h.km.toLocaleString("pt-BR") }} km</span>
          </p>
          <p v-if="h.reason" class="mt-1 text-xs"><span class="text-muted-foreground">Motivo:</span> {{ h.reason }}</p>
          <p v-if="h.service" class="mt-1 text-xs"><span class="text-muted-foreground">Trabalho:</span> {{ h.service }}</p>
          <p v-if="h.observation" class="mt-1 text-xs text-muted-foreground">{{ h.observation }}</p>
        </li>
      </ol>
    </Modal>
  </div>
</template>
