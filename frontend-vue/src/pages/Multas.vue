<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { Gavel, Plus, AlertTriangle, Clock, CheckCircle2, DollarSign, Paperclip, Upload, Loader2 } from "lucide-vue-next";
import { toast } from "vue-sonner";
import { trafficFines, vehicles, drivers, uploadFile, type TrafficFine, type Vehicle, type Driver } from "@/services/api";
import { useResource } from "@/composables/useResource";
import { formatBRL, formatDate } from "@/lib/utils";
import { getDocStatus, daysUntilDue, STATUS, STATUS_LABEL, STATUS_STYLE } from "@/lib/documentStatus";
import PageHeader from "@/components/ui/PageHeader.vue";
import DataTable from "@/components/ui/DataTable.vue";
import Modal from "@/components/ui/Modal.vue";
import Button from "@/components/ui/Button.vue";
import StatCard from "@/components/ui/StatCard.vue";
import FilterBar from "@/components/ui/FilterBar.vue";
import FormField from "@/components/ui/FormField.vue";
import Spinner from "@/components/ui/Spinner.vue";

const { items, loading, saving, fetchAll, create, update, remove } = useResource<TrafficFine>(trafficFines, {
  created: "Multa cadastrada!",
  updated: "Multa atualizada!",
  removed: "Multa excluída!",
});

const vehicleList = ref<Vehicle[]>([]);
const driverList = ref<Driver[]>([]);
const dialogOpen = ref(false);
const editing = ref<TrafficFine | null>(null);
const uploading = ref(false);

const emptyForm = () => ({
  plate: "", driver_id: "", fine_date: "", due_date: "", amount: "" as string | number,
  description: "", paid: false, payment_date: "", attachment_url: "", observation: "",
});
const form = reactive(emptyForm());

onMounted(async () => {
  await Promise.all([
    fetchAll(),
    vehicles.list({ limit: 1000 }).then((v) => (vehicleList.value = v)),
    drivers.list({ limit: 1000 }).then((d) => (driverList.value = d)),
  ]);
});

const rows = computed(() =>
  items.value.map((f) => ({ ...f, _status: getDocStatus(f), _days: daysUntilDue(f) })),
);

const filterStatus = ref("all");
const filterPlate = ref("all");
const filterDriver = ref("all");
const plateOptions = computed(() => [...new Set(items.value.map((f) => f.plate).filter(Boolean))].sort());
const filtered = computed(() =>
  rows.value
    .filter(
      (f) =>
        (filterStatus.value === "all" || f._status === filterStatus.value) &&
        (filterPlate.value === "all" || f.plate === filterPlate.value) &&
        (filterDriver.value === "all" || f.driver_id === filterDriver.value),
    )
    .sort((a, b) => (a.due_date || "").localeCompare(b.due_date || "")),
);
const hasFilters = computed(
  () => filterStatus.value !== "all" || filterPlate.value !== "all" || filterDriver.value !== "all",
);
function clearFilters() {
  filterStatus.value = filterPlate.value = filterDriver.value = "all";
}

const sumOf = (list: typeof rows.value) => list.reduce((s, f) => s + Number(f.amount || 0), 0);
const stats = computed(() => {
  const pending = rows.value.filter((f) => !f.paid);
  return [
    { label: "Multas", value: items.value.length, icon: Gavel, tone: "bg-brand-500/15 text-ink dark:text-brand-400", highlight: true },
    { label: "Vencidas", value: rows.value.filter((f) => f._status === STATUS.VENCIDO).length, icon: AlertTriangle, tone: "bg-destructive/15 text-destructive" },
    { label: "Vencem em breve", value: rows.value.filter((f) => f._status === STATUS.VENCENDO).length, icon: Clock, tone: "bg-warning/15 text-warning" },
    { label: "Pagas", value: rows.value.filter((f) => f.paid).length, icon: CheckCircle2, tone: "bg-success/15 text-success" },
    { label: "A pagar", value: formatBRL(sumOf(pending)), icon: DollarSign, tone: "bg-info/15 text-info" },
  ];
});

