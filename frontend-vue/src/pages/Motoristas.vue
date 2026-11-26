<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { UserRound, Plus, IdCard, AlertTriangle, Clock, CheckCircle2 } from "lucide-vue-next";
import { toast } from "vue-sonner";
import { drivers, type Driver } from "@/services/api";
import { useResource } from "@/composables/useResource";
import { formatDate } from "@/lib/utils";
import { getDocStatus, daysUntilDue, STATUS, STATUS_LABEL, STATUS_STYLE } from "@/lib/documentStatus";
import PageHeader from "@/components/ui/PageHeader.vue";
import DataTable from "@/components/ui/DataTable.vue";
import Modal from "@/components/ui/Modal.vue";
import Button from "@/components/ui/Button.vue";
import Badge from "@/components/ui/Badge.vue";
import StatCard from "@/components/ui/StatCard.vue";
import FilterBar from "@/components/ui/FilterBar.vue";
import FormField from "@/components/ui/FormField.vue";
import Spinner from "@/components/ui/Spinner.vue";

const { items, loading, saving, fetchAll, create, update, remove } = useResource<Driver>(drivers, {
  created: "Motorista cadastrado!",
  updated: "Motorista atualizado!",
  removed: "Motorista excluído!",
});

const CNH_CATEGORIES = ["A", "B", "C", "D", "E", "AB", "AC", "AD", "AE"];

const dialogOpen = ref(false);
const editing = ref<Driver | null>(null);
const emptyForm = () => ({
  name: "", cnh_number: "", cnh_category: "", cnh_expiry: "", is_active: true, observation: "",
});
const form = reactive(emptyForm());

onMounted(fetchAll);

// A validade da CNH reaproveita a mesma regra de vencimento dos documentos (30 dias = "vence em breve").
const rows = computed(() =>
  items.value.map((d) => ({
    ...d,
    _status: d.cnh_expiry ? getDocStatus({ paid: false, due_date: d.cnh_expiry }) : STATUS.SEM_VENCIMENTO,
    _days: daysUntilDue({ due_date: d.cnh_expiry }),
  })),
);

const filterStatus = ref("all");
const filterActive = ref("all");
const filtered = computed(() =>
  rows.value.filter(
    (d) =>
      (filterStatus.value === "all" || d._status === filterStatus.value) &&
      (filterActive.value === "all" || String(d.is_active) === filterActive.value),
  ),
);
const hasFilters = computed(() => filterStatus.value !== "all" || filterActive.value !== "all");
function clearFilters() {
  filterStatus.value = filterActive.value = "all";
}

const stats = computed(() => [
  { label: "Motoristas", value: items.value.length, icon: UserRound, tone: "bg-brand-500/15 text-ink dark:text-brand-400", highlight: true },
  { label: "CNH em dia", value: rows.value.filter((d) => d._status === STATUS.EM_DIA).length, icon: CheckCircle2, tone: "bg-success/15 text-success" },
  { label: "CNH vence em breve", value: rows.value.filter((d) => d._status === STATUS.VENCENDO).length, icon: Clock, tone: "bg-warning/15 text-warning" },
  { label: "CNH vencida", value: rows.value.filter((d) => d._status === STATUS.VENCIDO).length, icon: AlertTriangle, tone: "bg-destructive/15 text-destructive" },
]);

const columns = [
  { key: "name", label: "Nome" },
  { key: "cnh_number", label: "CNH" },
  { key: "cnh_category", label: "Cat." },
  { key: "cnh_expiry", label: "Validade" },
  { key: "is_active", label: "Status" },
];

function openAdd() {
  editing.value = null;
  Object.assign(form, emptyForm());
  dialogOpen.value = true;
}
function openEdit(row: Driver) {
  editing.value = row;
  Object.assign(form, {
    name: row.name, cnh_number: row.cnh_number ?? "", cnh_category: row.cnh_category ?? "",
    cnh_expiry: row.cnh_expiry ? row.cnh_expiry.slice(0, 10) : "", is_active: row.is_active,
    observation: row.observation ?? "",
  });
  dialogOpen.value = true;
}

async function submit() {
  if (!form.name.trim()) return toast.error("Informe o nome do motorista");
  const payload = {
    ...form,
    name: form.name.trim(),
    cnh_number: form.cnh_number.trim() || null,
    cnh_category: form.cnh_category || null,
    cnh_expiry: form.cnh_expiry || null,
    observation: form.observation.trim() || null,
  };
  const ok = editing.value ? await update(editing.value.id, payload) : await create(payload);
  if (ok) dialogOpen.value = false;
}
</script>

