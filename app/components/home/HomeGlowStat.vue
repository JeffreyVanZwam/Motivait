<script setup lang="ts">
const props = withDefaults(defineProps<{
  value: number | string
  label: string
  hint: string
  tone?: 'a' | 'b'
}>(), {
  tone: 'a',
})

const bars = computed(() => props.tone === 'b'
  ? ['35%', '62%', '48%', '88%', '40%', '70%', '54%', '92%', '44%', '76%', '58%', '84%']
  : ['28%', '50%', '78%', '42%', '66%', '90%', '36%', '58%', '82%', '46%', '72%', '96%'])
</script>

<template>
  <div class="flex min-h-40 flex-col justify-between overflow-hidden rounded-[1.6rem] p-5" :class="tone === 'b' ? 'glow-b' : 'glow-a'">
    <p class="text-sm font-medium">
      {{ label }}
    </p>
    <p class="mt-2 font-display text-6xl font-semibold leading-none tracking-tight tabular-nums">
      {{ value }}
    </p>
    <p class="mt-2 text-sm">
      {{ hint }}
    </p>
    <div class="mt-4 flex h-8 items-end gap-1" aria-hidden="true">
      <span
        v-for="(height, index) in bars"
        :key="index"
        class="w-1.5 rounded-full bg-current opacity-70"
        :style="{ height }"
      />
    </div>
  </div>
</template>
