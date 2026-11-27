<script setup lang="ts">
/** Um QR fixo por carro (para colar no painel): abre a retirada/devolução daquele carro. */
import { computed } from "vue";
import { RouterLink } from "vue-router";
import qrcode from "qrcode-generator";
import type { Vehicle } from "@/services/api";

const props = defineProps<{ vehicles: Vehicle[] }>();

// O SVG é gerado localmente a partir da URL do nosso próprio app (sem HTML de terceiros).
const cards = computed(() =>
  props.vehicles.map((v) => {
    const path = `/reservas/carro/${encodeURIComponent(v.plate)}`;
    const q = qrcode(0, "M");
    q.addData(`${window.location.origin}${path}`);
    q.make();
    return { v, path, svg: q.createSvgTag({ cellSize: 4, margin: 16, scalable: true }) };
  }),
);
</script>

<template>
  <div>
    <h2 class="text-xl font-bold">QR Codes dos veículos</h2>
    <p class="mb-4 text-sm text-muted-foreground">Um código fixo por carro, para colar no painel. Só carros leves e ativos.</p>
    <p v-if="!cards.length" class="rounded-lg bg-warning/10 p-3 text-sm text-warning">
      Nenhum veículo reservável. Classifique os carros leves em <b>Veículos → Porte</b>.
    </p>
    <div class="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">
      <div v-for="c in cards" :key="c.v.id" class="rounded-xl border bg-card p-5 text-center shadow-card">
        <b>{{ c.v.vehicle_model || c.v.plate }}</b>
        <div class="text-xs text-muted-foreground">{{ c.v.plate }}</div>
        <div class="mx-auto my-3 h-44 w-44 [&>svg]:h-full [&>svg]:w-full" v-html="c.svg" />
        <p class="mb-2 text-sm font-semibold">Leia para retirar ou devolver</p>
        <RouterLink :to="c.path" class="text-xs font-semibold text-primary underline">Abrir</RouterLink>
      </div>
    </div>
  </div>
</template>
