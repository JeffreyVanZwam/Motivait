<script lang="ts">
const openingTalks = new Map<string, Promise<{ id: string, module: string }>>()
</script>

<script setup lang="ts">
import { conversationPath } from '~~/shared/platforms'

const route = useRoute()
const localePath = useLocalePath()
const { t, locale } = useI18n()
const { promote, touch } = useChatHistory()
const error = ref('')
const slug = computed(() => String(route.params.slug || ''))
let ticket = 0

async function open(value: string) {
  const mine = ++ticket
  error.value = ''
  const key = `${locale.value}:${value}`
  let job = openingTalks.get(key)
  if (!job) {
    job = $fetch<{ id: string, module: string }>('/api/agents/talk', {
      method: 'POST',
      body: { slug: value, locale: locale.value === 'en' ? 'en' : 'nl' },
    })
    openingTalks.set(key, job)
    job.finally(() => {
      if (openingTalks.get(key) === job) openingTalks.delete(key)
    })
  }
  try {
    const result = await job
    if (mine !== ticket) return
    promote(result.id)
    touch()
    await navigateTo(localePath(conversationPath(result.module, result.id)), { replace: true })
  }
  catch (cause) {
    if (mine !== ticket) return
    error.value = errorText(cause) || t('common.error')
  }
}

onMounted(() => open(slug.value))
watch(slug, (value, previous) => {
  if (previous === undefined) return
  open(value)
})
</script>

<template>
  <p v-if="error" class="text-sm text-muted">{{ error }}</p>
  <p v-else class="text-sm text-muted">{{ t('common.loading') }}</p>
</template>