const columns = [
  { key: "_status", label: "Situação" },
  { key: "plate", label: "Veículo" },
  { key: "driver_name", label: "Motorista" },
  { key: "description", label: "Infração" },
  { key: "fine_date", label: "Data" },
  { key: "due_date", label: "Vencimento" },
  { key: "amount", label: "Valor" },
  { key: "attachment_url", label: "" },
];

function openAdd() {
  editing.value = null;
  Object.assign(form, emptyForm());
  dialogOpen.value = true;
}
function openEdit(row: TrafficFine) {
  editing.value = row;
  Object.assign(form, {
    plate: row.plate, driver_id: row.driver_id ?? "", fine_date: row.fine_date?.slice(0, 10) ?? "",
    due_date: row.due_date?.slice(0, 10) ?? "", amount: row.amount, description: row.description ?? "",
    paid: row.paid, payment_date: row.payment_date?.slice(0, 10) ?? "",
    attachment_url: row.attachment_url ?? "", observation: row.observation ?? "",
  });
  dialogOpen.value = true;
}

async function handleFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  uploading.value = true;
  try {
    form.attachment_url = (await uploadFile(file)).url;
  } catch {
    toast.error("Falha ao enviar o anexo");
  } finally {
    uploading.value = false;
  }
}

async function submit() {
  if (!form.plate) return toast.error("Selecione o veículo");
  if (!form.fine_date || !form.due_date) return toast.error("Informe a data da multa e o vencimento");
  if (form.amount === "" || Number(form.amount) < 0) return toast.error("Informe o valor da multa");
  const payload = {
    plate: form.plate,
    driver_id: form.driver_id || null,
    fine_date: form.fine_date,
    due_date: form.due_date,
    amount: Number(form.amount),
    description: form.description.trim() || null,
    paid: form.paid,
    payment_date: form.paid && form.payment_date ? form.payment_date : null,
    attachment_url: form.attachment_url || null,
    observation: form.observation.trim() || null,
  };
  const ok = editing.value ? await update(editing.value.id, payload) : await create(payload);
  if (ok) dialogOpen.value = false;
}
</script>

