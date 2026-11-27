<script setup lang="ts">
import { computed, ref } from "vue";
import { Image as ImageIcon } from "lucide-vue-next";
import type { VehicleRequest } from "@/services/api";
import { dt, hm } from "@/lib/reservas";
import { formatDate } from "@/lib/utils";
import Button from "@/components/ui/Button.vue";
import DataTable from "@/components/ui/DataTable.vue";
import EtapaModal from "./EtapaModal.vue";
import FotosModal from "./FotosModal.vue";

const props = defineProps<{ requests: VehicleRequest[] }>();
const emit = defineEmits<{ changed: [] }>();

const byWhen = (a: VehicleRequest, b: VehicleRequest) =>
  (a.use_date + a.start_time).localeCompare(b.use_date + b.start_time);
const waiting = computed(() => props.requests.filter((r) => r.status === "definido").sort(byWhen));
const inUse = computed(() => props.requests.filter((r) => r.status === "em_uso").sort(byWhen));
const returned = computed(() => props.requests.filter((r) => r.status === "devolvido").sort((a, b) => byWhen(b, a)));
const busyVehicle = (r: VehicleRequest) => inUse.value.some((u) => u.vehicle_id === r.vehicle_id);

const cols = (...extra: { key: string; label: string }[]) => [
  { key: "requester_name", label: "Colaborador" }, ...extra,
];
const waitingCols = cols({ key: "use_date", label: "Retirada" }, { key: "plate", label: "Veículo" }, { key: "_acoes", label: "" });
const useCols = cols({ key: "pickup_at", label: "Retirado em" }, { key: "plate", label: "Veículo" }, { key: "km_out", label: "KM de saída" }, { key: "_acoes", label: "" });
const doneCols = cols(
  { key: "plate", label: "Veículo" }, { key: "return_at", label: "Devolvido em" }, { key: "km_out", label: "KM saída" },
  { key: "km_in", label: "KM entrada" }, { key: "estimated_km", label: "KM estimada" }, { key: "_rodados", label: "KM rodados" }, { key: "_acoes", label: "" },
);

const step = ref<VehicleRequest | null>(null);
const photos = ref<VehicleRequest | null>(null);
function done() {
  step.value = null;
  emit("changed");
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h2 class="text-xl font-bold">Retirada e devolução</h2>
      <p class="text-sm text-muted-foreground">
        Leia o QR Code do carro (ou use os botões) para anotar o KM, a data, o horário e tirar as fotos.
      </p>
    </div>

    <section>
      <h3 class="mb-2 font-semibold">Aguardando retirada</h3>
      <DataTable :columns="waitingCols" :data="waiting" :editable="false" :deletable="false" empty-message="Nenhuma retirada pendente.">
        <template #cell-use_date="{ row }">
          {{ formatDate(row.use_date) }}<div class="text-xs text-muted-foreground">{{ hm(row.start_time) }}</div>
        </template>
        <template #cell-plate="{ row }"><b>{{ row.vehicle_model }}</b><div class="text-xs text-muted-foreground">{{ row.plate }}</div></template>
        <template #cell-_acoes="{ row }">
          <span v-if="busyVehicle(row)" class="text-xs text-muted-foreground">Carro ainda não devolvido</span>
          <Button v-else size="sm" @click="step = row">Registrar retirada</Button>
        </template>
      </DataTable>
    </section>

    <section>
      <h3 class="mb-2 font-semibold">Veículos em uso</h3>
      <DataTable :columns="useCols" :data="inUse" :editable="false" :deletable="false" empty-message="Nenhum veículo em uso.">
        <template #cell-pickup_at="{ value }">{{ dt(value) }}</template>
        <template #cell-plate="{ row }"><b>{{ row.vehicle_model }}</b><div class="text-xs text-muted-foreground">{{ row.plate }}</div></template>
        <template #cell-km_out="{ value }">{{ value?.toLocaleString("pt-BR") }}</template>
        <template #cell-_acoes="{ row }">
          <div class="flex items-center justify-end gap-1">
            <Button variant="outline" size="sm" class="gap-1" @click="photos = row"><ImageIcon class="h-3 w-3" /> Fotos</Button>
            <Button size="sm" @click="step = row">Registrar devolução</Button>
          </div>
        </template>
      </DataTable>
    </section>

    <section>
      <h3 class="mb-2 font-semibold">Devoluções registradas</h3>
      <DataTable :columns="doneCols" :data="returned" :editable="false" :deletable="false" empty-message="Nenhuma devolução registrada.">
        <template #cell-plate="{ row }"><b>{{ row.vehicle_model }}</b><div class="text-xs text-muted-foreground">{{ row.plate }}</div></template>
        <template #cell-return_at="{ value }">{{ dt(value) }}</template>
        <template #cell-km_out="{ value }">{{ value?.toLocaleString("pt-BR") }}</template>
        <template #cell-km_in="{ value }">{{ value?.toLocaleString("pt-BR") }}</template>
        <template #cell-estimated_km="{ value }">{{ value ?? "—" }}</template>
        <template #cell-_rodados="{ row }"><b>{{ ((row.km_in ?? 0) - (row.km_out ?? 0)).toLocaleString("pt-BR") }}</b></template>
        <template #cell-_acoes="{ row }">
          <Button variant="outline" size="sm" class="gap-1" @click="photos = row"><ImageIcon class="h-3 w-3" /> Fotos</Button>
        </template>
      </DataTable>
    </section>

    <EtapaModal :request="step" @close="step = null" @done="done" />
    <FotosModal :request="photos" @close="photos = null" />
  </div>
</template>
