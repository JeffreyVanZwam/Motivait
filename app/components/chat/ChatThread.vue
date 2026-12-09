<script setup lang="ts">
import { conversationPath, moduleHome, type ChatModule } from '~~/shared/platforms'

const props = defineProps<{
  module: ChatModule
  conversationId?: string
  agentSlug?: string
}>()

const { t, locale } = useI18n()
const localePath = useLocalePath()
const route = useRoute()

type ChatMessage = { id: string, role: string, content: string, speaker?: string | null, agentId?: string | null }
type FlowCard = { id: string, name: string, status: string, spec: { emails: Array<{ key: string, subject: string }> } }
const history = ref<ChatMessage[]>([])
const asked = route.query.q
const draft = ref(typeof asked === 'string' && (!props.conversationId || props.conversationId === 'new') ? asked.trim().slice(0, 4000) : '')
const pending = ref('')
const activity = ref('')
const busy = ref(false)
const error = ref('')

const file = ref<File | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const skillDraft = ref<{ similarName: string } | null>(null)
const flows = ref<FlowCard[]>([])
const pendingBrain = ref<{ question?: string, value?: string } | null>(null)
const repoOpen = ref(false)
const { status: github, refresh: refreshGithub } = useGithub()

const api = useRequestFetch()
const agents = ref<Array<{ id: string, avatarId: string | null }>>([])
try {
  agents.value = await api<Array<{ id: string, avatarId: string | null }>>('/api/agents')
}
catch {
  agents.value = []
}
function avatarOf(agentId?: string | null) {
  if (!agentId) return ''
  return agents.value.find(agent => agent.id === agentId)?.avatarId || ''
}
const { promote, clearPromotion, touch } = useChatHistory()
const { deleteChat } = useDeleteChat()
const removing = ref(false)
const confirmOpen = ref(false)
const canDelete = computed(() => Boolean(props.conversationId && props.conversationId !== 'new'))

const listPath = computed(() => moduleHome(props.module))

async function load() {
  if (props.module === 'code') await refreshGithub().catch(() => null)
  if (!props.conversationId || props.conversationId === 'new') {
    history.value = []
    skillDraft.value = null
    return
  }
  const data = await api<{ messages: ChatMessage[], skillDraft: { similarName: string } | null }>(`/api/conversations/${props.conversationId}`)
  history.value = data.messages
  skillDraft.value = data.skillDraft
  flows.value = await api<FlowCard[]>(`/api/mautic/flows?conversation=${props.conversationId}`).catch(() => [])
  if (props.module === 'team') {
    const brain = await api<{ pending: { question?: string, value?: string } | null }>('/api/brain/pending').catch(() => ({ pending: null }))
    pendingBrain.value = brain.pending
  }
}

const clientStop = new AbortController()
let liveTask: Promise<void> | null = null
onScopeDispose(() => clientStop.abort())

await load()
watch(() => props.conversationId, () => {
  void openConversation()
})
onMounted(() => {
  void attachIfRunning()
})

async function openConversation() {
  await load()
  void attachIfRunning()
}

function removeConversation() {
  if (!canDelete.value || !props.conversationId || removing.value || busy.value) return
  confirmOpen.value = true
}

async function confirmRemove() {
  if (!canDelete.value || !props.conversationId || removing.value) return
  removing.value = true
  error.value = ''
  try {
    await deleteChat(props.conversationId)
    await navigateTo(localePath(listPath.value))
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
    removing.value = false
    confirmOpen.value = false
  }
}

