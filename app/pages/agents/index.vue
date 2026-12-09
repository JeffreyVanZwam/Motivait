<script setup lang="ts">
const { t } = useI18n()
const api = useRequestFetch()
type Agent = { id: string, name: string, slug: string, role: string, systemPrompt: string, color: string, avatarId: string | null, kind: string, module: string, enabled: boolean, skills: Array<{ skillSlug: string | null, skillId: string | null }> }
const agents = ref(await api<Agent[]>('/api/agents'))
syncSidebar()

function syncSidebar() {
  const sidebar = useNuxtData<Array<{ id: string, slug: string, name: string, kind: string, avatarId: string | null, enabled: boolean }>>('sidebar-agents')
  sidebar.data.value = agents.value.map(agent => ({
    id: agent.id,
    slug: agent.slug,
    name: agent.name,
    kind: agent.kind,
    avatarId: agent.avatarId,
    enabled: agent.enabled,
  }))
}
const presets = ref<Array<{ id: string, url: string }>>([])
const picker = ref<Agent | null>(null)
const form = reactive({ name: '', role: '', systemPrompt: '' })
const error = ref('')
const busy = ref(false)
const avatarBusy = ref('')
const repoOpen = ref(false)
const { status: github, refresh: refreshGithub } = useGithub()
await refreshGithub().catch(() => null)

async function create() {
  busy.value = true
  error.value = ''
  try {
    await api('/api/agents', { method: 'POST', body: form })
    agents.value = await api<Agent[]>('/api/agents')
    syncSidebar()
    form.name = ''
    form.role = ''
    form.systemPrompt = ''
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}

async function save(agent: Agent) {
  await api(`/api/agents/${agent.id}`, { method: 'PATCH', body: { name: agent.name, role: agent.role, systemPrompt: agent.systemPrompt } })
}

async function openPicker(agent: Agent) {
  error.value = ''
  presets.value = await api<Array<{ id: string, url: string }>>('/api/agents/avatars')
  picker.value = agent
}

function showAvatar(agent: Agent, avatarId: string) {
  agent.avatarId = avatarId
  const sidebar = useNuxtData<Array<{ id: string, avatarId: string | null }>>('sidebar-agents')
  const list = sidebar.data.value
  if (!list) return
  sidebar.data.value = list.map(item => item.id === agent.id ? { ...item, avatarId } : item)
}

async function chooseAvatar(agent: Agent, preset: string) {
  avatarBusy.value = agent.id
  error.value = ''
  try {
    const result = await api<{ avatarId: string }>(`/api/agents/${agent.id}/avatar`, { method: 'POST', body: { preset } })
    showAvatar(agent, result.avatarId)
    picker.value = null
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  avatarBusy.value = ''
}

async function uploadAvatar(agent: Agent, file: File) {
  if (!file) return
  avatarBusy.value = agent.id
  error.value = ''
  try {
    const body = new FormData()
    body.set('file', file)
    const response = await fetch(`/api/agents/${agent.id}/avatar`, { method: 'POST', body })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.statusMessage || t('common.error'))
    showAvatar(agent, data.avatarId)
    picker.value = null
  }
  catch (cause) {
    error.value = cause instanceof Error ? cause.message : t('common.error')
  }
  avatarBusy.value = ''
}
</script>

<template>
  <div class="space-y-5">
    <AppPageHead :title="t('workspace.agentsTitle')" :lead="t('workspace.agentsLead')" />
    <form class="grid gap-3 rounded-[1.6rem] border border-line bg-surface p-4 md:grid-cols-2" @submit.prevent="create">
      <UiField :label="t('auth.name')"><UiInput v-model="form.name" required /></UiField>
      <UiField :label="t('workspace.role')"><UiInput v-model="form.role" /></UiField>
      <UiField class="md:col-span-2" :label="t('workspace.prompt')"><UiTextarea v-model="form.systemPrompt" :rows="4" required /></UiField>
      <UiButton type="submit" :disabled="busy">{{ t('workspace.create') }}</UiButton>
    </form>
    <UiAlert :message="error" />
    <article v-for="agent in agents" :key="agent.id" class="grid gap-3 rounded-[1.6rem] border border-line bg-surface p-4 md:grid-cols-[auto_1fr]">
      <div class="relative w-36 self-start">
        <img v-if="agent.avatarId" :src="`/api/media/${agent.avatarId}`" alt="" class="aspect-[3/4] w-full rounded-2xl object-cover">
        <div v-else class="aspect-[3/4] w-full rounded-2xl" :style="{ background: agent.color }" />
        <button
          type="button"
          class="absolute right-2 bottom-2 z-10 flex size-9 items-center justify-center rounded-full bg-surface text-ink shadow"
          :aria-label="t('workspace.avatarSwap')"
          :disabled="avatarBusy === agent.id"
          @click="openPicker(agent)"
        >
          <Icon name="solar:transfer-horizontal-bold" class="size-5" />
        </button>
      </div>
      <div class="grid gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <UiInput v-model="agent.name" class="max-w-xs" />
          <span class="text-xs uppercase text-muted">{{ agent.slug }}</span>
        </div>
        <UiInput v-model="agent.role" />
        <UiTextarea v-model="agent.systemPrompt" :rows="4" />
        <p class="text-xs text-muted">{{ agent.skills.map(skill => skill.skillSlug || skill.skillId).filter(Boolean).join(', ') }}</p>
        <div v-if="agent.module === 'code'" class="flex flex-wrap items-center gap-2">
          <p class="text-xs text-muted">{{ github?.active ? t('github.active', { repo: github.active }) : t('github.none') }}</p>
          <UiButton type="button" variant="ghost" @click="repoOpen = true">{{ t('github.choose') }}</UiButton>
        </div>
        <UiButton type="button" variant="ghost" @click="save(agent)">{{ t('common.save') }}</UiButton>
      </div>
    </article>
    <AgentRepoDialog v-if="repoOpen" @close="repoOpen = false" />
    <AgentAvatarDialog
      v-if="picker"
      :presets="presets"
      :busy="avatarBusy === picker.id"
      @close="picker = null"
      @choose="id => picker && chooseAvatar(picker, id)"
      @upload="file => picker && uploadAvatar(picker, file)"
    />
  </div>
</template>
