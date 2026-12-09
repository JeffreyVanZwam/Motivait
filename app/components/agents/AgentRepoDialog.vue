<script setup lang="ts">
import { motion } from 'motion-v'

type RemoteRepo = {
  fullName: string
  private: boolean
  defaultBranch: string
  canPush: boolean
  description: string
}

const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const api = useRequestFetch()
const { refresh } = useGithub()
const titleId = useId()
const panel = ref<HTMLElement | null>(null)
const token = ref('')
const replace = ref(false)
const search = ref('')
const login = ref('')
const connected = ref(false)
const repos = ref<RemoteRepo[]>([])
const selected = ref<string[]>([])
const active = ref('')
const error = ref('')
const busy = ref(false)
const loading = ref(true)

const visible = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query) return repos.value
  return repos.value.filter(repo => repo.fullName.toLowerCase().includes(query) || repo.description.toLowerCase().includes(query))
})

function close() {
  if (busy.value) return
  emit('close')
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') close()
}

function toggle(fullName: string) {
  if (selected.value.includes(fullName)) {
    selected.value = selected.value.filter(item => item !== fullName)
    if (active.value === fullName) active.value = selected.value[0] || ''
    return
  }
  selected.value = [...selected.value, fullName]
  if (!active.value) active.value = fullName
}

async function loadRepos() {
  const data = await api<{ repos: RemoteRepo[] }>('/api/github/repos')
  repos.value = data.repos
}

async function connect() {
  busy.value = true
  error.value = ''
  try {
    const result = await api<{ login: string }>('/api/github', { method: 'PUT', body: { token: token.value.trim() } })
    token.value = ''
    replace.value = false
    connected.value = true
    login.value = result.login
    selected.value = []
    active.value = ''
    await loadRepos()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}

async function save() {
  busy.value = true
  error.value = ''
  try {
    await api('/api/github/repos', {
      method: 'PUT',
      body: { fullNames: selected.value, active: active.value },
    })
    await refresh()
    emit('close')
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}

async function disconnect() {
  busy.value = true
  error.value = ''
  try {
    await api('/api/github', { method: 'DELETE' })
    connected.value = false
    login.value = ''
    repos.value = []
    selected.value = []
    active.value = ''
    await refresh()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}

onMounted(async () => {
  window.addEventListener('keydown', onKey)
  panel.value?.focus()
  try {
    const status = await refresh()
    connected.value = status.connected
    login.value = status.login || ''
    selected.value = status.repos.map(repo => repo.fullName)
    active.value = status.active || selected.value[0] || ''
    if (status.connected) await loadRepos()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  loading.value = false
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
      <motion.div class="w-full max-w-2xl" :initial="{ y: 16, opacity: 0 }" :animate="{ y: 0, opacity: 1 }">
        <div
          ref="panel"
          tabindex="-1"
          class="max-h-[85dvh] overflow-y-auto rounded-3xl border border-line bg-surface p-5 shadow-lg outline-none"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 :id="titleId" class="font-display text-3xl font-semibold tracking-tight">
                {{ t('github.title') }}
              </h2>
              <p class="mt-1 text-sm text-muted">
                {{ t('github.lead') }}
              </p>
            </div>
            <button type="button" class="flex size-11 items-center justify-center rounded-full bg-soft" :aria-label="t('common.cancel')" @click="close">
              <Icon name="solar:close-circle-bold" class="size-5" />
            </button>
          </div>

          <p v-if="loading" class="mt-5 text-sm text-muted">
            {{ t('common.loading') }}
          </p>

          <form v-else-if="!connected || replace" class="mt-5 space-y-3" @submit.prevent="connect">
            <p class="text-sm text-muted">
              {{ t('github.tokenLead') }}
            </p>
            <a class="inline-flex text-sm font-medium underline" href="https://github.com/settings/tokens/new?scopes=repo&description=Motivait%20developer" target="_blank" rel="noreferrer">
              {{ t('github.tokenLink') }}
            </a>
            <UiField :label="t('github.token')">
              <UiInput v-model="token" type="password" autocomplete="off" required />
            </UiField>
            <UiButton type="submit" :disabled="busy">
              {{ busy ? t('common.loading') : t('github.connect') }}
            </UiButton>
          </form>

          <div v-else class="mt-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm">
                {{ t('github.connected', { login }) }}
              </p>
              <div class="flex gap-2">
                <UiButton type="button" variant="ghost" :disabled="busy" @click="replace = true">
                  {{ t('github.replace') }}
                </UiButton>
                <UiButton type="button" variant="ghost" :disabled="busy" @click="disconnect">
                  {{ t('github.disconnect') }}
                </UiButton>
              </div>
            </div>
            <UiField :label="t('github.search')">
              <UiInput v-model="search" />
            </UiField>
            <p v-if="!visible.length" class="text-sm text-muted">
              {{ t('github.empty') }}
            </p>
            <ul v-else class="space-y-2">
              <li v-for="repo in visible" :key="repo.fullName" class="rounded-2xl border border-line px-3 py-2">
                <div class="flex items-start gap-3">
                  <input
                    class="mt-1 size-4"
                    type="checkbox"
                    :checked="selected.includes(repo.fullName)"
                    :disabled="busy"
                    @change="toggle(repo.fullName)"
                  >
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-medium">
                      {{ repo.fullName }}
                    </p>
                    <p class="text-xs text-muted">
                      <span v-if="repo.private">{{ t('github.private') }} · </span>
                      <span v-if="!repo.canPush">{{ t('github.readOnly') }} · </span>
                      {{ repo.defaultBranch }}
                    </p>
                    <p v-if="repo.description" class="mt-1 text-xs text-muted">
                      {{ repo.description }}
                    </p>
                  </div>
                  <label v-if="selected.includes(repo.fullName)" class="flex shrink-0 items-center gap-2 text-xs">
                    <input v-model="active" type="radio" name="active-repo" :value="repo.fullName" :disabled="busy">
                    {{ t('github.use') }}
                  </label>
                </div>
              </li>
            </ul>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-muted">
                {{ t('github.selected', { count: selected.length }) }}
              </p>
              <UiButton type="button" :disabled="busy" @click="save">
                {{ busy ? t('common.loading') : t('common.save') }}
              </UiButton>
            </div>
          </div>
          <UiAlert class="mt-4" :message="error" />
        </div>
      </motion.div>
    </motion.div>
  </Teleport>
</template>
