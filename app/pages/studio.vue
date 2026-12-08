<script setup lang="ts">
import { studioTemplates, studioSizes } from '~~/shared/flows'

const { t } = useI18n()
const api = useRequestFetch()
const form = reactive({ template: 'square' as typeof studioTemplates[number], headline: '', body: '', mediaId: '' })
const imageId = ref('')
const error = ref('')
const busy = ref(false)

async function render() {
  busy.value = true
  error.value = ''
  try {
    const result = await api<{ id: string }>('/api/studio/render', { method: 'POST', body: { ...form, mediaId: form.mediaId || undefined } })
    imageId.value = result.id
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  busy.value = false
}
</script>

<template>
  <div class="space-y-5">
    <AppPageHead :title="t('workspace.studioTitle')" :lead="t('workspace.studioLead')" />
    <form class="grid gap-3 md:grid-cols-2" @submit.prevent="render">
      <UiField :label="t('workspace.template')">
        <select v-model="form.template" class="min-h-11 w-full rounded-2xl border border-line bg-surface px-3">
          <option v-for="template in studioTemplates" :key="template" :value="template">{{ studioSizes[template].label }}</option>
        </select>
      </UiField>
      <UiField :label="t('workspace.headline')"><UiInput v-model="form.headline" required /></UiField>
      <UiField class="md:col-span-2" :label="t('workspace.body')"><UiTextarea v-model="form.body" :rows="3" /></UiField>
      <UiField class="md:col-span-2" label="Media-id"><UiInput v-model="form.mediaId" /></UiField>
      <UiButton type="submit" :disabled="busy">{{ t('workspace.preview') }}</UiButton>
    </form>
    <UiAlert :message="error" />
    <img v-if="imageId" :src="`/api/media/${imageId}`" alt="" class="max-w-xl rounded-[1.6rem] border border-line">
  </div>
</template>
