<script setup lang="ts">
import { computed } from "vue";
import { cn } from "@/lib/utils";

const props = withDefaults(
  defineProps<{
    variant?: "default" | "outline" | "secondary" | "ghost" | "destructive" | "link";
    size?: "default" | "sm" | "lg" | "icon";
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    class?: string;
  }>(),
  { variant: "default", size: "default", type: "button", disabled: false },
);

// Padrão F-Way / Radarf8
const variants: Record<string, string> = {
  default: "bg-primary text-primary-foreground font-semibold hover:bg-primary/90 shadow-sm",
  destructive: "bg-destructive text-destructive-foreground font-semibold hover:bg-destructive/90 shadow-sm",
  outline: "border border-input bg-background hover:bg-muted hover:text-foreground text-foreground",
  secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
  ghost: "hover:bg-muted hover:text-foreground text-muted-foreground",
  link: "text-primary underline-offset-4 hover:underline",
};

const sizes: Record<string, string> = {
  default: "h-9 px-4 text-sm",
  sm: "h-8 px-3 text-xs rounded-md",
  lg: "h-10 px-6 text-sm rounded-md",
  icon: "h-9 w-9 p-0",
};

const classes = computed(() =>
  cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20",
    variants[props.variant],
    sizes[props.size],
    props.class,
  ),
);
</script>

<template>
  <button :type="type" :disabled="disabled" :class="classes">
    <slot />
  </button>
</template>
