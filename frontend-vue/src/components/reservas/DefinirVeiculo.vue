<script setup lang="ts">
/** Visão do gestor (admin): fila de solicitações e escolha do carro. */
import { computed, ref } from "vue";
import { toast } from "vue-sonner";
import { Image as ImageIcon, Trash2 } from "lucide-vue-next";
import {
  vehicleRequests, type Vehicle, type VehicleRequest, type VehicleRequestDetail,
} from "@/services/api";
import { apiErrorMessage } from "@/composables/useResource";
import { STATUS_META, hm } from "@/lib/reservas";
import { formatDate } from "@/lib/utils";
import Button from "@/components/ui/Button.vue";
import Badge from "@/components/ui/Badge.vue";
import DataTable from "@/components/ui/DataTable.vue";
import Modal from "@/components/ui/Modal.vue";
import FotosModal from "./FotosModal.vue";
import RouteView from "./RouteView.vue";

const props = defineProps<{ requests: VehicleRequest[]; vehicles: Vehicle[] }>();
const emit = defineEmits<{ changed: [] }>();

const byWhen = (a: VehicleRequest, b: VehicleRequest) =>
  (a.use_date + a.start_time).localeCompare(b.use_date + b.start_time);
const pending = computed(() => props.requests.filter((r) => r.status === "aguardando").sort(byWhen));
const others = computed(() =>
  props.requests.filter((r) => r.status !== "aguardando").sort((a, b) => byWhen(b, a)),
);

/** Outra reserva que já ocupa o carro nesse horário. */
function conflict(v: Vehicle, r: VehicleRequest) {
  return props.requests.find(
    (s) =>
      s.id !== r.id && s.vehicle_id === v.id && (s.status === "definido" || s.status === "em_uso") &&
      s.use_date === r.use_date && hm(r.start_time) < hm(s.end_time) && hm(s.start_time) < hm(r.end_time),
  );
}

const pendingCols = [
  { key: "requester_name", label: "Colaborador" },
  { key: "use_date", label: "Data" },
  { key: "destination", label: "Destino" },
  { key: "estimated_km", label: "KM estimada" },
  { key: "_acoes", label: "" },
];
const otherCols = [
  { key: "requester_name", label: "Colaborador" },
  { key: "use_date", label: "Data" },
  { key: "plate", label: "Veículo" },
  { key: "status", label: "Situação" },
  { key: "_acoes", label: "" },
];

/* Definir veículo */
const target = ref<VehicleRequestDetail | null>(null);
const chosen = ref("");
const saving = ref(false);
async function openAssign(r: VehicleRequest) {
  try {
    target.value = await vehicleRequests.get(r.id);
    chosen.value = "";
  } catch (e) {
    toast.error(apiErrorMessage(e, "Erro ao abrir a solicitação"));
  }
}
async function confirm_() {
  if (!target.value || !chosen.value) return;
  saving.value = true;
  try {
    await vehicleRequests.assign(target.value.id, chosen.value);
    toast.success("Veículo definido.");
    target.value = null;
    emit("changed");
  } catch (e) {
    toast.error(apiErrorMessage(e));
    emit("changed"); // outro gestor pode ter ocupado o carro: atualiza a lista
  } finally {
    saving.value = false;
  }
}

