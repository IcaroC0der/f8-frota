<script setup lang="ts">
/** Mostra um trajeto já salvo (somente leitura). */
import { onBeforeUnmount, onMounted, ref } from "vue";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { TILES_URL } from "@/lib/reservas";
import type { RouteData } from "@/services/api";

const props = defineProps<{ route: RouteData }>();
const el = ref<HTMLElement | null>(null);
let map: L.Map | null = null;

onMounted(() => {
  map = L.map(el.value!, { zoomAnimation: false });
  L.tileLayer(TILES_URL, {
    maxZoom: 19,
    referrerPolicy: "strict-origin-when-cross-origin",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);
  const pts = [props.route.o, ...props.route.p];
  pts.forEach((c, i) =>
    L.marker(c, {
      icon: L.divIcon({ className: `f8-pin${i ? "" : " f8-pin-dark"}`, html: i ? String(i) : "S", iconSize: [26, 26], iconAnchor: [13, 13] }),
    }).addTo(map!),
  );
  if (props.route.line) L.polyline(props.route.line, { color: "#0B0B0B", weight: 5 }).addTo(map);
  map.fitBounds(L.latLngBounds(props.route.line ?? pts), { padding: [24, 24] });
  window.setTimeout(() => map?.invalidateSize(), 80);
});
onBeforeUnmount(() => {
  map?.remove();
  map = null;
});
</script>

<template>
  <div ref="el" class="relative z-0 h-56 rounded-lg border bg-muted" />
</template>