async function send() {
  const content = draft.value.trim()
  if ((!content && !file.value) || busy.value || removing.value) return
  if (file.value && props.module === 'team') {
    busy.value = true
    error.value = ''
    try {
      await uploadSkill()
      draft.value = ''
      if (props.conversationId && props.conversationId !== 'new') await load()
    }
    catch (cause) {
      error.value = cause instanceof Error ? cause.message : t('common.error')
    }
    busy.value = false
    return
  }
  if (!content) return
  error.value = ''
  busy.value = true
  pending.value = ''
  activity.value = t('chat.preparing')
  history.value.push({ id: `local-${Date.now()}`, role: 'user', content })
  draft.value = ''
  const activeId = props.conversationId && props.conversationId !== 'new' ? props.conversationId : ''
  if (activeId) promote(activeId)
  let createdId = ''
  let accepted = false
  let handoff = false
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        module: props.module,
        conversationId: props.conversationId === 'new' ? undefined : props.conversationId,
        agentSlug: props.conversationId === 'new' ? props.agentSlug : undefined,
        content,
        locale: locale.value,
      }),
    })
    createdId = response.headers.get('x-conversation-id') || ''
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      throw new Error(data.statusMessage || t('common.error'))
    }
    accepted = true
    if (activeId) touch()
    if (createdId && (!props.conversationId || props.conversationId === 'new')) {
      await response.body?.cancel().catch(() => undefined)
      promote(createdId)
      touch()
      await navigateTo(localePath(conversationPath(props.module, createdId)))
      handoff = true
    }
    else {
    let sawDone = await readEvents(response)
    if (!sawDone) sawDone = await follow(createdId || activeId)
    if (!sawDone && !error.value) error.value = t('common.error')
    }
  }
  catch (cause) {
    if (stopped(cause)) return
    if (activeId && !accepted) clearPromotion(activeId)
    const id = createdId || activeId
    const recovered = id ? await follow(id).catch(() => false) : false
    if (!recovered) error.value = cause instanceof Error ? cause.message : t('common.error')
  }
  finally {
    if (!clientStop.signal.aborted) {
      busy.value = false
      activity.value = ''
    }
  }
  if (clientStop.signal.aborted) return
  if (handoff) {
    await attachIfRunning()
    return
  }
  if (props.conversationId && props.conversationId !== 'new') {
    await load()
    pending.value = ''
    if (error.value && history.value.some(message => message.role !== 'user' && message.content === error.value)) error.value = ''
  }
}

function attachIfRunning() {
  if (clientStop.signal.aborted) return Promise.resolve()
  if (!liveTask) {
    liveTask = followLive().finally(() => {
      liveTask = null
    })
  }
  return liveTask
}

async function followLive() {
  const id = props.conversationId
  if (!id || id === 'new' || busy.value || clientStop.signal.aborted) return
  const response = await fetch(liveUrl(id), { signal: clientStop.signal }).catch(() => null)
  if (!response || response.status === 204 || !response.ok || props.conversationId !== id || busy.value) {
    await response?.body?.cancel()
    return
  }
  busy.value = true
  activity.value = t('chat.preparing')
  pending.value = ''
  try {
    await readEvents(response)
  }
  catch (cause) {
    if (!stopped(cause)) error.value = cause instanceof Error ? cause.message : t('common.error')
  }
  finally {
    if (!clientStop.signal.aborted) {
      busy.value = false
      activity.value = ''
    }
  }
  if (props.conversationId === id && !clientStop.signal.aborted) {
    await load()
    pending.value = ''
    if (error.value && history.value.some(message => message.role !== 'user' && message.content === error.value)) error.value = ''
  }
}

function liveUrl(id: string) {
  return `/api/chat/live?conversation=${encodeURIComponent(id)}`
}

async function follow(id: string) {
  if (!id || clientStop.signal.aborted) return false
  const response = await fetch(liveUrl(id), { signal: clientStop.signal })
  if (response.status === 204) return true
  if (!response.ok) return false
  pending.value = ''
  busy.value = true
  activity.value = t('chat.preparing')
  return readEvents(response)
}

async function readEvents(response: Response) {
  const reader = response.body?.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let sawDone = false
  const events = (response.headers.get('content-type') || '').includes('ndjson')
  while (reader) {
    const chunk = await reader.read()
    buffer += decoder.decode(chunk.value, { stream: !chunk.done })
    if (!events) {
      if (chunk.done) pending.value += buffer
    }
    else {
      if (chunk.done && buffer.trim()) buffer += '\n'
      const parsed = takeEvents(buffer)
      buffer = parsed.rest
      if (parsed.done) sawDone = true
    }
    if (chunk.done) break
  }
  return sawDone || !events
}

function stopped(cause: unknown) {
  return clientStop.signal.aborted || (cause instanceof DOMException && cause.name === 'AbortError')
}

function takeEvents(buffer: string) {
  const lines = buffer.split('\n')
  const rest = lines.pop() ?? ''
  let done = false
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      const event = JSON.parse(trimmed) as { type?: string, text?: string }
      if (event.type === 'status' && event.text) activity.value = event.text
      else if (event.type === 'text' && event.text) pending.value += event.text
      else if (event.type === 'error' && event.text) error.value = event.text
      else if (event.type === 'done') done = true
    }
    catch {
      pending.value += line
    }
  }
  return { rest, done }
}