<template>
  <div class="w-full p-6 md:p-10">
    <PageHeader title="Motoristas" subtitle="Cadastro de motoristas e validade da CNH" :icon="UserRound">
      <template #actions>
        <Button @click="openAdd"><Plus class="h-4 w-4" /> Novo Motorista</Button>
      </template>
    </PageHeader>

    <div class="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        v-for="(s, i) in stats" :key="s.label"
        :label="s.label" :value="s.value" :icon="s.icon" :tone="s.tone"
        :highlight="s.highlight" :delay="0.05 + i * 0.05"
      />
    </div>

    <FilterBar :has-active="hasFilters" :delay="0.1" @clear="clearFilters">
      <label class="block"><span class="mb-1 block text-xs font-medium text-muted-foreground">Situação da CNH</span>
        <select v-model="filterStatus" class="ui-input">
          <option value="all">Todas</option>
          <option value="vencido">Vencida</option>
          <option value="vencendo">Vence em breve</option>
          <option value="em_dia">Em dia</option>
          <option value="sem_vencimento">Sem validade informada</option>
        </select>
      </label>
      <label class="block"><span class="mb-1 block text-xs font-medium text-muted-foreground">Cadastro</span>
        <select v-model="filterActive" class="ui-input">
          <option value="all">Todos</option>
          <option value="true">Ativos</option>
          <option value="false">Inativos</option>
        </select>
      </label>
    </FilterBar>

    <div v-if="loading" class="flex justify-center py-20"><Spinner /></div>

    <DataTable
      v-else
      :columns="columns"
      :data="filtered"
      search-placeholder="Buscar por nome ou CNH..."
      @edit="openEdit"
      @delete="remove"
    >
      <template #cell-name="{ value }">
        <span class="flex items-center gap-2 font-semibold"><IdCard class="h-3.5 w-3.5 text-muted-foreground" />{{ value }}</span>
      </template>
      <template #cell-cnh_expiry="{ row }">
        <div v-if="row.cnh_expiry" class="flex flex-col gap-0.5">
          <span class="inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold" :class="STATUS_STYLE[row._status]?.badge">
            <span class="h-1.5 w-1.5 rounded-full" :class="STATUS_STYLE[row._status]?.dot" />
            {{ formatDate(row.cnh_expiry) }}
          </span>
          <span class="text-[10px] text-muted-foreground">
            {{ STATUS_LABEL[row._status] }}<template v-if="row._days != null">
              · {{ row._days < 0 ? `${Math.abs(row._days)} dia(s) atrás` : row._days === 0 ? "vence hoje" : `em ${row._days} dia(s)` }}
            </template>
          </span>
        </div>
        <span v-else class="text-muted-foreground">—</span>
      </template>
      <template #cell-is_active="{ value }">
        <Badge :tone="value ? 'bg-success/10 text-success border-success/20' : 'bg-muted text-muted-foreground'">
          {{ value ? "Ativo" : "Inativo" }}
        </Badge>
      </template>
    </DataTable>

    <Modal
      :open="dialogOpen"
      :title="editing ? 'Editar Motorista' : 'Novo Motorista'"
      :saving="saving"
      @close="dialogOpen = false"
      @submit="submit"
    >
      <div class="grid grid-cols-2 gap-3">
        <FormField label="Nome" required class="col-span-2">
          <input v-model="form.name" class="ui-input" placeholder="Nome completo" />
        </FormField>
        <FormField label="Nº da CNH" class="col-span-2 sm:col-span-1">
          <input v-model="form.cnh_number" class="ui-input" />
        </FormField>
        <FormField label="Categoria" class="col-span-2 sm:col-span-1">
          <select v-model="form.cnh_category" class="ui-input">
            <option value="">Selecione...</option>
            <option v-for="c in CNH_CATEGORIES" :key="c" :value="c">{{ c }}</option>
          </select>
        </FormField>
        <FormField label="Validade da CNH" class="col-span-2">
          <input v-model="form.cnh_expiry" type="date" class="ui-input" />
        </FormField>
        <FormField label="Observação" class="col-span-2">
          <textarea v-model="form.observation" rows="2" class="ui-input" />
        </FormField>
        <label class="col-span-2 flex items-center justify-between rounded-xl border bg-muted/30 p-3">
          <span class="text-sm font-medium">Motorista ativo</span>
          <input v-model="form.is_active" type="checkbox" class="h-5 w-5 accent-primary" />
        </label>
      </div>
    </Modal>
  </div>
</template>
