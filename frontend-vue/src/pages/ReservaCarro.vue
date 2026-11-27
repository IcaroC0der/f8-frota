<script setup lang="ts">
/** Destino do QR Code do carro: abre direto a retirada ou devolução pendente do usuário. */
import { onMounted, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { QrCode } from "lucide-vue-next";
import { vehicleRequests, type VehicleRequest } from "@/services/api";
import { apiErrorMessage } from "@/composables/useResource";
import PageHeader from "@/components/ui/PageHeader.vue";
import Spinner from "@/components/ui/Spinner.vue";
import EtapaModal from "@/components/reservas/EtapaModal.vue";

const route = useRoute();
const router = useRouter();
const plate = String(route.params.plate ?? "");
const request = ref<VehicleRequest | null>(null);
const loading = ref(true);
const error = ref("");

onMounted(async () => {
  try {
    request.value = await vehicleRequests.pendingByVehicle(plate);
  } catch (e) {
    error.value = apiErrorMessage(e, "Não foi possível abrir este veículo.");
  } finally {
    loading.value = false;
  }
});

const goBack = () => router.push({ path: "/reservas", query: { tab: "retirada" } });
</script>

<template>
  <div class="w-full p-6 md:p-10">
    <PageHeader :title="`Veículo ${plate}`" subtitle="Retirada e devolução pelo QR Code" :icon="QrCode" />
    <div v-if="loading" class="flex justify-center py-20"><Spinner /></div>
    <div v-else-if="error" class="mx-auto max-w-md rounded-xl border bg-card p-6 text-center shadow-card">
      <p class="mb-4 text-sm">{{ error }}</p>
      <RouterLink to="/reservas" class="text-sm font-semibold text-primary underline">Ir para Reservas</RouterLink>
    </div>
    <EtapaModal :request="request" @close="goBack" @done="goBack" />
  </div>
</template>
