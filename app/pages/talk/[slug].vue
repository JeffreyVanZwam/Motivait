<script setup lang="ts">
import { chatModuleForAgent, type ChatModule } from '~~/shared/platforms'

type Agent = { slug: string, kind: string, module: string, enabled: boolean }

const route = useRoute()
const api = useRequestFetch()
const agents = await api<Agent[]>('/api/agents')
const agent = agents.find(item => item.slug === String(route.params.slug) && item.enabled)
if (!agent) throw createError({ statusCode: 404, statusMessage: 'Agent niet gevonden' })
const module: ChatModule = chatModuleForAgent(agent)
</script>

<template>
  <ChatThread :module="module" conversation-id="new" :agent-slug="agent.slug" />
</template>
