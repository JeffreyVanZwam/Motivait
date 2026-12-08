<script setup lang="ts">
const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const api = useRequestFetch()
const id = String(route.params.id)
const mail = ref(await api<{ subject: string, preheader: string, html: string }>(`/api/mautic/emails/${id}`))
const width = ref('600px')
const error = ref('')
const busy = ref(false)

async function save() {
  busy.value = true
  error.value = ''
  try {
    await api(`/api/mautic/emails/${id}`, { method: 'PUT', body: { subject: mail.value.subject, preheader: mail.value.preheader } })
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}
</script>

<template>
  <div class="space-y-5">
    <AppBack to="/outreach/flows" />
    <div class="flex gap-2">
      <button type="button" class="rounded-full bg-soft px-3 py-2 text-sm" @click="width = width === '600px' ? '375px' : '600px'">{{ width === '600px' ? 'Desktop' : 'Telefoon' }}</button>
    </div>
    <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <iframe :srcdoc="mail.html" sandbox="" class="w-full rounded-[1.6rem] border border-line bg-white" :style="{ maxWidth: width, height: '640px' }" />
      <form class="grid gap-3" @submit.prevent="save">
        <UiField :label="t('workspace.subject')"><UiInput v-model="mail.subject" /></UiField>
        <UiField :label="t('workspace.preheader')"><UiInput v-model="mail.preheader" /></UiField>
        <UiButton type="submit" :disabled="busy">{{ t('common.save') }}</UiButton>
      </form>
    </div>
    <UiAlert :message="error" />
  </div>
</template>
