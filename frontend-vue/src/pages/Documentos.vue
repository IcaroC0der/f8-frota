<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import {
  FileCheck2, Plus, AlertTriangle, Clock, CheckCircle2, DollarSign,
  Search, X, Car, Paperclip, Pencil, Trash2, Upload, Loader2, FileCheck
} from "lucide-vue-next";
import {
  vehicleDocuments, vehicles, uploadFile,
  type VehicleDocument, type Vehicle
} from "@/services/api";
import { useResource } from "@/composables/useResource";
import { formatBRL, formatDate } from "@/lib/utils";
import {
  getDocStatus, daysUntilDue, STATUS, STATUS_LABEL, STATUS_STYLE
} from "@/lib/documentStatus";
import PageHeader from "@/components/ui/PageHeader.vue";
import Modal from "@/components/ui/Modal.vue";
import Button from "@/components/ui/Button.vue";
import Badge from "@/components/ui/Badge.vue";
import FormField from "@/components/ui/FormField.vue";
import Spinner from "@/components/ui/Spinner.vue";

const { items, loading, saving, fetchAll, create, update, remove } = useResource<VehicleDocument>(
  vehicleDocuments,
  { created: "Documento cadastrado!", updated: "Documento atualizado!", removed: "Documento excluído!" }
);

const vehicleList = ref<Vehicle[]>([]);
const isModalOpen = ref(false);
const editingId = ref<string | null>(null);
const deleteId = ref<string | null>(null);
const uploading = ref(false);

const DOC_TYPES = ['IPVA', 'Licenciamento', 'Seguro', 'CRLV', 'DPVAT', 'Licença Especial', 'Outros'];
const RECURRENCES = ['Anual', 'Semestral', 'Mensal', 'Único'];

const form = reactive({
  plate: "",
  vehicle_model: "",
  category_name: "",
  doc_type: "IPVA",
  doc_name: "",
  due_date: "",
  amount: "" as string | number,
  paid: false,
  payment_date: "",
  agency: "",
  recurrence: "Anual",
  attachment_url: "",
  observation: "",
});

onMounted(async () => {
  await Promise.all([
    fetchAll(),
    vehicles.list({ limit: 1000 }).then(v => vehicleList.value = v),
  ]);
});

const vehByPlate = computed(() => {
  const m: Record<string, Vehicle> = {};
  for (const v of vehicleList.value) if (v.plate) m[v.plate] = v;
  return m;
});

const search = ref("");
const statusFilter = ref("all");
const docTypeFilter = ref("all");
const plateFilter = ref("all");
const showOnlyUrgent = ref(false);

const today = new Date();

const itemsWithStatus = computed(() => {
  return items.value.map(d => {
    const v = vehByPlate.value[d.plate];
    return {
      ...d,
      _status: getDocStatus(d, today),
      _days: daysUntilDue(d, today),
      _model: v?.vehicle_model || d.vehicle_model || "",
      _category: v?.category_name || d.category_name || "",
    };
  });
});

const stats = computed(() => {
  let vencidos = 0, vencendo = 0, pagos = 0, pendentes = 0;
  let pendingAmount = 0, paidAmount = 0;
  itemsWithStatus.value.forEach((d) => {
    if (d._status === STATUS.PAGO) {
      pagos += 1;
      paidAmount += Number(d.amount || 0);
    } else if (d._status === STATUS.VENCIDO) {
      vencidos += 1;
      pendingAmount += Number(d.amount || 0);
    } else if (d._status === STATUS.VENCENDO) {
      vencendo += 1;
      pendingAmount += Number(d.amount || 0);
    } else {
      pendentes += 1;
      pendingAmount += Number(d.amount || 0);
    }
  });
  return {
    vencidos, vencendo, pagos, pendentes,
    pendingAmount, paidAmount,
    total: items.value.length
  };
});

