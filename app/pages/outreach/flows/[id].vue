<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const api = useRequestFetch()
const id = String(route.params.id)
type Email = { key: string, subject: string, preheader: string, blocks: Array<{ type: string, text?: string, label?: string, url?: string, mediaId?: string }>, html: string }
const flow = ref(await api<{ name: string, status: string, remote: { campaignId?: number }, emails: Email[] }>(`/api/mautic/flows/${id}?sample=1`))
const width = ref('600px')
const sample = ref(true)
const error = ref('')
const busy = ref(false)
const selected = ref(flow.value.emails[0]?.key || '')
const current = computed(() => flow.value.emails.find(email => email.key === selected.value) || flow.value.emails[0])

async function reload() {
  flow.value = await api(`/api/mautic/flows/${id}?sample=${sample.value ? '1' : '0'}`)
}

async function save() {
  if (!current.value) return
  busy.value = true
  error.value = ''
  try {
    await api(`/api/mautic/flows/${id}`, {
      method: 'PUT',
      body: { key: current.value.key, subject: current.value.subject, preheader: current.value.preheader, blocks: current.value.blocks },
    })
    await reload()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}

async function create() {
  busy.value = true
  try {
    await api(`/api/mautic/flows/${id}/create`, { method: 'POST' })
    await reload()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}

async function activate() {
  busy.value = true
  try {
    await api(`/api/mautic/flows/${id}/activate`, { method: 'POST' })
    await reload()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}

function textBlocks(email: Email) {
  return email.blocks.filter(block => block.type === 'heading' || block.type === 'text' || block.type === 'button')
}
</script>

<template>
  <div class="space-y-5">
    <AppBack to="/outreach" />
    <AppPageHead :title="flow.name" :lead="flow.status" />
    <div class="flex flex-wrap gap-2">
      <button v-for="email in flow.emails" :key="email.key" type="button" class="rounded-full bg-soft px-3 py-2 text-sm" @click="selected = email.key">{{ email.subject }}</button>
      <button type="button" class="rounded-full bg-soft px-3 py-2 text-sm" @click="width = width === '600px' ? '375px' : '600px'">{{ width === '600px' ? 'Desktop' : 'Telefoon' }}</button>
      <button type="button" class="rounded-full bg-soft px-3 py-2 text-sm" @click="sample = !sample; reload()">{{ sample ? 'Voorbeeld' : 'Tokens' }}</button>
    </div>
    <div v-if="current" class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <iframe :srcdoc="current.html" sandbox="" class="w-full rounded-[1.6rem] border border-line bg-white" :style="{ maxWidth: width, height: '640px' }" />
      <form class="grid gap-3" @submit.prevent="save">
        <UiField :label="t('workspace.subject')"><UiInput v-model="current.subject" /></UiField>
        <UiField :label="t('workspace.preheader')"><UiInput v-model="current.preheader" /></UiField>
        <UiField v-for="(block, index) in textBlocks(current)" :key="index" :label="block.type">
          <UiTextarea v-if="block.type !== 'button'" :model-value="block.text || ''" :rows="3" @update:model-value="block.text = String($event)" />
          <div v-else class="grid gap-2">
            <UiInput :model-value="block.label || ''" @update:model-value="block.label = String($event)" />
            <UiInput :model-value="block.url || ''" @update:model-value="block.url = String($event)" />
          </div>
        </UiField>
        <UiButton type="submit" :disabled="busy">{{ t('common.save') }}</UiButton>
      </form>
    </div>
    <UiAlert :message="error" />
    <div class="flex gap-2">
      <UiButton v-if="flow.status === 'draft'" type="button" :disabled="busy" @click="create">{{ t('workspace.approveFlow') }}</UiButton>
      <UiButton v-if="flow.status === 'created'" type="button" variant="ghost" :disabled="busy" @click="activate">{{ t('workspace.activateFlow') }}</UiButton>
    </div>
  </div>
</template>