const suggestions = computed(() => {
  if (props.module === 'strategy') return locale.value === 'en'
    ? ['Where should we focus this quarter?', 'Who is the real buyer?']
    : ['Waar moeten we dit kwartaal op focussen?', 'Wie is de echte koper?']
  if (props.module === 'social') return locale.value === 'en'
    ? ['Draft a LinkedIn post about what we do.', 'Propose one post for every connected channel.']
    : ['Schrijf een LinkedIn-post over wat we doen.', 'Stel één post voor per gekoppeld kanaal.']
  if (props.module === 'seo') return locale.value === 'en'
    ? ['Write a follow-up to an existing article.', 'Propose a new theme we do not cover yet.']
    : ['Schrijf een vervolg op een bestaand artikel.', 'Stel een nieuw thema voor dat we nog niet hebben.']
  if (props.module === 'team') return locale.value === 'en'
    ? ['Which agent should handle this?', 'Interview me for the Brain.', 'Design a welcome flow.']
    : ['Welke agent moet dit oppakken?', 'Stel me vragen voor het Brain.', 'Ontwerp een welkomstflow.']
  if (props.module === 'code') return locale.value === 'en'
    ? ['Read the project and explain how a page is built.', 'Add a new page for this idea.']
    : ['Lees het project en leg uit hoe een pagina is opgebouwd.', 'Maak een nieuwe pagina voor dit idee.']
  return locale.value === 'en'
    ? ['Build a three-step cold email sequence.', 'Write a short acquisition mail for our offer.']
    : ['Zet een reeks van drie acquisitiemails op.', 'Schrijf een korte acquisitiemail over ons aanbod.']
})

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  file.value = input.files?.[0] || null
}

function clearFile() {
  file.value = null
  if (fileInput.value) fileInput.value.value = ''
}

async function chooseSkill(choice: 'merge' | 'separate' | 'stop') {
  if (!props.conversationId || props.conversationId === 'new' || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await api('/api/skills/draft', {
      method: 'POST',
      body: { conversationId: props.conversationId, choice, locale: locale.value === 'en' ? 'en' : 'nl' },
    })
    await load()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}

async function uploadSkill() {
  if (!file.value) return
  const body = new FormData()
  body.set('file', file.value)
  body.set('note', draft.value)
  body.set('locale', locale.value === 'en' ? 'en' : 'nl')
  if (props.conversationId && props.conversationId !== 'new') body.set('conversationId', props.conversationId)
  const response = await fetch('/api/skills/from-file', { method: 'POST', body })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.statusMessage || t('common.error'))
  clearFile()
  if (data.conversationId && (!props.conversationId || props.conversationId === 'new')) {
    await navigateTo(localePath(conversationPath('team', data.conversationId)))
  }
}

async function confirmBrain() {
  await api('/api/brain/pending', { method: 'POST' })
  pendingBrain.value = null
}

async function createFlow(id: string) {
  await api(`/api/mautic/flows/${id}/create`, { method: 'POST' })
  await load()
}
</script>

