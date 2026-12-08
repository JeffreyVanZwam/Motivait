<script setup lang="ts">
const { t } = useI18n()
const localePath = useLocalePath()
</script>

<template>
  <div class="space-y-5">
    <AppPageHead :title="t('workspace.teamTitle')" :lead="t('workspace.teamLead')" />
    <div class="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <NuxtLink :to="localePath('/team/new')" class="flex min-h-52 flex-col justify-between rounded-[1.6rem] bg-cta p-5 text-cta-ink">
        <Icon name="solar:add-circle-bold-duotone" class="size-8" />
        <span class="font-display text-3xl font-semibold tracking-tight">{{ t('workspace.newChat') }}</span>
      </NuxtLink>
      <ChatList module="team" tiles :empty="t('chat.empty')" />
    </div>
  </div>
</template>
