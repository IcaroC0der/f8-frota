<script setup lang="ts">
import type { Component } from "vue";
import { computed } from "vue";
import { TrendingUp, TrendingDown, Minus } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{
    label: string;
    value: string | number;
    sub?: string;
    icon?: Component;
    /** Classes do quadrado do ícone (ex.: "bg-warning/10 text-warning"). */
    tone?: string;
    /** Variação % vs. período anterior. */
    trend?: number;
    trendLabel?: string;
    /** Borda esquerda amarela F8. */
    highlight?: boolean;
    /** Atraso da animação de entrada, em segundos. */
    delay?: number;
  }>(),
  { tone: "bg-muted text-foreground", delay: 0 },
);

const trendIcon = computed(() =>
  props.trend === undefined ? null : props.trend > 0 ? TrendingUp : props.trend < 0 ? TrendingDown : Minus,
);
const trendClass = computed(() =>
  props.trend === undefined
    ? ""
    : props.trend > 0
      ? "text-destructive bg-destructive/10"
      : props.trend < 0
        ? "text-success bg-success/10"
        : "text-muted-foreground bg-muted",
);
</script>

<template>
  <div
    class="a-in group rounded-xl border border-border bg-card p-4 shadow-sm transition-all duration-200 hover:shadow-card hover:border-border/80"
    :class="highlight && 'border-l-4 border-l-brand-500'"
    :style="{ animationDelay: `${delay}s` }"
  >
    <div class="mb-3 flex items-start justify-between">
      <div
        v-if="icon"
        class="flex h-9 w-9 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105"
        :class="tone"
      >
        <component :is="icon" class="h-4 w-4" />
      </div>
      <div
        v-if="trendIcon"
        class="flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold"
        :class="trendClass"
      >
        <component :is="trendIcon" class="h-3 w-3" />
        <span>{{ Math.abs(trend!) }}%</span>
      </div>
    </div>

    <p class="f8-stat-label leading-tight">{{ label }}</p>
    <p class="mt-1 text-2xl md:text-3xl font-extrabold leading-none tracking-tight text-foreground">{{ value }}</p>
    <p v-if="sub" class="mt-1.5 text-xs leading-tight text-muted-foreground">{{ sub }}</p>
    <p v-if="trendLabel" class="mt-1 text-[11px] italic leading-tight text-muted-foreground/70">
      {{ trendLabel }}
    </p>
  </div>
</template>