const filtered = computed(() => {
  let list = itemsWithStatus.value;
  if (showOnlyUrgent.value) {
    list = list.filter(d => d._status === STATUS.VENCIDO || d._status === STATUS.VENCENDO);
  }
  if (statusFilter.value !== "all") {
    list = list.filter(d => d._status === statusFilter.value);
  }
  if (docTypeFilter.value !== "all") {
    list = list.filter(d => d.doc_type === docTypeFilter.value);
  }
  if (plateFilter.value !== "all") {
    list = list.filter(d => d.plate === plateFilter.value);
  }
  if (search.value.trim()) {
    const q = search.value.toLowerCase();
    list = list.filter(d =>
      (d.plate || "").toLowerCase().includes(q) ||
      (d.doc_name || "").toLowerCase().includes(q) ||
      (d.doc_type || "").toLowerCase().includes(q) ||
      (d.agency || "").toLowerCase().includes(q)
    );
  }

  const order: Record<string, number> = { vencido: 0, vencendo: 1, em_dia: 2, sem_vencimento: 3, pago: 4 };
  return [...list].sort((a, b) => {
    const so = (order[a._status] ?? 99) - (order[b._status] ?? 99);
    if (so !== 0) return so;
    return (a.due_date || "").localeCompare(b.due_date || "");
  });
});

const plateList = computed(() => [...new Set(items.value.map(d => d.plate).filter(Boolean))].sort());
const docTypeList = computed(() => [...new Set(items.value.map(d => d.doc_type).filter(Boolean))].sort());

const hasActiveFilters = computed(() =>
  showOnlyUrgent.value || statusFilter.value !== "all" || docTypeFilter.value !== "all" || plateFilter.value !== "all" || !!search.value.trim()
);

function clearFilters() {
  showOnlyUrgent.value = false;
  statusFilter.value = "all";
  docTypeFilter.value = "all";
  plateFilter.value = "all";
  search.value = "";
}

function handlePlateChange(plate: string) {
  form.plate = plate;
  const v = vehByPlate.value[plate];
  if (v) {
    form.vehicle_model = v.vehicle_model || "";
    form.category_name = v.category_name || "";
  }
}

async function handleFileUpload(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  uploading.value = true;
  try {
    const res = await uploadFile(file);
    form.attachment_url = res.url;
  } catch (err: any) {
    console.error("Falha ao subir anexo:", err);
  } finally {
    uploading.value = false;
  }
}

function openCreate() {
  editingId.value = null;
  Object.assign(form, {
    plate: "",
    vehicle_model: "",
    category_name: "",
    doc_type: "IPVA",
    doc_name: "",
    due_date: "",
    amount: "",
    paid: false,
    payment_date: "",
    agency: "",
    recurrence: "Anual",
    attachment_url: "",
    observation: "",
  });
  isModalOpen.value = true;
}

function openEdit(d: VehicleDocument) {
  editingId.value = d.id;
  Object.assign(form, {
    plate: d.plate,
    vehicle_model: d.vehicle_model || "",
    category_name: d.category_name || "",
    doc_type: d.doc_type,
    doc_name: d.doc_name || "",
    due_date: d.due_date ? d.due_date.slice(0, 10) : "",
    amount: d.amount ?? "",
    paid: !!d.paid,
    payment_date: d.payment_date ? d.payment_date.slice(0, 10) : "",
    agency: d.agency || "",
    recurrence: d.recurrence || "Anual",
    attachment_url: d.attachment_url || "",
    observation: d.observation || "",
  });
  isModalOpen.value = true;
}

