<script setup lang="ts">
import { motion } from 'motion-v'

const props = defineProps<{
  heading: string
  lead: string
  title: string
  body: string
  saveLabel: string
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [value: { title: string, body: string }]
}>()

const { t } = useI18n()
const titleId = useId()
const panel = ref<HTMLElement | null>(null)
const title = ref(props.title)
const body = ref(props.body)
const field = ref<HTMLInputElement | null>(null)

const ready = computed(() => title.value.trim().length > 0 && !props.busy)

function close() {
  if (props.busy) return
  emit('close')
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') close()
}

function submit() {
  if (!ready.value) return
  emit('save', { title: title.value.trim(), body: body.value.trim() })
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  panel.value?.focus()
  field.value?.focus()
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
      <motion.div class="w-full max-w-lg" :initial="{ y: 16, opacity: 0 }" :animate="{ y: 0, opacity: 1 }">
        <form
          ref="panel"
          tabindex="-1"
          class="rounded-3xl border border-line bg-surface p-6 shadow-lg outline-none"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          @submit.prevent="submit"
        >
          <h2 :id="titleId" class="font-display text-3xl font-semibold tracking-tight">
            {{ heading }}
          </h2>
          <p class="mt-2 text-sm text-muted">
            {{ lead }}
          </p>
          <div class="mt-5 space-y-3">
            <UiField :label="t('kanban.cardTitle')">
              <input
                ref="field"
                v-model="title"
                required
                maxlength="160"
                autocomplete="off"
                class="w-full rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted focus:border-contrast focus:ring-2 focus:ring-contrast"
              >
            </UiField>
            <UiField :label="t('kanban.cardBody')">
              <UiTextarea v-model="body" :rows="4" :placeholder="t('kanban.cardBodyPlaceholder')" />
            </UiField>
          </div>
          <div class="mt-5 flex flex-wrap justify-end gap-2">
            <UiButton variant="ghost" :disabled="busy" @click="close">
              {{ t('common.cancel') }}
            </UiButton>
            <UiButton type="submit" :disabled="!ready">
              {{ busy ? t('common.loading') : saveLabel }}
            </UiButton>
          </div>
        </form>
      </motion.div>
    </motion.div>
  </Teleport>
</template>