const photos = ref<VehicleRequest | null>(null);
async function remove(r: VehicleRequest) {
  if (!window.confirm(`Excluir a solicitação de ${r.requester_name} (${formatDate(r.use_date)})?`)) return;
  try {
    await vehicleRequests.remove(r.id);
    toast.success("Solicitação excluída.");
    emit("changed");
  } catch (e) {
    toast.error(apiErrorMessage(e));
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h2 class="text-xl font-bold">Definir veículo</h2>
      <p class="mb-3 text-sm text-muted-foreground">Solicitações aguardando definição do gestor da frota.</p>
      <DataTable :columns="pendingCols" :data="pending" :editable="false" :deletable="false" empty-message="Nenhuma solicitação aguardando veículo.">
        <template #cell-requester_name="{ value }"><b>{{ value }}</b></template>
        <template #cell-use_date="{ row }">
          {{ formatDate(row.use_date) }}<div class="text-xs text-muted-foreground">{{ hm(row.start_time) }} às {{ hm(row.end_time) }}</div>
        </template>
        <template #cell-destination="{ row }">
          {{ row.destination }}<div class="text-xs text-muted-foreground">{{ row.purpose }}{{ row.notes ? ` · ${row.notes}` : "" }}</div>
        </template>
        <template #cell-estimated_km="{ row }"><b>{{ row.estimated_km != null ? `${row.estimated_km} km` : "Não informada" }}</b></template>
        <template #cell-_acoes="{ row }"><Button size="sm" @click="openAssign(row)">Definir veículo</Button></template>
      </DataTable>
    </div>

    <div>
      <h2 class="mb-3 text-xl font-bold">Reservas e uso</h2>
      <DataTable :columns="otherCols" :data="others" :editable="false" :deletable="false" empty-message="Nenhum veículo definido.">
        <template #cell-use_date="{ row }">
          {{ formatDate(row.use_date) }}<div class="text-xs text-muted-foreground">{{ hm(row.start_time) }} às {{ hm(row.end_time) }}</div>
        </template>
        <template #cell-plate="{ row }">
          <b>{{ row.vehicle_model }}</b><div class="text-xs text-muted-foreground">{{ row.plate }}</div>
        </template>
        <template #cell-status="{ value }"><Badge :tone="STATUS_META[value as keyof typeof STATUS_META].tone">{{ STATUS_META[value as keyof typeof STATUS_META].label }}</Badge></template>
        <template #cell-_acoes="{ row }">
          <div class="flex items-center justify-end gap-1">
            <Button v-if="row.photos_pickup || row.photos_return" variant="outline" size="sm" class="gap-1" @click="photos = row">
              <ImageIcon class="h-3 w-3" /> Fotos
            </Button>
            <Button variant="ghost" size="icon" title="Excluir" @click="remove(row)"><Trash2 class="h-3.5 w-3.5 text-destructive" /></Button>
          </div>
        </template>
      </DataTable>
    </div>

    <Modal
      :open="!!target"
      :title="target ? `Definir veículo · ${target.requester_name}` : ''"
      submit-label="Confirmar veículo"
      :saving="saving"
      @close="target = null"
      @submit="confirm_"
    >
      <template v-if="target">
        <p class="mb-3 text-sm">
          <b>{{ target.requester_name }}</b> · {{ formatDate(target.use_date) }}, {{ hm(target.start_time) }} às {{ hm(target.end_time) }}<br />
          {{ target.destination }}{{ target.notes ? ` · ${target.notes}` : "" }}<br />
          KM estimada: <b>{{ target.estimated_km ?? "Não informada" }}</b>{{ target.km_source === "manual" ? " (informada manualmente)" : "" }}
        </p>
        <RouteView v-if="target.route" :route="target.route" class="mb-3" />
        <p v-if="!vehicles.length" class="rounded-lg bg-warning/10 p-3 text-sm text-warning">
          Nenhum veículo reservável. Classifique os carros leves em <b>Veículos → Porte</b>.
        </p>
        <label
          v-for="v in vehicles"
          :key="v.id"
          class="mb-2 flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm"
          :class="[conflict(v, target) ? 'cursor-not-allowed opacity-55' : '', chosen === v.id ? 'border-ink bg-brand-500/15' : '']"
        >
          <input v-model="chosen" type="radio" name="veh" :value="v.id" :disabled="!!conflict(v, target)" class="accent-primary" />
          <span><b>{{ v.vehicle_model || v.plate }}</b><br /><span class="text-xs text-muted-foreground">{{ v.plate }}</span></span>
          <span class="ml-auto text-right text-xs">
            <template v-if="conflict(v, target)">Reservado {{ hm(conflict(v, target)!.start_time) }} às {{ hm(conflict(v, target)!.end_time) }}</template>
            <Badge v-else tone="bg-success/10 text-success border-success/20">Disponível</Badge>
          </span>
        </label>
      </template>
    </Modal>

    <FotosModal :request="photos" @close="photos = null" />
  </div>
</template>
