<script setup lang="ts">
import { themeIds, themes } from '~~/shared/themes'

const { t } = useI18n()
const { id, set } = useTheme()

function swatch(item: (typeof themeIds)[number]) {
  const theme = themes[item]
  return `radial-gradient(120% 140% at 0% 0%, ${theme.glowFrom}, transparent 58%), linear-gradient(155deg, ${theme.glowTo}, ${theme.glow2To})`
}
</script>

<template>
  <div>
    <AppModeSwitch />
    <p class="mt-3 max-w-xl text-sm text-muted">
      {{ t('theme.modeLead') }}
    </p>
    <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" role="listbox" :aria-label="t('theme.label')">
      <button
        v-for="item in themeIds"
        :key="item"
        type="button"
        role="option"
        class="rounded-[1.25rem] border border-line bg-surface p-2.5 text-left transition duration-200 active:scale-[0.98]"
        :class="id === item ? 'ring-2 ring-ink ring-offset-2 ring-offset-paper' : 'hover:-translate-y-0.5'"
        :aria-label="t(`theme.${item}`)"
        :aria-selected="id === item"
        @click="set(item)"
      >
        <span class="block h-16 rounded-xl" :style="{ background: swatch(item) }" aria-hidden="true" />
        <span class="mt-2 block text-xs font-medium text-ink">
          {{ t(`theme.${item}`) }}
        </span>
      </button>
    </div>
  </div>
</template>
