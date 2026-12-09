<script setup lang="ts">
import { chatSearchWords, conversationPath } from '~~/shared/platforms'

type Hit = {
  id: string
  title: string
  module: string
  updatedAt: string
  snippet?: string
}

const { t, locale } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const api = useRequestFetch()
const { version } = useChatHistory()

const q = computed(() => typeof route.query.q === 'string' ? route.query.q : '')
const draft = ref(q.value)
let timer: ReturnType<typeof setTimeout> | undefined

watch(draft, (value) => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    const next = value.trim()
    if (next === q.value.trim()) return
    navigateTo(localePath({ path: '/chats', query: next ? { q: next } : {} }), { replace: true })
  }, 280)
})

watch(q, (value) => {
  if (value !== draft.value) draft.value = value
})

onBeforeUnmount(() => clearTimeout(timer))

const { data, status, error, refresh } = await useAsyncData(
  'chat-archive',
  () => {
    const term = q.value.trim()
    return api<Hit[]>(term ? `/api/conversations?q=${encodeURIComponent(term)}` : '/api/conversations')
  },
  { watch: [q] },
)

watch(version, () => refresh())

const words = computed(() => chatSearchWords(q.value))
const tooShort = computed(() => q.value.trim().length > 0 && !words.value.length)
const chats = computed(() => tooShort.value ? [] : (data.value || []))
const searching = computed(() => q.value.trim().length > 0)
const loadError = computed(() => error.value ? (errorText(error.value) || t('common.error')) : '')

function when(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function moduleLabel(module: string) {
  const key = `nav.${module}`
  const label = t(key)
  return label === key ? module : label
}

function escapeReg(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parts(text: string) {
  if (!words.value.length) return [{ text, hit: false }]
  const pattern = new RegExp(`(${words.value.map(escapeReg).join('|')})`, 'ig')
  return text.split(pattern).filter(Boolean).map(piece => ({
    text: piece,
    hit: words.value.some(word => piece.toLowerCase() === word),
  }))
}
</script>

<template>
  <div class="space-y-5">
    <AppPageHead :title="t('nav.history')" :lead="t('chat.historyLead')" />
    <form @submit.prevent>
      <label class="flex min-h-12 items-center gap-2 rounded-full border border-line bg-surface px-4 shadow-[0_10px_30px_-24px_rgba(0,0,0,0.45)]">
        <Icon name="solar:magnifer-linear" class="size-4 shrink-0 text-muted" />
        <input
          v-model="draft"
          type="search"
          class="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
          :placeholder="t('chat.search')"
          :aria-label="t('chat.search')"
        >
      </label>
    </form>
    <UiAlert :message="loadError" />
    <p v-if="tooShort" class="text-sm text-muted">
      {{ t('chat.searchShort') }}
    </p>
    <p v-else-if="status === 'pending' && !chats.length" class="text-sm text-muted">
      {{ t('common.loading') }}
    </p>
    <p v-else-if="!chats.length" class="text-sm text-muted">
      {{ searching ? t('chat.searchEmpty') : t('chat.empty') }}
    </p>
    <div v-else class="overflow-hidden rounded-[1.6rem] border border-line bg-surface">
      <NuxtLink
        v-for="chat in chats"
        :key="chat.id"
        :to="localePath(conversationPath(chat.module, chat.id))"
        class="block border-b border-line px-5 py-4 transition last:border-b-0 hover:bg-soft"
      >
        <span class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span class="font-medium">{{ chat.title }}</span>
          <span class="text-xs text-muted">{{ when(chat.updatedAt) }}</span>
        </span>
        <span class="mt-1 block text-xs text-muted">{{ moduleLabel(chat.module) }}</span>
        <span v-if="chat.snippet" class="mt-2 block text-sm leading-6 text-muted">
          <template v-for="(part, index) in parts(chat.snippet)" :key="`${chat.id}-${index}`">
            <mark v-if="part.hit" class="rounded bg-soft px-0.5 font-medium text-ink">{{ part.text }}</mark>
            <template v-else>{{ part.text }}</template>
          </template>
        </span>
      </NuxtLink>
    </div>
  </div>
</template>
