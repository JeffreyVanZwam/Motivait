<script setup lang="ts">
import { motion } from 'motion-v'

const props = defineProps<{
  presets: Array<{ id: string, url: string }>
  busy?: boolean
}>()

const emit = defineEmits<{
  close: []
  choose: [id: string]
  upload: [file: File]
}>()

const { t } = useI18n()
const titleId = useId()
const panel = ref<HTMLElement | null>(null)

function label(id: string) {
  return id.replace(/[-_]+/g, ' ')
}

function close() {
  if (props.busy) return
  emit('close')
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') close()
}

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) emit('upload', file)
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  panel.value?.focus()
})
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <motion.div
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
      role="presentation"
      :initial="{ opacity: 0 }"
      :animate="{ opacity: 1 }"
      @click.self="close"
    >
      <motion.div class="w-full max-w-3xl" :initial="{ y: 16, opacity: 0 }" :animate="{ y: 0, opacity: 1 }">
        <div
          ref="panel"
          tabindex="-1"
          class="max-h-[85dvh] overflow-y-auto rounded-3xl border border-line bg-surface p-5 shadow-lg outline-none"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
        >
          <div class="flex items-start justify-between gap-3">
            <h2 :id="titleId" class="font-display text-3xl font-semibold tracking-tight">
              {{ t('workspace.avatarChoose') }}
            </h2>
            <button type="button" class="flex size-11 items-center justify-center rounded-full bg-soft" :aria-label="t('common.cancel')" @click="close">
              <Icon name="solar:close-circle-bold" class="size-5" />
            </button>
          </div>
          <label class="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-full bg-cta px-4 text-sm font-medium text-cta-ink">
            {{ busy ? t('common.loading') : t('workspace.avatarUpload') }}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="sr-only" :disabled="busy" @change="onFile">
          </label>
          <div class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <button
              v-for="preset in presets"
              :key="preset.id"
              type="button"
              class="overflow-hidden rounded-2xl ring-2 ring-transparent transition hover:ring-ink focus-visible:ring-ink disabled:opacity-50"
              :aria-label="label(preset.id)"
              :disabled="busy"
              @click="emit('choose', preset.id)"
            >
              <img :src="preset.url" alt="" class="aspect-[3/4] w-full object-cover object-top">
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  </Teleport>
</template>