<template>
  <div class="space-y-4">
    <AppBack :to="listPath" />
    <UiCard class="flex min-h-[32rem] flex-col">
      <div v-if="module === 'code'"
        class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-soft px-4 py-3 text-sm">
        <p>{{ github?.active ? t('github.active', { repo: github.active }) : t('github.none') }}</p>
        <UiButton type="button" variant="ghost" @click="repoOpen = true">{{ t('github.choose') }}</UiButton>
      </div>
      <div v-if="canDelete" class="mb-4 flex justify-end">
        <UiButton variant="danger" :disabled="busy || removing" @click="removeConversation">
          {{ removing ? t('common.loading') : t('chat.delete') }}
        </UiButton>
      </div>
      <div class="flex-1 space-y-4">
        <p v-if="!history.length && !pending && !busy" class="text-sm text-muted">
          {{ t('strategy.empty') }}
        </p>
        <article v-for="message in history" :key="message.id" class="msg-in flex max-w-3xl gap-3">
          <img v-if="message.role !== 'user' && avatarOf(message.agentId)"
            :src="`/api/media/${avatarOf(message.agentId)}`" alt=""
            class="mt-0.5 aspect-[3/4] h-16 w-12 shrink-0 self-start rounded-xl object-cover">
          <div class="min-w-0">
            <p class="text-xs uppercase tracking-wide text-muted">
              {{ message.role === 'user' ? t('chat.you') : (message.speaker || t('chat.assistant')) }}
            </p>
            <UiMarkdown v-if="message.role !== 'user'" class="mt-1" :source="message.content" />
            <p v-else class="mt-1 whitespace-pre-wrap text-sm leading-6">
              {{ message.content }}
            </p>
          </div>
        </article>
        <article v-if="busy || pending" class="msg-in max-w-3xl" :aria-label="activity || t('chat.thinking')">
          <p class="text-xs uppercase tracking-wide text-muted">
            {{ t('chat.assistant') }}
          </p>
          <p v-if="busy" class="mt-2 flex items-center gap-2 text-xs text-ink/70">
            <span class="flex shrink-0 items-center gap-1" aria-hidden="true">
              <span class="chat-think-dot size-1.5 rounded-full bg-muted" />
              <span class="chat-think-dot size-1.5 rounded-full bg-muted" />
              <span class="chat-think-dot size-1.5 rounded-full bg-muted" />
            </span>
            <span>{{ activity || t('chat.preparing') }}</span>
          </p>
          <UiMarkdown v-if="pending" class="mt-1" :source="pending" />
        </article>
      </div>
      <UiAlert class="mt-4" :message="error" />
      <div v-if="skillDraft" class="mt-4 flex flex-wrap gap-2">
        <button type="button" class="min-h-11 rounded-full bg-soft px-3 py-2 text-xs text-ink" :disabled="busy"
          @click="chooseSkill('separate')">
          {{ t('workspace.skillSeparate') }}
        </button>
        <button type="button" class="min-h-11 rounded-full bg-soft px-3 py-2 text-xs text-ink" :disabled="busy"
          @click="chooseSkill('merge')">
          {{ t('workspace.skillMerge', { name: skillDraft.similarName }) }}
        </button>
        <button type="button" class="min-h-11 rounded-full bg-soft px-3 py-2 text-xs text-ink" :disabled="busy"
          @click="chooseSkill('stop')">
          {{ t('workspace.skillStop') }}
        </button>
      </div>
      <div v-else class="mt-4 flex flex-wrap gap-2">
        <button v-for="suggestion in suggestions" :key="suggestion" type="button"
          class="min-h-11 rounded-full bg-soft px-3 py-2 text-xs text-muted transition duration-200 hover:-translate-y-0.5 hover:text-ink"
          @click="draft = suggestion">
          {{ suggestion }}
        </button>
      </div>
      <div v-if="flows.length" class="mt-4 space-y-2">
        <NuxtLink v-for="flow in flows" :key="flow.id" :to="localePath(`/outreach/flows/${flow.id}`)"
          class="block rounded-2xl bg-soft px-4 py-3 text-sm">
          {{ flow.name }} · {{ flow.status }}
        </NuxtLink>
        <UiButton v-if="flows.some(flow => flow.status === 'draft')" type="button"
          @click="createFlow(flows.find(flow => flow.status === 'draft')!.id)">
          {{ t('workspace.approveFlow') }}
        </UiButton>
      </div>
      <div v-if="pendingBrain" class="mt-4 rounded-2xl bg-soft p-4 text-sm">
        <p class="font-medium">{{ pendingBrain.question }}</p>
        <p class="mt-1 whitespace-pre-wrap">{{ pendingBrain.value }}</p>
        <UiButton class="mt-3" type="button" @click="confirmBrain">{{ t('workspace.confirmBrain') }}</UiButton>
      </div>
      <form class="mt-4 flex flex-col gap-2" @submit.prevent="send">
        <UiTextarea v-model="draft" :rows="3" :placeholder="t('chat.placeholder')" />
        <div v-if="file" class="flex">
          <span class="inline-flex max-w-full items-center gap-2 rounded-full bg-soft py-1 pr-1 pl-3 text-sm">
            <span class="truncate">{{ file.name }}</span>
            <button type="button"
              class="flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink"
              :aria-label="t('chat.removeFile')" @click="clearFile">
              <Icon name="solar:close-circle-bold" class="size-4" />
            </button>
          </span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <label v-if="module === 'team'"
            class="flex size-10 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-soft hover:text-ink">
            <Icon name="solar:paperclip-bold" class="size-5" />
            <span class="sr-only">{{ t('chat.attach') }}</span>
            <input ref="fileInput" type="file" class="sr-only"
              accept=".md,.pdf,.doc,.docx,text/markdown,application/pdf" @change="onFile">
          </label>
          <span v-else />
          <UiButton type="submit" class="h-10 shrink-0" :disabled="busy || removing">
            {{ busy ? t('common.loading') : t('chat.send') }}
          </UiButton>
        </div>
      </form>
      <p class="sr-only">
        {{ route.path }}
      </p>
    </UiCard>
    <AgentRepoDialog v-if="repoOpen" @close="repoOpen = false" />
    <UiConfirmModal
      v-if="confirmOpen"
      :title="t('chat.delete')"
      :message="t('chat.confirmDelete')"
      :confirm-label="t('chat.delete')"
      :cancel-label="t('common.cancel')"
      :busy="removing"
      :busy-label="t('common.loading')"
      @confirm="confirmRemove"
      @cancel="confirmOpen = false"
    />
  </div>
</template>
