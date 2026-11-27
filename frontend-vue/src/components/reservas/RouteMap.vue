<script setup lang="ts">
/**
 * Editor de trajeto: clique no mapa marca destinos/paradas (até 5), a rota e a KM
 * saem do OSRM. Se o cálculo falhar, a KM pode ser informada à mão.
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CIDADES, OSRM_URL, SEDE, TILES_URL, km1, thin } from "@/lib/reservas";
import type { LatLng, RouteData } from "@/services/api";

const props = defineProps<{ km: number | string }>();
const emit = defineEmits<{
  "update:km": [v: number | string];
  "update:source": [v: "rota" | "manual"];
  "update:route": [v: RouteData | null];
  city: [name: string];
}>();

type Alt = { dist: number; dur: number; line: LatLng[] };
const MAX_POINTS = 5;

const el = ref<HTMLElement | null>(null);
const points = ref<LatLng[]>([]);
const roundTrip = ref(true);
const alts = ref<Alt[]>([]);
const sel = ref(0);
const status = ref("Clique no mapa para marcar o destino.");
const manual = ref(false);

let map: L.Map | null = null;
let markers: L.LayerGroup;
let polyline: L.Polyline | null = null;
let origin: LatLng = [...SEDE];
let seq = 0;
let timer: number | undefined;
const cache = new Map<string, any>();

const pin = (label: string, dark: boolean) =>
  L.divIcon({ className: `f8-pin${dark ? " f8-pin-dark" : ""}`, html: label, iconSize: [26, 26], iconAnchor: [13, 13] });

onMounted(() => {
  map = L.map(el.value!, { zoomAnimation: false }).setView(SEDE, 10);
  L.tileLayer(TILES_URL, {
    maxZoom: 19,
    referrerPolicy: "strict-origin-when-cross-origin",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  })
    .on("tileerror", () => (status.value = "Mapa indisponível neste momento. Informe a KM manualmente."))
    .addTo(map);
  markers = L.layerGroup().addTo(map);
  map.on("click", (e) => addPoint([e.latlng.lat, e.latlng.lng]));
  drawMarkers();
  // o modal anima a abertura: recalcula o tamanho depois
  window.setTimeout(() => map?.invalidateSize(), 80);
});

onBeforeUnmount(() => {
  clearTimeout(timer);
  seq++;
  map?.remove();
  map = null;
});

function drawMarkers() {
  markers.clearLayers();
  [origin, ...points.value].forEach((c, i) =>
    L.marker(c, { draggable: true, icon: pin(i ? String(i) : "S", !i), title: i ? `Ponto ${i}` : "Saída" })
      .on("dragend", (e) => {
        const q = (e.target as L.Marker).getLatLng();
        if (i) points.value[i - 1] = [q.lat, q.lng];
        else origin = [q.lat, q.lng];
        drawMarkers();
        calc();
      })
      .addTo(markers),
  );
}

function emitRoute() {
  if (!points.value.length) return emit("update:route", null);
  const line = alts.value[sel.value]?.line ?? null;
  emit("update:route", {
    o: origin,
    p: points.value.map((p) => [...p] as LatLng),
    line: line ? thin(line) : null,
    round_trip: roundTrip.value,
  });
}

function reset() {
  clearTimeout(timer);
  seq++;
  alts.value = [];
  sel.value = 0;
  manual.value = false;
  polyline?.remove();
  polyline = null;
  emit("update:km", "");
  emitRoute();
}

function addPoint(c: LatLng) {
  if (points.value.length >= MAX_POINTS) return;
  points.value.push(c);
  drawMarkers();
  calc();
}
function undo() {
  points.value.pop();
  drawMarkers();
  calc();
}
function clearAll() {
  points.value = [];
  drawMarkers();
  calc();
}
function addCity(e: Event) {
  const name = (e.target as HTMLSelectElement).value;
  (e.target as HTMLSelectElement).value = "";
  if (!name) return;
  addPoint([...CIDADES[name]] as LatLng);
  map?.setView(CIDADES[name], 11);
  emit("city", name);
}

function calc() {
  reset();
  if (!points.value.length) {
    status.value = "Clique no mapa para marcar o destino.";
    return;
  }
  status.value = "Calculando a rota...";
  const mine = ++seq;
  const simple = points.value.length === 1;
  const seqPts = [origin, ...points.value, ...(roundTrip.value && !simple ? [origin] : [])];
  const url =
    OSRM_URL +
    seqPts.map((c) => `${c[1].toFixed(5)},${c[0].toFixed(5)}`).join(";") +
    `?overview=full&geometries=geojson&alternatives=${simple}`;
  // 1 s de espera agrupa cliques seguidos; respostas ficam em cache
  timer = window.setTimeout(async () => {
    try {
      let j = cache.get(url);
      if (!j) {
        const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
        j = await r.json();
        if (!r.ok || j.code !== "Ok") throw new Error(j.code);
        cache.set(url, j);
      }
      if (mine !== seq) return;
      alts.value = j.routes.map((r: any) => ({
        dist: (r.distance / 1000) * (roundTrip.value && simple ? 2 : 1),
        dur: r.duration / 60,
        line: r.geometry.coordinates.map((c: number[]) => [c[1], c[0]] as LatLng),
      }));
      choose(0);
    } catch {
      if (mine !== seq) return;
      status.value = "Não foi possível calcular a rota. Informe a KM estimada manualmente.";
      manual.value = true;
      emitRoute();
    }
  }, 1000);
}

function choose(i: number) {
  sel.value = i;
  const a = alts.value[i];
  polyline?.remove();
  polyline = L.polyline(a.line, { color: "#0B0B0B", weight: 5 }).addTo(map!);
  map!.fitBounds(polyline.getBounds(), { padding: [24, 24] });
  emit("update:km", Math.round(a.dist * 10) / 10);
  emit("update:source", "rota");
  status.value =
    roundTrip.value && points.value.length === 1
      ? "Ida e volta, com a volta pelo mesmo caminho."
      : "Distância calculada pela rota.";
  emitRoute();
}

watch(roundTrip, calc);

function onKmInput(e: Event) {
  emit("update:km", (e.target as HTMLInputElement).value);
  emit("update:source", "manual");
}
</script>

<template>
  <div class="space-y-2">
    <p class="text-xs text-muted-foreground">
      Clique no mapa para marcar o destino. Novos cliques criam paradas (até {{ MAX_POINTS }}). Arraste os pontos para ajustar,
      inclusive a saída (S), que está em posição ilustrativa.
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <select class="ui-input h-8 min-w-[180px] flex-1 text-xs" aria-label="Adicionar cidade ao trajeto" @change="addCity">
        <option value="">Adicionar cidade ao trajeto</option>
        <option v-for="c in Object.keys(CIDADES)" :key="c">{{ c }}</option>
      </select>
      <button type="button" class="rounded-lg border px-3 py-1.5 text-xs font-semibold hover:bg-muted" @click="undo">Desfazer ponto</button>
      <button type="button" class="rounded-lg border px-3 py-1.5 text-xs font-semibold hover:bg-muted" @click="clearAll">Limpar</button>
      <label class="flex items-center gap-1.5 text-xs font-medium">
        <input v-model="roundTrip" type="checkbox" class="h-4 w-4 accent-primary" /> Ida e volta
      </label>
    </div>
    <div ref="el" class="relative z-0 h-72 rounded-lg border bg-muted" />
    <div v-if="alts.length > 1" class="space-y-1">
      <label v-for="(a, k) in alts" :key="k" class="flex items-center gap-2 text-xs">
        <input type="radio" name="rota" :checked="k === sel" class="accent-primary" @change="choose(k)" />
        Trajeto {{ k + 1 }}: {{ km1(a.dist) }} km, cerca de {{ Math.round(a.dur) }} min por trecho
      </label>
    </div>
    <p class="text-xs text-muted-foreground" role="status">{{ status }}</p>
    <div>
      <label class="mb-1 block text-xs font-medium text-muted-foreground">KM estimada *</label>
      <input
        type="number"
        min="0.1"
        step="0.1"
        class="ui-input"
        :value="props.km"
        :readonly="!manual"
        placeholder="Calculada ao marcar o trajeto"
        @input="onKmInput"
      />
    </div>
  </div>
</template>

<style>
.f8-pin {
  background: #ffd400;
  border: 2px solid #000;
  border-radius: 50%;
  font: 700 12px/22px Inter, sans-serif;
  text-align: center;
  color: #000;
}
.f8-pin-dark {
  background: #000;
  color: #ffd400;
}
</style>
