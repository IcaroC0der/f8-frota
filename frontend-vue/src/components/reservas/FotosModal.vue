<script setup lang="ts">
import { PHOTOS } from "@/lib/reservas";
import type { PhotoKey, VehicleRequest } from "@/services/api";
import Modal from "@/components/ui/Modal.vue";

defineProps<{ request: VehicleRequest | null }>();
const emit = defineEmits<{ close: [] }>();

const src = (set: Record<PhotoKey, string> | null | undefined, k: PhotoKey) => set?.[k] ?? null;
</script>

<template>
  <Modal :open="!!request" :title="request ? `Fotos · ${request.plate}` : ''" submit-label="Fechar" @close="emit('close')" @submit="emit('close')">
    <template v-if="request">
      <p class="mb-3 text-sm">{{ request.requester_name }} · {{ request.vehicle_model }} · {{ request.plate }}</p>
      <div v-for="p in PHOTOS" :key="p.key" class="mb-4">
        <b class="text-xs">{{ p.title }}</b>
        <div class="mt-1 grid grid-cols-2 gap-2">
          <figure v-for="(set, label) in { Retirada: request.photos_pickup, Devolução: request.photos_return }" :key="label">
            <figcaption class="mb-1 text-xs text-muted-foreground">{{ label }}</figcaption>
            <a
              v-if="src(set, p.key)"
              :href="src(set, p.key)!"
              target="_blank"
              rel="noopener noreferrer"
              class="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md bg-muted"
            >
              <img :src="src(set, p.key)!" :alt="`${p.title} — ${label}`" class="h-full w-full object-contain" />
            </a>
            <div v-else class="flex aspect-[4/3] items-center justify-center rounded-md bg-muted text-xs text-muted-foreground">Sem foto</div>
          </figure>
        </div>
      </div>
    </template>
  </Modal>
</template>
