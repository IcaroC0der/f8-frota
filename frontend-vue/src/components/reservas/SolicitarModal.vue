<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import { toast } from "vue-sonner";
import { vehicleRequests, type RouteData } from "@/services/api";
import { apiErrorMessage } from "@/composables/useResource";
import { OPEN_FROM, OPEN_TO, PURPOSES, isPast, todayISO } from "@/lib/reservas";
import Modal from "@/components/ui/Modal.vue";
import FormField from "@/components/ui/FormField.vue";
import RouteMap from "./RouteMap.vue";

const props = defineProps<{ open: boolean; date: string; start: string; end: string }>();
const emit = defineEmits<{ close: []; saved: [date: string] }>();

const saving = ref(false);
const error = ref("");
const form = reactive({
  use_date: "", start_time: "", end_time: "", destination: "", purpose: "", notes: "",
  km: "" as number | string, km_source: "manual" as "rota" | "manual", route: null as RouteData | null,
});

watch(
  () => props.open,
  (o) => {
    if (!o) return;
    Object.assign(form, {
      use_date: props.date, start_time: props.start, end_time: props.end, destination: "",
      purpose: "", notes: "", km: "", km_source: "manual", route: null,
    });
    error.value = "";
  },
);

function onCity(name: string) {
  if (!form.destination.trim()) form.destination = `${name}, GO`;
}

async function submit() {
  error.value = "";
  const f = form;
  if (!f.use_date || !f.start_time || !f.end_time || !f.destination.trim() || !f.purpose)
    return (error.value = "Preencha os campos obrigatórios.");
  if (isPast(f.use_date, f.start_time)) return (error.value = "Informe uma data e um horário futuros.");
  if (f.end_time <= f.start_time) return (error.value = "A devolução deve ser posterior à retirada.");
  if (f.start_time < OPEN_FROM || f.end_time > OPEN_TO) return (error.value = "Informe um horário entre 07:00 e 19:00.");
  if (!f.route) return (error.value = "Marque o trajeto no mapa.");
  const km = Number(f.km);
  if (!(km > 0)) return (error.value = "Aguarde o cálculo da rota ou informe a KM estimada.");
  saving.value = true;
  try {
    await vehicleRequests.create({
      use_date: f.use_date, start_time: f.start_time, end_time: f.end_time,
      destination: f.destination.trim(), purpose: f.purpose, notes: f.notes.trim() || null,
      estimated_km: km, km_source: f.km_source, route: f.route,
    });
    toast.success("Solicitação enviada ao gestor da frota.");
    emit("saved", f.use_date);
  } catch (e) {
    error.value = apiErrorMessage(e, "Não foi possível enviar a solicitação.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Modal :open="open" title="Solicitar veículo" submit-label="Enviar solicitação" :saving="saving" @close="emit('close')" @submit="submit">
    <div class="grid grid-cols-2 gap-3">
      <FormField label="Data de utilização" required class="col-span-2">
        <input v-model="form.use_date" type="date" :min="todayISO()" class="ui-input" />
      </FormField>
      <FormField label="Horário de retirada" required>
        <input v-model="form.start_time" type="time" class="ui-input" />
      </FormField>
      <FormField label="Previsão de devolução" required>
        <input v-model="form.end_time" type="time" class="ui-input" />
      </FormField>
      <FormField label="Destino" required class="col-span-2">
        <input v-model="form.destination" class="ui-input" placeholder="Cidade, bairro ou local" />
      </FormField>
      <div class="col-span-2">
        <span class="mb-1 block text-sm font-medium">Trajeto <span class="text-destructive">*</span></span>
        <RouteMap
          v-model:km="form.km"
          v-model:source="form.km_source"
          v-model:route="form.route"
          @city="onCity"
        />
      </div>
      <FormField label="Finalidade" required class="col-span-2">
        <select v-model="form.purpose" class="ui-input">
          <option value="">Selecione</option>
          <option v-for="p in PURPOSES" :key="p">{{ p }}</option>
        </select>
      </FormField>
      <FormField label="Observação" class="col-span-2">
        <input v-model="form.notes" class="ui-input" placeholder="Ex.: transporte de material" />
      </FormField>
    </div>
    <p v-if="error" class="mt-3 text-sm font-medium text-destructive" role="alert">{{ error }}</p>
  </Modal>
</template>
