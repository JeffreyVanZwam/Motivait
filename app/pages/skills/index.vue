<script setup lang="ts">
const { t } = useI18n()
const api = useRequestFetch()
type Standard = { slug: string, name: string, description: string }
type Custom = { id: string, slug: string, name: string, description: string, instructions: string }
const data = ref(await api<{ standard: Standard[], custom: Custom[] }>('/api/skills'))
const error = ref('')
const busy = ref(false)
const open = ref<Custom | null>(null)

async function upload(event: Event) {
  const selected = (event.target as HTMLInputElement).files?.[0]
  if (!selected) return
  busy.value = true
  error.value = ''
  try {
    const body = new FormData()
    body.set('file', selected)
    const response = await fetch('/api/skills/from-file', { method: 'POST', body })
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.statusMessage || t('common.error'))
    data.value = await api('/api/skills')
  }
  catch (cause) {
    error.value = cause instanceof Error ? cause.message : t('common.error')
  }
  busy.value = false
}

async function edit(slug: string) {
  const skill = await api<Custom & { body?: string }>(`/api/skills?slug=${slug}`)
  open.value = { id: '', slug, name: skill.name, description: skill.description, instructions: skill.body || '' }
}

async function save() {
  if (!open.value) return
  busy.value = true
  if (open.value.id) await api(`/api/skills/${open.value.id}`, { method: 'PATCH', body: open.value })
  else await api('/api/skills/override', { method: 'PATCH', body: { standardSlug: open.value.slug, name: open.value.name, description: open.value.description, instructions: open.value.instructions } })
  data.value = await api('/api/skills')
  open.value = null
  busy.value = false
}
</script>

<template>
  <div class="space-y-5">
    <AppPageHead :title="t('workspace.skillsTitle')" :lead="t('workspace.skillsLead')" />
    <label class="inline-flex min-h-11 items-center rounded-full bg-soft px-4 text-sm">
      {{ busy ? t('common.loading') : t('workspace.upload') }}
      <input type="file" class="sr-only" accept=".md,.pdf,.doc,.docx" @change="upload">
    </label>
    <UiAlert :message="error" />
    <div v-if="open" class="grid gap-3 rounded-[1.6rem] border border-line p-4">
      <UiInput v-model="open.name" />
      <UiTextarea v-model="open.description" :rows="2" />
      <UiTextarea v-model="open.instructions" :rows="12" />
      <UiButton type="button" :disabled="busy" @click="save">{{ t('common.save') }}</UiButton>
    </div>
    <section>
      <h2 class="font-display text-2xl font-semibold">{{ t('workspace.skillsTitle') }}</h2>
      <ul class="mt-3 grid gap-2">
        <li v-for="skill in data.custom" :key="skill.id">
          <button type="button" class="w-full rounded-2xl border border-line px-4 py-3 text-left" @click="open = skill">
            <span class="font-medium">{{ skill.name }}</span>
            <span class="mt-1 block text-sm text-muted">{{ skill.description }}</span>
          </button>
        </li>
        <li v-for="skill in data.standard" :key="skill.slug">
          <button type="button" class="w-full rounded-2xl bg-soft px-4 py-3 text-left" @click="edit(skill.slug)">
            <span class="font-medium">{{ skill.name }}</span>
            <span class="mt-1 block text-sm text-muted">{{ skill.description }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>
