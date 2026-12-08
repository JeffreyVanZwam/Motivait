<script setup lang="ts">
const { t } = useI18n()
const api = useRequestFetch()
const localePath = useLocalePath()
const flows = await api<Array<{ id: string, name: string, status: string }>>('/api/mautic/flows')
const emails = await api<Array<{ id: number, name: string, subject: string }>>('/api/mautic/emails').catch(() => [])
</script>

<template>
  <div class="space-y-4">
    <AppPageHead title="Mautic" lead="" />
    <NuxtLink v-for="flow in flows" :key="flow.id" :to="localePath(`/outreach/flows/${flow.id}`)" class="block rounded-2xl border border-line px-4 py-3">
      {{ flow.name }} · {{ flow.status }}
    </NuxtLink>
    <NuxtLink v-for="email in emails" :key="email.id" :to="localePath(`/outreach/mails/${email.id}`)" class="block rounded-2xl bg-soft px-4 py-3">
      {{ email.subject || email.name }}
    </NuxtLink>
    <p v-if="!flows.length" class="text-sm text-muted">{{ t('chat.empty') }}</p>
  </div>
</template>
