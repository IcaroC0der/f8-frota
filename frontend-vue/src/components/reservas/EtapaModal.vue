<script setup lang="ts">
/** Retirada (status "definido") ou devolução (status "em_uso") de um veículo reservado. */
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { toast } from "vue-sonner";
import { Camera } from "lucide-vue-next";
import { vehicleRequests, uploadFile, type PhotoKey, type PhotoSet, type VehicleRequest } from "@/services/api";
import { apiErrorMessage } from "@/composables/useResource";
import { PHOTOS, dt, hm, nowHM, reduceImage, todayISO } from "@/lib/reservas";
import Modal from "@/components/ui/Modal.vue";
import FormField from "@/components/ui/FormField.vue";

const props = defineProps<{ request: VehicleRequest | null }>();
const emit = defineEmits<{ close: []; done: [] }>();

const isPickup = computed(() => props.request?.status === "definido");
const label = computed(() => (isPickup.value ? "retirada" : "devolução"));
const saving = ref(false);
const error = ref("");
const form = reactive({ km: "" as number | string, date: "", time: "" });
const files = reactive<Partial<Record<PhotoKey, File>>>({});
const previews = reactive<Partial<Record<PhotoKey, string>>>({});

function clearPhotos() {
  Object.values(previews).forEach((u) => u && URL.revokeObjectURL(u));
  for (const k of PHOTOS) {
    delete files[k.key];
    delete previews[k.key];
  }
}

watch(
  () => props.request,
  (r) => {
    clearPhotos();
    error.value = "";
    if (!r) return;
    Object.assign(form, { km: "", date: todayISO(), time: nowHM() });
  },
  { immediate: true },
);
onBeforeUnmount(clearPhotos);

const driven = computed(() => {
  const r = props.request;
  const km = Number(form.km);
  return !isPickup.value && r?.km_out != null && form.km !== "" && km >= r.km_out ? km - r.km_out : null;
});

function pick(key: PhotoKey, e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = "";
  if (!f) return;
  if (previews[key]) URL.revokeObjectURL(previews[key]!);
  files[key] = f;
  previews[key] = URL.createObjectURL(f);
}

async function submit() {
  const r = props.request;
  if (!r) return;
  error.value = "";
  if (form.km === "" || !form.date || !form.time) return (error.value = "Informe o KM, a data e o horário.");
  const km = Number(form.km);
  if (!isPickup.value && r.km_out != null && km < r.km_out)
    return (error.value = "O KM de entrada não pode ser menor que o KM de saída.");
  const missing = PHOTOS.filter((p) => !files[p.key]);
  if (missing.length) return (error.value = `Faltam fotos: ${missing.map((m) => m.title).join(", ")}.`);

  saving.value = true;
  try {
    const entries = await Promise.all(
      PHOTOS.map(async (p) => [p.key, (await uploadFile(await reduceImage(files[p.key]!))).url] as const),
    );
    const payload = { km, date: form.date, time: form.time, photos: Object.fromEntries(entries) as PhotoSet };
    if (isPickup.value) await vehicleRequests.pickup(r.id, payload);
    else await vehicleRequests.returnVehicle(r.id, payload);
    toast.success(isPickup.value ? `Retirada registrada do veículo ${r.plate}.` : `Devolução registrada${driven.value != null ? `: ${driven.value} km rodados` : ""}.`);
    emit("done");
  } catch (e) {
    error.value = apiErrorMessage(e, "Não foi possível registrar. Tente novamente.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Modal
    :open="!!request"
    :title="request ? `${isPickup ? 'Retirada' : 'Devolução'} · ${request.plate}` : ''"
    :submit-label="`Confirmar ${label}`"
    :saving="saving"
    @close="emit('close')"
    @submit="submit"
  >
    <template v-if="request">
      <p class="mb-3 text-sm">
        <b>{{ request.vehicle_model || request.plate }}</b> · {{ request.requester_name }}<br />
        <span class="text-xs text-muted-foreground">
          {{ isPickup ? `Retirada prevista: ${request.use_date.split("-").reverse().join("/")} às ${hm(request.start_time)}` : `Retirado em ${dt(request.pickup_at)} com ${request.km_out?.toLocaleString("pt-BR")} km` }}
          · KM estimada: {{ request.estimated_km ?? "—" }}
        </span>
      </p>
      <div class="grid grid-cols-2 gap-3">
        <FormField :label="`KM de ${isPickup ? 'saída' : 'entrada'}`" required class="col-span-2">
          <input v-model="form.km" type="number" inputmode="numeric" min="0" class="ui-input" />
          <span v-if="isPickup" class="mt-1 block text-xs text-muted-foreground">Confira o valor no painel do carro.</span>
        </FormField>
        <FormField :label="`Data da ${label}`" required><input v-model="form.date" type="date" class="ui-input" /></FormField>
        <FormField :label="`Horário da ${label}`" required><input v-model="form.time" type="time" class="ui-input" /></FormField>
      </div>
      <p v-if="!isPickup" class="mt-3 text-sm">
        KM rodados: <b>{{ driven != null ? `${driven.toLocaleString("pt-BR")} km` : "a calcular" }}</b>
      </p>

      <p class="mt-4 text-sm font-semibold">Fotos do veículo *</p>
      <p class="text-xs text-muted-foreground">No celular, o botão abre a câmera. No computador, abre a escolha de um arquivo.</p>
      <div class="mt-2 grid grid-cols-2 gap-3">
        <div
          v-for="p in PHOTOS"
          :key="p.key"
          class="flex flex-col gap-1.5 rounded-lg border p-2.5"
          :class="files[p.key] ? 'border-foreground' : ''"
        >
          <b class="text-xs">{{ p.title }}</b>
          <span class="text-[11px] text-muted-foreground">{{ p.hint }}</span>
          <div class="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md bg-muted text-xs text-muted-foreground">
            <img v-if="previews[p.key]" :src="previews[p.key]" :alt="`Foto: ${p.title}`" class="h-full w-full object-contain" />
            <span v-else>Sem foto</span>
          </div>
          <label class="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold hover:bg-muted">
            <Camera class="h-3.5 w-3.5" />
            {{ files[p.key] ? "Tirar outra" : "Tirar foto" }}
            <input type="file" accept="image/*" capture="environment" class="sr-only" :aria-label="`Tirar foto: ${p.title}`" @change="pick(p.key, $event)" />
          </label>
        </div>
      </div>
      <p v-if="error" class="mt-3 text-sm font-medium text-destructive" role="alert">{{ error }}</p>
    </template>
  </Modal>
</template>
