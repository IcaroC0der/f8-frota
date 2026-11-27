<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterView, useRoute, useRouter } from "vue-router";
import Sidebar from "./Sidebar.vue";
import { useAuthStore } from "@/stores/auth";
import { User, LogOut, Sun, Moon } from "lucide-vue-next";
import { useTheme } from "@/composables/useTheme";

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const { isDark, toggle } = useTheme();

onMounted(() => auth.loadMe());

const routeNameMap: Record<string, string> = {
  "/": "Dashboard Geral",
  "/veiculos": "Gestão de Veículos",
  "/documentos": "Documentos e Obrigações",
  "/faturamento": "Faturamento e Rentabilidade",
  "/reservas": "Reserva de Veículos",
  "/motoristas": "Motoristas",
  "/multas": "Multas",
  "/pneus": "Pneus",
  "/abastecimentos": "Controle de Abastecimento",
  "/manutencao": "Gestão de Manutenções",
  "/custos-operacionais": "Despesas Operacionais",
  "/analises": "Inteligência e Análises",
  "/relatorio": "Relatórios Gerais",
  "/relatorio/veiculos": "Relatório por Veículo",
  "/parametrizacoes": "Configurações e Tabelas",
  "/usuarios": "Gestão de Usuários",
  "/perfil": "Meu Perfil",
};

const currentSection = computed(() => {
  return routeNameMap[route.path] || "F-Way Frota";
});

function logout() {
  auth.logout();
  router.push({ name: "login" });
}
</script>

<template>
  <div class="flex h-screen w-full overflow-hidden bg-background">
    <Sidebar />
    <div class="flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden">
      <!-- Top Header Bar no padrão F-Way / Radarf8 -->
      <header class="h-14 flex items-center justify-between border-b border-border bg-card px-6 shrink-0 select-none">
        <div class="flex items-center gap-3">
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">F-Way</span>
            <span class="text-xs text-muted-foreground/40">/</span>
            <span class="text-xs font-semibold text-foreground">{{ currentSection }}</span>
          </div>
        </div>

        <div class="flex items-center gap-3">
          <!-- Modo Escuro / Claro rápido -->
          <button
            @click="toggle"
            class="flex h-8 w-8 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Alternar tema"
          >
            <Sun v-if="isDark" class="h-4 w-4 text-primary" />
            <Moon v-else class="h-4 w-4" />
          </button>

          <!-- Perfil do Usuário -->
          <RouterLink
            to="/perfil"
            class="flex items-center gap-2 rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
          >
            <User class="h-3.5 w-3.5 text-muted-foreground" />
            <span class="hidden sm:inline truncate max-w-[140px]">{{ auth.user?.full_name || auth.user?.email || 'Usuário' }}</span>
          </RouterLink>

          <!-- Sair -->
          <button
            @click="logout"
            title="Sair do sistema"
            class="flex h-8 w-8 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30"
          >
            <LogOut class="h-4 w-4" />
          </button>
        </div>
      </header>

      <!-- Área de Conteúdo Principal -->
      <main class="flex-1 min-h-0 overflow-y-auto bg-background">
        <RouterView />
      </main>
    </div>
  </div>
</template>
