<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { toast } from "vue-sonner";
import { Plus } from "lucide-vue-next";
import {
  vehicleRequests, type Availability, type VehicleRequest, type VehicleRequestDetail,
} from "@/services/api";
import { apiErrorMessage } from "@/composables/useResource";
import {
  HOURS, HOUR_PX, STATUS_META, addDays, hh, hm, hoursOf, isPast, nowHM, todayISO,
} from "@/lib/reservas";
import Button from "@/components/ui/Button.vue";
import Badge from "@/components/ui/Badge.vue";
import Modal from "@/components/ui/Modal.vue";
import SolicitarModal from "./SolicitarModal.vue";
import RouteView from "./RouteView.vue";

const props = defineProps<{ mine: VehicleRequest[] }>();
const emit = defineEmits<{ changed: [] }>();

const day = ref(todayISO());
const avail = ref<Availability | null>(null);

async function loadAvailability() {
  avail.value = null;
  try {
    avail.value = await vehicleRequests.availability(day.value);
  } catch (e) {
    toast.error(apiErrorMessage(e, "Erro ao carregar a disponibilidade"));
  }
}
watch(day, loadAvailability, { immediate: true });

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", o).replace(/\.$/, "");
const title = computed(() => {
  const t = fmt(day.value, { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
});
const first = computed(() => (addDays(day.value, -3) < todayISO() ? todayISO() : addDays(day.value, -3)));
const strip = computed(() => Array.from({ length: 7 }, (_, n) => addDays(first.value, n)));
const mineToday = computed(() => props.mine.filter((r) => r.use_date === day.value));
const hasOn = (d: string) => props.mine.some((r) => r.use_date === d);

function freeAt(h: number): number {
  const a = avail.value;
  if (!a) return 0;
  const s = hh(h), e = hh(h + 1);
  const taken = new Set(a.busy.filter((b) => hm(b.start_time) < e && s < hm(b.end_time)).map((b) => b.vehicle_id));
  return Math.max(0, a.reservable - taken.size);
}
const mineAt = (h: number) =>
  mineToday.value.some((r) => hm(r.start_time) < hh(h + 1) && hh(h) < hm(r.end_time));
const top = (t: string) => (hoursOf(t) - 7) * HOUR_PX;
const nowTop = computed(() => (day.value === todayISO() ? top(nowHM()) : null));

function move(n: number) {
  const d = addDays(day.value, n);
  day.value = d < todayISO() ? todayISO() : d;
}
function onPickDate(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  if (v >= todayISO()) day.value = v;
}

/* Solicitar */
const form = ref({ open: false, start: "", end: "" });
function openForm(h?: number) {
  form.value = { open: true, start: h != null ? hh(h) : "", end: h != null ? hh(h + 1) : "" };
}
function onSaved(date: string) {
  form.value.open = false;
  day.value = date;
  emit("changed");
}

/* Detalhe */
const detail = ref<VehicleRequestDetail | null>(null);
async function showDetail(r: VehicleRequest) {
  try {
    detail.value = await vehicleRequests.get(r.id);
  } catch (e) {
    toast.error(apiErrorMessage(e, "Erro ao abrir a solicitação"));
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-xl font-bold">Minha agenda do dia</h2>
        <p class="text-sm text-muted-foreground">{{ title }}</p>
      </div>
      <Button @click="openForm()"><Plus class="h-4 w-4" /> Solicitar veículo</Button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex gap-2">
        <Button variant="outline" size="sm" :disabled="day <= todayISO()" @click="move(-1)">Anterior</Button>
        <Button variant="outline" size="sm" @click="day = todayISO()">Hoje</Button>
        <Button variant="outline" size="sm" @click="move(1)">Próximo</Button>
      </div>
      <input type="date" class="ui-input w-auto" aria-label="Escolher data" :min="todayISO()" :value="day" @change="onPickDate" />
    </div>

    <div class="my-4 grid grid-cols-7 gap-1.5">
      <button
        v-for="d in strip"
        :key="d"
        type="button"
        class="rounded-xl border py-1.5 text-center text-base font-bold leading-tight transition-colors"
        :class="d === day ? 'border-ink bg-ink text-white' : 'bg-card hover:bg-muted'"
        @click="day = d"
      >
        <small class="block text-[10px] font-semibold uppercase" :class="d === day ? 'text-brand-500' : 'text-muted-foreground'">
          {{ fmt(d, { weekday: "short" }) }}
        </small>
        {{ d.slice(8) }}
        <i class="mx-auto mt-0.5 block h-1.5 w-1.5 rounded-full" :class="hasOn(d) ? 'bg-brand-500' : ''" />
      </button>
    </div>

    <div class="rounded-xl border bg-card p-3 shadow-card">
      <div class="relative">
        <div v-for="h in HOURS" :key="h" class="grid grid-cols-[54px_1fr]" :style="{ height: `${HOUR_PX}px` }">
          <span class="-translate-y-2 text-xs text-muted-foreground">{{ hh(h) }}</span>
          <button
            v-if="isPast(day, hh(h))"
            type="button"
            disabled
            class="border-t bg-muted/60"
            aria-label="Horário encerrado"
          />
          <button
            v-else-if="!avail || !freeAt(h)"
            type="button"
            disabled
            class="flex items-start justify-end border-t bg-[repeating-linear-gradient(45deg,#ececec_0_6px,#f7f7f7_6px_12px)] p-1.5 text-[11px] font-semibold text-muted-foreground dark:bg-muted"
          >
            {{ !avail ? "" : mineAt(h) ? "" : "Lotado" }}
          </button>
          <button
            v-else
            type="button"
            :disabled="mineAt(h)"
            class="flex items-start justify-end border-t p-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-brand-500/15 hover:font-semibold hover:text-foreground disabled:hover:bg-transparent"
            :aria-label="`Solicitar às ${hh(h)}`"
            @click="openForm(h)"
          >
            <template v-if="!mineAt(h)">+ Solicitar · {{ freeAt(h) }} livre{{ freeAt(h) > 1 ? "s" : "" }}</template>
          </button>
        </div>

        <button
          v-for="r in mineToday"
          :key="r.id"
          type="button"
          class="absolute left-[60px] right-1 block overflow-hidden rounded-lg border border-l-4 px-3 py-1.5 text-left text-sm text-ink"
          :class="
            r.status === 'aguardando' ? 'border-brand-500 border-dashed bg-brand-500/25'
            : r.status === 'devolvido' ? 'border-success/40 bg-success/15'
            : 'border-brand-600 bg-brand-500'
          "
          :style="{ top: `${top(hm(r.start_time)) + 2}px`, height: `${top(hm(r.end_time)) - top(hm(r.start_time)) - 4}px` }"
          @click="showDetail(r)"
        >
          <b class="block">{{ hm(r.start_time) }} às {{ hm(r.end_time) }} · {{ r.destination }}</b>
          <span class="block text-xs">{{ r.purpose }} · {{ r.estimated_km ?? "—" }} km estimados</span>
          <span class="block text-xs">
            {{ r.plate ? `${r.vehicle_model ?? ""} · ${r.plate}` : "Aguardando o gestor definir o veículo" }}{{ r.status === "devolvido" ? " · Devolvido" : "" }}
          </span>
        </button>

        <div v-if="nowTop != null && nowTop >= 0" class="pointer-events-none absolute left-[54px] right-0 z-[2] h-0.5 bg-destructive" :style="{ top: `${nowTop}px` }" />
      </div>
    </div>

    <SolicitarModal :open="form.open" :date="day" :start="form.start" :end="form.end" @close="form.open = false" @saved="onSaved" />

    <Modal :open="!!detail" :title="detail ? `Solicitação · ${detail.destination}` : ''" submit-label="Fechar" @close="detail = null" @submit="detail = null">
      <template v-if="detail">
        <Badge :tone="STATUS_META[detail.status].tone">{{ STATUS_META[detail.status].label }}</Badge>
        <p class="mt-3 text-sm">
          {{ detail.use_date.split("-").reverse().join("/") }}, {{ hm(detail.start_time) }} às {{ hm(detail.end_time) }}<br />
          {{ detail.destination }} · {{ detail.purpose }}
        </p>
        <p class="mt-2 text-sm">
          <template v-if="detail.plate"><b>{{ detail.vehicle_model }}</b> · {{ detail.plate }}</template>
          <span v-else class="text-muted-foreground">Veículo a definir pelo gestor</span>
        </p>
        <p class="mt-2 text-sm">KM estimada: <b>{{ detail.estimated_km ?? "Não informada" }}</b></p>
        <p v-if="detail.notes" class="mt-2 text-sm text-muted-foreground">{{ detail.notes }}</p>
        <div class="mt-3">
          <RouteView v-if="detail.route" :route="detail.route" />
          <p v-else class="text-xs text-muted-foreground">Solicitação sem trajeto desenhado.</p>
        </div>
      </template>
    </Modal>
  </div>
</template>
