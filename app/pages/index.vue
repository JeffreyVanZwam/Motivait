<script setup lang="ts">
import { agentTalkPath } from '~~/shared/platforms'

type Agent = { id: string, slug: string, name: string, role: string, kind: string, avatarId: string | null, enabled: boolean }

const { t } = useI18n()
const localePath = useLocalePath()
const me = useState<{ user: { name: string } }>('me')
const api = useRequestFetch()
const agents = await api<Agent[]>('/api/agents')
const crew = computed(() => agents.filter(agent => agent.enabled))
const lead = computed(() => crew.value.find(agent => agent.kind === 'orchestrator') || crew.value[0])
const others = computed(() => crew.value.filter(agent => agent.id !== lead.value?.id))
</script>

<template>
  <div class="space-y-6">
    <AppPageHead :title="me?.user.name || t('nav.home')" :eyebrow="t('home.eyebrow')" :lead="t('home.lead')" />

    <NuxtLink
      v-if="lead"
      :to="localePath(agentTalkPath(lead.slug))"
      class="grid overflow-hidden rounded-[1.8rem] bg-cta text-cta-ink md:grid-cols-[18rem_minmax(0,1fr)]"
    >
      <img v-if="lead.avatarId" :src="`/api/media/${lead.avatarId}`" alt="" class="aspect-[3/4] w-full object-cover">
      <div v-else class="aspect-[3/4] bg-black/10" />
      <span class="flex flex-col justify-between gap-6 p-6">
        <span>
          <span class="text-sm font-medium opacity-80">{{ t('home.start') }}</span>
          <span class="mt-2 block font-display text-4xl font-semibold tracking-tight">{{ lead.name }}</span>
          <span class="mt-2 block max-w-xl text-sm leading-6 opacity-80">{{ lead.role }}</span>
        </span>
        <span class="inline-flex w-fit items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm font-medium text-ink">
          {{ t('workspace.newChat') }}
          <Icon name="solar:arrow-right-linear" class="size-4" />
        </span>
      </span>
    </NuxtLink>

    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <NuxtLink
        v-for="agent in others"
        :key="agent.id"
        :to="localePath(agentTalkPath(agent.slug))"
        class="overflow-hidden rounded-[1.6rem] border border-line bg-surface transition duration-200 hover:-translate-y-0.5"
      >
        <img v-if="agent.avatarId" :src="`/api/media/${agent.avatarId}`" alt="" class="aspect-[3/4] w-full object-cover">
        <div v-else class="aspect-[3/4] bg-soft" />
        <span class="block p-4">
          <span class="block font-display text-xl font-semibold tracking-tight">{{ agent.name }}</span>
          <span class="mt-1 line-clamp-2 block text-sm text-muted">{{ agent.role }}</span>
        </span>
      </NuxtLink>
    </div>

    <section>
      <h2 class="font-display text-2xl font-semibold tracking-tight">
        {{ t('home.chats') }}
      </h2>
      <ChatList class="mt-3" plain :limit="8" :empty="t('home.emptyChats')" />
    </section>
  </div>
</template>
