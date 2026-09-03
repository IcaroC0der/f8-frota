<script setup lang="ts">
import type { Component } from "vue";

defineProps<{
  title: string;
  subtitle?: string;
  icon?: Component;
  /** Sobrescreve a caixa do ícone; padrão = marca F8 (amarelo/preto). */
  iconClass?: string;
}>();
</script>

<template>
  <div class="a-in mb-6 flex flex-wrap items-center justify-between gap-4">
    <div class="flex items-center gap-3.5">
      <div
        v-if="icon"
        class="flex h-11 w-11 items-center justify-center rounded-2xl font-extrabold shadow-sm shrink-0"
        :class="iconClass ?? 'bg-brand-500 text-ink'"
      >
        <component :is="icon" class="h-5 w-5" />
      </div>
      <div>
        <h1 class="text-2xl font-extrabold tracking-tight text-foreground">{{ title }}</h1>
        <p v-if="subtitle" class="mt-0.5 text-xs uppercase tracking-widest text-muted-foreground font-semibold">
          {{ subtitle }}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-2.5 ml-auto"><slot name="actions" /></div>
  </div>
</template>
