<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import {
  Home, Truck, Fuel, Wrench, DollarSign, BarChart2, FileText, Settings,
  Users, UserCircle, LogOut, Sun, Moon, SlidersHorizontal, X, ChevronRight,
  FileCheck2, Receipt, Layers, UserRound, Gavel, CircleDot, CalendarClock
} from "lucide-vue-next";
import { useAuthStore } from "@/stores/auth";
import { useTheme } from "@/composables/useTheme";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const { isDark, toggle } = useTheme();

const navSections = [
  {
    label: "Operações",
    items: [
      { label: "Início", icon: Home, to: "/" },
      { label: "Veículos", icon: Truck, to: "/veiculos" },
      { label: "Documentos", icon: FileCheck2, to: "/documentos" },
      { label: "Faturamento", icon: Receipt, to: "/faturamento" },
      { label: "Reservas", icon: CalendarClock, to: "/reservas" },
      { label: "Motoristas", icon: UserRound, to: "/motoristas" },
      { label: "Multas", icon: Gavel, to: "/multas" },
      { label: "Pneus", icon: CircleDot, to: "/pneus" },
      { label: "Abastecimentos", icon: Fuel, to: "/abastecimentos" },
      { label: "Manutenção", icon: Wrench, to: "/manutencao" },
      { label: "Custos Operacionais", icon: DollarSign, to: "/custos-operacionais" },
    ],
  },
  {
    label: "Inteligência",
    items: [
      { label: "Análises", icon: BarChart2, to: "/analises" },
      { label: "Relatórios Gerais", icon: FileText, to: "/relatorio" },
      { label: "Relatório por Veículo", icon: Layers, to: "/relatorio/veiculos" },
    ],
  },
];

const settingsItems = computed(() => {
  const items = [
    { label: "Parametrizações", icon: Settings, to: "/parametrizacoes", desc: "Categorias e tabelas de apoio" },
    { label: "Meu Perfil", icon: UserCircle, to: "/perfil", desc: "Dados da conta e senha" },
  ];
  if (auth.user?.role === "admin") {
    items.push({ label: "Usuários", icon: Users, to: "/usuarios", desc: "Gestão de acessos e permissões" });
  }
  return items;
});

const menuOpen = ref(false);

function isActive(to: string) {
  return to === "/" ? route.path === "/" : route.path.startsWith(to);
}
function goTo(to: string) {
  menuOpen.value = false;
  router.push(to);
}
function logout() {
  auth.logout();
  router.push({ name: "login" });
}
</script>

<template>
  <!-- Sidebar é SEMPRE escura (#0A0A0A) com texto claro e ativo em amarelo F8 (#FFD500), idêntica em modo claro e escuro -->
  <aside
    class="sticky top-0 flex h-screen w-64 flex-col border-r border-[#1F1F1F] bg-[#0A0A0A] text-zinc-100 select-none shrink-0"
  >
    <!-- Logo F8 (F-Way Brand) -->
    <div class="flex items-center gap-3 border-b border-[#1F1F1F] px-5 py-4">
      <div class="f8-logo h-10 w-10 rounded-2xl shadow-glow text-lg shrink-0">
        F8
      </div>
      <div class="min-w-0">
        <h2 class="text-sm font-extrabold text-white leading-tight tracking-tight">F-Way</h2>
        <p class="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">Gestão de Frota</p>
      </div>
    </div>

    <!-- Navegação Agrupada -->
    <nav class="scrollbar-brand flex-1 space-y-5 overflow-y-auto px-3 py-4">
      <div v-for="section in navSections" :key="section.label" class="space-y-1">
        <p class="px-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
          {{ section.label }}
        </p>
        <div class="space-y-0.5">
          <RouterLink
            v-for="item in section.items"
            :key="item.to"
            :to="item.to"
            class="group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150"
            :class="
              isActive(item.to)
                ? 'bg-brand-500 text-ink font-semibold shadow-sm'
                : 'text-zinc-300 hover:bg-zinc-900 hover:text-brand-500'
            "
          >
            <component :is="item.icon" class="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105" />
            <span class="truncate">{{ item.label }}</span>
          </RouterLink>
        </div>
      </div>
    </nav>

    <!-- Rodapé da Sidebar -->
    <div class="border-t border-[#1F1F1F] p-3 space-y-1 bg-[#0A0A0A]">
      <button
        class="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-zinc-400 transition-colors duration-150 hover:bg-zinc-900 hover:text-white"
        @click="toggle"
      >
        <span class="flex items-center gap-2">
          <Sun v-if="isDark" class="h-3.5 w-3.5 text-brand-500" />
          <Moon v-else class="h-3.5 w-3.5" />
          {{ isDark ? "Modo Claro" : "Modo Escuro" }}
        </span>
      </button>

      <!-- Botão Configurações -->
      <button
        class="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors duration-150"
        :class="
          settingsItems.some((i) => isActive(i.to))
            ? 'bg-brand-500 text-ink font-semibold'
            : 'text-zinc-400 hover:bg-zinc-900 hover:text-brand-500'
        "
        @click="menuOpen = true"
      >
        <span class="flex items-center gap-2">
          <SlidersHorizontal class="h-3.5 w-3.5" />
          Configurações
        </span>
        <ChevronRight class="h-3 w-3 opacity-50" />
      </button>

      <!-- Usuário Logado -->
      <div class="flex items-center justify-between border-t border-[#1F1F1F] px-3 pt-2.5 pb-1">
        <div class="min-w-0 pr-2">
          <p class="truncate text-xs font-bold text-zinc-200 leading-tight">
            {{ auth.user?.full_name || auth.user?.email || 'Usuário' }}
          </p>
          <p class="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
            {{ auth.user?.role || 'operador' }}
          </p>
        </div>
        <button
          title="Encerrar sessão"
          class="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-rose-500/20 hover:text-rose-400 shrink-0"
          @click="logout"
        >
          <LogOut class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  </aside>

  <!-- Modal de Configurações -->
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="menuOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
        @click.self="menuOpen = false"
      >
        <div class="modal-panel w-full max-w-sm rounded-xl border border-border bg-card text-card-foreground shadow-card-md">
          <div class="flex items-center justify-between border-b border-border p-4">
            <div class="flex items-center gap-2">
              <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-ink font-bold">
                <SlidersHorizontal class="h-4 w-4" />
              </div>
              <div>
                <h2 class="text-sm font-bold text-foreground">Configurações</h2>
                <p class="text-[11px] text-muted-foreground">Governança e tabelas do sistema</p>
              </div>
            </div>
            <button class="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" @click="menuOpen = false">
              <X class="h-4 w-4" />
            </button>
          </div>
          <div class="space-y-1.5 p-3">
            <button
              v-for="item in settingsItems"
              :key="item.to"
              class="group flex w-full items-center gap-3 rounded-lg border border-border p-3 text-left transition-all duration-150 hover:border-brand-500/50 hover:bg-muted/50"
              :class="isActive(item.to) && 'border-brand-500 bg-brand-500/5'"
              @click="goTo(item.to)"
            >
              <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground transition-colors group-hover:bg-brand-500 group-hover:text-ink">
                <component :is="item.icon" class="h-4 w-4" />
              </div>
              <div class="flex-1">
                <p class="text-xs font-semibold text-foreground">{{ item.label }}</p>
                <p class="text-[10px] text-muted-foreground">{{ item.desc }}</p>
              </div>
              <ChevronRight class="h-4 w-4 text-muted-foreground opacity-40 group-hover:opacity-100" />
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