async function handleSave() {
  const payload = {
    ...form,
    amount: form.amount === "" ? null : Number(form.amount),
    payment_date: form.paid && form.payment_date ? form.payment_date : null,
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
</script>

<template>
  <div class="w-full p-6 md:p-10 space-y-6">
    <PageHeader
      title="Documentos e Taxas"
      subtitle="Acompanhe IPVA, licenciamento, seguros e demais obrigações da frota"
      :icon="FileCheck2"
    >
      <template #actions>
        <div class="flex items-center gap-3">
          <button
            @click="showOnlyUrgent = !showOnlyUrgent"
            class="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all border shadow-sm"
            :class="showOnlyUrgent ? 'bg-amber-500 text-white border-amber-500 ring-2 ring-amber-200' : 'bg-white text-amber-700 border-amber-200 hover:bg-amber-50'"
          >
            <component :is="showOnlyUrgent ? X : AlertTriangle" class="w-3.5 h-3.5" />
            {{ showOnlyUrgent ? 'Mostrar todos' : 'Ver pendências' }}
          </button>
          <Button variant="default" @click="openCreate" class="gap-2 shadow-md shadow-indigo-500/20">
            <Plus class="w-4 h-4" />
            Novo Documento
          </Button>
        </div>
      </template>
    </PageHeader>

    <!-- Summary Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
      <div class="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex items-center gap-3">
        <div class="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-md shrink-0">
          <FileCheck class="w-5 h-5 text-white" />
        </div>
        <div class="min-w-0">
          <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total</p>
          <p class="text-lg font-extrabold text-slate-900 leading-tight">{{ stats.total }}</p>
          <p class="text-[10px] text-slate-400 mt-0.5">documentos</p>
        </div>
      </div>

      <div class="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex items-center gap-3">
        <div class="w-11 h-11 rounded-xl bg-gradient-to-br from-red-500 to-rose-400 flex items-center justify-center shadow-md shrink-0">
          <AlertTriangle class="w-5 h-5 text-white" />
        </div>
        <div class="min-w-0">
          <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Vencidos</p>
          <p class="text-lg font-extrabold text-slate-900 leading-tight">{{ stats.vencidos }}</p>
          <p class="text-[10px] text-slate-400 mt-0.5">atrasados</p>
        </div>
      </div>

      <div class="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex items-center gap-3">
        <div class="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-400 flex items-center justify-center shadow-md shrink-0">
          <Clock class="w-5 h-5 text-white" />
        </div>
        <div class="min-w-0">
          <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Vence em breve</p>
          <p class="text-lg font-extrabold text-slate-900 leading-tight">{{ stats.vencendo }}</p>
          <p class="text-[10px] text-slate-400 mt-0.5">próx. 30 dias</p>
        </div>
      </div>

      <div class="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex items-center gap-3">
        <div class="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-green-400 flex items-center justify-center shadow-md shrink-0">
          <CheckCircle2 class="w-5 h-5 text-white" />
        </div>
        <div class="min-w-0">
          <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pagos</p>
          <p class="text-lg font-extrabold text-slate-900 leading-tight">{{ stats.pagos }}</p>
          <p class="text-[10px] text-slate-400 mt-0.5">em dia</p>
        </div>
      </div>

      <div class="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex items-center gap-3">
        <div class="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-500 to-purple-400 flex items-center justify-center shadow-md shrink-0">
          <DollarSign class="w-5 h-5 text-white" />
        </div>
        <div class="min-w-0">
          <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pendente</p>
          <p class="text-lg font-extrabold text-slate-900 leading-tight">{{ formatBRL(stats.pendingAmount) }}</p>
          <p class="text-[10px] text-slate-400 mt-0.5">Pago: {{ formatBRL(stats.paidAmount) }}</p>
        </div>
      </div>
    </div>

    <!-- Filtros e Busca -->
    <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2">
          <FileCheck2 class="w-5 h-5 text-indigo-600" />
          <h3 class="font-bold text-slate-800 text-sm uppercase tracking-wide">Documentos e Taxas</h3>
          <span class="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
            {{ filtered.length }}
          </span>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <div class="relative">
            <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              v-model="search"
              placeholder="Buscar placa, órgão, taxa..."
              class="pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300 w-48 transition-all"
            />
          </div>
          <select v-model="statusFilter" class="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white">
            <option value="all">Todos os status</option>
            <option value="vencido">Vencidos</option>
            <option value="vencendo">Vence em breve</option>
            <option value="em_dia">Em dia</option>
            <option value="pago">Pagos</option>
          </select>
          <select v-model="docTypeFilter" class="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white">
            <option value="all">Todos os tipos</option>
            <option v-for="t in docTypeList" :key="t" :value="t">{{ t }}</option>
          </select>
          <select v-model="plateFilter" class="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white">
            <option value="all">Todas as placas</option>
            <option v-for="p in plateList" :key="p" :value="p">{{ p }}</option>
          </select>
          <button
            v-if="hasActiveFilters"
            @click="clearFilters"
            class="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
          >
            <X class="w-3.5 h-3.5" />
            Limpar
          </button>
        </div>
      </div>

      <!-- Tabela -->
      <div v-if="loading" class="flex justify-center py-16">
        <Spinner />
      </div>
      <div v-else-if="filtered.length === 0" class="text-center py-12 text-slate-400 text-sm">
        Nenhum documento encontrado com os filtros atuais.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead>
            <tr class="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              <th class="py-3 px-3">Status</th>
              <th class="py-3 px-3">Veículo</th>
              <th class="py-3 px-3">Tipo</th>
              <th class="py-3 px-3">Descrição</th>
              <th class="py-3 px-3">Vencimento</th>
              <th class="py-3 px-3">Recorrência</th>
              <th class="py-3 px-3">Órgão</th>
              <th class="py-3 px-3 text-right">Valor</th>
              <th class="py-3 px-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="d in filtered"
              :key="d.id"
              class="hover:bg-slate-50/80 transition-colors group"
              :class="STATUS_STYLE[d._status]?.row"
            >
              <td class="py-3 px-3 whitespace-nowrap">
                <span
                  class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border"
                  :class="STATUS_STYLE[d._status]?.badge"
                >
                  <span class="w-1.5 h-1.5 rounded-full" :class="STATUS_STYLE[d._status]?.dot" />
                  {{ STATUS_LABEL[d._status] }}
                </span>
                <div v-if="d._days != null" class="text-[10px] text-slate-400 mt-0.5">
                  {{ d._days < 0 ? `${Math.abs(d._days)} dia(s) atrás` : d._days === 0 ? 'Vence hoje' : `em ${d._days} dia(s)` }}
                </div>
              </td>
              <td class="py-3 px-3 whitespace-nowrap">
                <div class="flex items-center gap-2">
                  <div class="w-7 h-7 rounded-lg bg-indigo-50 flex items-center justify-center flex-shrink-0 text-indigo-500">
                    <Car class="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span class="font-bold font-mono text-slate-800 tracking-wider">{{ d.plate }}</span>
                    <p v-if="d._model" class="text-[11px] text-slate-400 leading-tight">{{ d._model }}</p>
                  </div>
                </div>
              </td>
              <td class="py-3 px-3 whitespace-nowrap">
                <Badge variant="outline" class="font-medium">{{ d.doc_type }}</Badge>
              </td>
              <td class="py-3 px-3 max-w-[180px] truncate text-slate-700" :title="d.doc_name || ''">
                {{ d.doc_name || '—' }}
              </td>
              <td class="py-3 px-3 whitespace-nowrap font-medium text-slate-800">
                {{ formatDate(d.due_date) }}
              </td>
              <td class="py-3 px-3 whitespace-nowrap text-xs text-slate-500">
                {{ d.recurrence || '—' }}
              </td>
              <td class="py-3 px-3 max-w-[140px] truncate text-xs text-slate-500" :title="d.agency || ''">
                {{ d.agency || '—' }}
              </td>
              <td class="py-3 px-3 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                {{ d.amount ? formatBRL(d.amount) : '—' }}
              </td>
              <td class="py-3 px-3 text-right whitespace-nowrap">
                <div class="flex items-center justify-end gap-1">
                  <a
                    v-if="d.attachment_url"
                    :href="d.attachment_url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="p-1 text-slate-400 hover:text-indigo-600 transition-colors"
                    title="Ver anexo"
                  >
                    <Paperclip class="w-4 h-4" />
                  </a>
                  <button
                    @click="openEdit(d)"
                    class="p-1 text-slate-400 hover:text-blue-600 transition-colors"
                    title="Editar"
                  >
                    <Pencil class="w-4 h-4" />
                  </button>
                  <button
                    @click="deleteId = d.id"
                    class="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                    title="Excluir"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Form -->
    <Modal
      :open="isModalOpen"
      :title="editingId ? 'Editar Documento / Taxa' : 'Novo Documento / Taxa'"
      @close="isModalOpen = false"
    >
      <form @submit.prevent="handleSave" class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <FormField label="Veículo" required>
            <select
              :value="form.plate"
              @change="handlePlateChange(($event.target as HTMLSelectElement).value)"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300"
              required
            >
              <option value="">Selecione...</option>
              <option v-for="v in vehicleList" :key="v.id" :value="v.plate">
                {{ v.plate }} {{ v.vehicle_model ? `· ${v.vehicle_model}` : '' }}
              </option>
            </select>
          </FormField>

          <FormField label="Tipo de Documento" required>
            <select
              v-model="form.doc_type"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300"
              required
            >
              <option v-for="t in DOC_TYPES" :key="t" :value="t">{{ t }}</option>
            </select>
          </FormField>
        </div>

        <FormField label="Descrição / Nome">
          <input
            v-model="form.doc_name"
            placeholder="Ex: IPVA 2026, Seguro Obrigatório..."
            class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300"
          />
        </FormField>

        <div class="grid grid-cols-2 gap-3">
          <FormField label="Data de Vencimento" required>
            <input
              type="date"
              v-model="form.due_date"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300"
              required
            />
          </FormField>

          <FormField label="Valor (R$)">
            <input
              type="number"
              step="0.01"
              v-model="form.amount"
              placeholder="0,00"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300"
            />
          </FormField>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <FormField label="Órgão / Empresa">
            <input
              v-model="form.agency"
              placeholder="Detran, Seguradora..."
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300"
            />
          </FormField>

          <FormField label="Recorrência">
            <select
              v-model="form.recurrence"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300"
            >
              <option v-for="r in RECURRENCES" :key="r" :value="r">{{ r }}</option>
            </select>
          </FormField>
        </div>

        <div class="flex items-center gap-3 pt-2">
          <input
            type="checkbox"
            id="paid_doc"
            v-model="form.paid"
            class="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
          />
          <label for="paid_doc" class="text-sm font-semibold text-slate-700 cursor-pointer">
            Documento / Taxa já pago
          </label>
        </div>

        <div v-if="form.paid">
          <FormField label="Data do Pagamento">
            <input
              type="date"
              v-model="form.payment_date"
              class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300"
            />
          </FormField>
        </div>

        <FormField label="Anexo (Comprovante / PDF)">
          <div class="flex items-center gap-3">
            <label class="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors">
              <Loader2 v-if="uploading" class="w-4 h-4 animate-spin text-indigo-600" />
              <Upload v-else class="w-4 h-4 text-indigo-600" />
              {{ form.attachment_url ? 'Trocar arquivo' : 'Selecionar arquivo' }}
              <input type="file" class="hidden" @change="handleFileUpload" accept=".pdf,image/*" :disabled="uploading" />
            </label>
            <span v-if="form.attachment_url" class="text-xs text-emerald-600 font-bold truncate">
              ✓ Anexo pronto
            </span>
          </div>
        </FormField>

        <FormField label="Observação">
          <textarea
            v-model="form.observation"
            rows="2"
            placeholder="Informações adicionais..."
            class="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-indigo-300"
          ></textarea>
        </FormField>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button variant="ghost" type="button" @click="isModalOpen = false">Cancelar</Button>
          <Button variant="default" type="submit" :disabled="saving">
            {{ editingId ? 'Salvar Alterações' : 'Cadastrar Documento' }}
          </Button>
        </div>
      </form>
    </Modal>

    <!-- Modal Delete -->
    <Modal :open="!!deleteId" title="Confirmar Exclusão" @close="deleteId = null">
      <div class="space-y-4">
        <p class="text-sm text-slate-600">
          Tem certeza de que deseja excluir este documento/taxa? Esta ação não pode ser desfeita.
        </p>
        <div class="flex justify-end gap-2">
          <Button variant="ghost" @click="deleteId = null">Cancelar</Button>
          <Button variant="destructive" @click="handleDelete" :disabled="saving">Excluir</Button>
        </div>
      </div>
    </Modal>
  </div>
</template>