<template>
  <div class="w-full p-6 md:p-10">
    <PageHeader title="Multas" subtitle="Infrações de trânsito por veículo e motorista" :icon="Gavel">
      <template #actions>
        <Button @click="openAdd"><Plus class="h-4 w-4" /> Nova Multa</Button>
      </template>
    </PageHeader>

    <div class="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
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
          <option value="vencido">Vencidas</option>
          <option value="vencendo">Vencem em breve</option>
          <option value="em_dia">Em dia</option>
          <option value="pago">Pagas</option>
        </select>
      </label>
      <label class="block"><span class="mb-1 block text-xs font-medium text-muted-foreground">Placa</span>
        <select v-model="filterPlate" class="ui-input">
          <option value="all">Todas</option>
          <option v-for="p in plateOptions" :key="p" :value="p">{{ p }}</option>
        </select>
      </label>
      <label class="block"><span class="mb-1 block text-xs font-medium text-muted-foreground">Motorista</span>
        <select v-model="filterDriver" class="ui-input">
          <option value="all">Todos</option>
          <option v-for="d in driverList" :key="d.id" :value="d.id">{{ d.name }}</option>
        </select>
      </label>
    </FilterBar>

    <div v-if="loading" class="flex justify-center py-20"><Spinner /></div>

    <DataTable
      v-else
      :columns="columns"
      :data="filtered"
      search-placeholder="Buscar por placa, motorista, infração..."
      @edit="openEdit"
      @delete="remove"
    >
      <template #cell-_status="{ row }">
        <span class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold" :class="STATUS_STYLE[row._status]?.badge">
          <span class="h-1.5 w-1.5 rounded-full" :class="STATUS_STYLE[row._status]?.dot" />
          {{ STATUS_LABEL[row._status] }}
        </span>
        <div v-if="!row.paid && row._days != null" class="mt-0.5 text-[10px] text-muted-foreground">
          {{ row._days < 0 ? `${Math.abs(row._days)} dia(s) atrás` : row._days === 0 ? "vence hoje" : `em ${row._days} dia(s)` }}
        </div>
      </template>
      <template #cell-plate="{ value }">
        <span class="rounded bg-muted px-2 py-0.5 text-sm font-bold tracking-widest">{{ value }}</span>
      </template>
      <template #cell-fine_date="{ value }">{{ formatDate(value) }}</template>
      <template #cell-due_date="{ value }">{{ formatDate(value) }}</template>
      <template #cell-amount="{ value }"><span class="font-bold tabular-nums">{{ formatBRL(value) }}</span></template>
      <template #cell-attachment_url="{ value }">
        <a v-if="value" :href="value" target="_blank" rel="noopener noreferrer" class="text-muted-foreground hover:text-primary" title="Ver anexo">
          <Paperclip class="h-4 w-4" />
        </a>
      </template>
    </DataTable>

    <Modal
      :open="dialogOpen"
      :title="editing ? 'Editar Multa' : 'Nova Multa'"
      :saving="saving"
      @close="dialogOpen = false"
      @submit="submit"
    >
      <div class="grid grid-cols-2 gap-3">
        <FormField label="Veículo" required class="col-span-2 sm:col-span-1">
          <select v-model="form.plate" class="ui-input">
            <option value="">Selecione...</option>
            <option v-for="v in vehicleList" :key="v.id" :value="v.plate">
              {{ v.plate }}{{ v.vehicle_model ? ` · ${v.vehicle_model}` : "" }}
            </option>
          </select>
        </FormField>
        <FormField label="Motorista" class="col-span-2 sm:col-span-1">
          <select v-model="form.driver_id" class="ui-input">
            <option value="">Não identificado</option>
            <option v-for="d in driverList" :key="d.id" :value="d.id">{{ d.name }}</option>
          </select>
        </FormField>
        <FormField label="Infração / descrição" class="col-span-2">
          <input v-model="form.description" class="ui-input" placeholder="Ex: Excesso de velocidade" />
        </FormField>
        <FormField label="Data da multa" required>
          <input v-model="form.fine_date" type="date" class="ui-input" />
        </FormField>
        <FormField label="Vencimento" required>
          <input v-model="form.due_date" type="date" class="ui-input" />
        </FormField>
        <FormField label="Valor (R$)" required class="col-span-2">
          <input v-model="form.amount" type="number" step="0.01" min="0" class="ui-input" placeholder="0,00" />
        </FormField>
        <label class="col-span-2 flex items-center justify-between rounded-xl border bg-muted/30 p-3">
          <span class="text-sm font-medium">Multa já paga</span>
          <input v-model="form.paid" type="checkbox" class="h-5 w-5 accent-primary" />
        </label>
        <FormField v-if="form.paid" label="Data do pagamento" class="col-span-2">
          <input v-model="form.payment_date" type="date" class="ui-input" />
        </FormField>
        <FormField label="Anexo (notificação / comprovante)" class="col-span-2">
          <label class="flex w-fit cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold hover:bg-muted">
            <Loader2 v-if="uploading" class="h-4 w-4 animate-spin" />
            <Upload v-else class="h-4 w-4" />
            {{ form.attachment_url ? "Trocar arquivo" : "Selecionar arquivo" }}
            <input type="file" class="hidden" accept=".pdf,image/*" :disabled="uploading" @change="handleFile" />
          </label>
          <span v-if="form.attachment_url" class="mt-1 block text-xs font-bold text-success">✓ Anexo pronto</span>
        </FormField>
        <FormField label="Observação" class="col-span-2">
          <textarea v-model="form.observation" rows="2" class="ui-input" />
        </FormField>
      </div>
    </Modal>
  </div>
</template>
