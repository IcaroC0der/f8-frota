<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { toast } from "vue-sonner";
import { CalendarClock, ClipboardCheck, ArrowLeftRight, QrCode } from "lucide-vue-next";
import { vehicleRequests, vehicles, type Vehicle, type VehicleRequest } from "@/services/api";
import { apiErrorMessage } from "@/composables/useResource";
import { useAuthStore } from "@/stores/auth";
import PageHeader from "@/components/ui/PageHeader.vue";
import TabNav from "@/components/ui/TabNav.vue";
import Spinner from "@/components/ui/Spinner.vue";
import MinhaAgenda from "@/components/reservas/MinhaAgenda.vue";
import DefinirVeiculo from "@/components/reservas/DefinirVeiculo.vue";
import RetiradaDevolucao from "@/components/reservas/RetiradaDevolucao.vue";
import QrCodes from "@/components/reservas/QrCodes.vue";

const auth = useAuthStore();
const route = useRoute();
const isAdmin = computed(() => auth.user?.role === "admin");

const requests = ref<VehicleRequest[]>([]);
const fleet = ref<Vehicle[]>([]);
const loading = ref(true);

const tabs = computed(() => {
  const waiting = requests.value.filter((r) => r.status === "aguardando").length;
  return [
    { id: "agenda", label: "Minha agenda", icon: CalendarClock },
    ...(isAdmin.value
      ? [{ id: "definir", label: waiting ? `Definir veículo (${waiting})` : "Definir veículo", icon: ClipboardCheck }]
      : []),
    { id: "retirada", label: "Retirada e devolução", icon: ArrowLeftRight },
    ...(isAdmin.value ? [{ id: "qr", label: "QR Codes", icon: QrCode }] : []),
  ];
});
const tab = ref(typeof route.query.tab === "string" ? route.query.tab : "agenda");

// Só carros leves e ativos podem ser reservados (a API aplica a mesma regra).
const reservable = computed(() => fleet.value.filter((v) => v.is_active && v.weight_class === "leve"));
// A API devolve só as solicitações do próprio usuário (todas, para admin).
const mine = computed(() => requests.value.filter((r) => r.requester_id === auth.user?.id));

async function load() {
  try {
    requests.value = await vehicleRequests.list({ limit: 2000 });
  } catch (e) {
    toast.error(apiErrorMessage(e, "Erro ao carregar as reservas"));
  }
}

onMounted(async () => {
  await Promise.all([load(), auth.user ? Promise.resolve() : auth.loadMe()]);
  if (isAdmin.value) fleet.value = await vehicles.list({ limit: 1000 }).catch(() => []);
  if (!tabs.value.some((t) => t.id === tab.value)) tab.value = "agenda";
  loading.value = false;
});
</script>

<template>
  <div class="w-full p-6 md:p-10">
    <PageHeader title="Reserva de Veículos" subtitle="Solicite um carro, acompanhe a definição e registre retirada e devolução" :icon="CalendarClock" />
    <TabNav v-model="tab" :tabs="tabs" class="mb-6" />

    <div v-if="loading" class="flex justify-center py-20"><Spinner /></div>
    <template v-else>
      <MinhaAgenda v-if="tab === 'agenda'" :mine="mine" @changed="load" />
      <DefinirVeiculo v-else-if="tab === 'definir' && isAdmin" :requests="requests" :vehicles="reservable" @changed="load" />
      <RetiradaDevolucao v-else-if="tab === 'retirada'" :requests="requests" @changed="load" />
      <QrCodes v-else-if="tab === 'qr' && isAdmin" :vehicles="reservable" />
    </template>
  </div>
</template>
