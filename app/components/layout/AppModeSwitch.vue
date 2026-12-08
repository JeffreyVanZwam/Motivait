<script setup lang="ts">
const { t } = useI18n()
const { mode, setMode } = useTheme()
</script>

<template>
  <div class="inline-flex rounded-full bg-soft p-1" role="group" :aria-label="t('theme.mode')">
    <button
      type="button"
      class="rounded-full px-3 py-1.5 text-sm font-medium transition"
      :class="mode === 'light' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'"
      :aria-pressed="mode === 'light'"
      @click="setMode('light')"
    >
      {{ t('theme.light') }}
    </button>
    <button
      type="button"
      class="rounded-full px-3 py-1.5 text-sm font-medium transition"
      :class="mode === 'dark' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'"
      :aria-pressed="mode === 'dark'"
      @click="setMode('dark')"
    >
      {{ t('theme.dark') }}
    </button>
  </div>
</template>
