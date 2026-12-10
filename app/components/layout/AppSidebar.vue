<script setup lang="ts">
import { agentTalkPath } from '~~/shared/platforms'

type SideAgent = { id: string, slug: string, name: string, kind: string, avatarId: string | null, enabled: boolean }

const { t } = useI18n()
const localePath = useLocalePath()
const open = useState('nav-open', () => false)
const route = useRoute()
const api = useRequestFetch()
const { data: crew } = await useAsyncData('sidebar-agents', () => api<SideAgent[]>('/api/agents').catch(() => []))
const agents = computed(() => (crew.value || []).filter(agent => agent.enabled))
const lead = computed(() => agents.value.find(agent => agent.kind === 'orchestrator') || agents.value[0])

const groups = computed(() => {
  const rows = [
    {
      label: t('nav.groupCreate'),
      items: [
        { to: '/planner', label: t('nav.planner'), icon: 'solar:calendar-bold-duotone' },
        { to: '/kanban', label: t('nav.kanban'), icon: 'solar:notes-bold-duotone' },
        { to: '/studio', label: t('nav.studio'), icon: 'solar:gallery-bold-duotone' },
        { to: '/strategy', label: t('nav.strategy'), icon: 'solar:chat-round-dots-bold-duotone' },
        { to: '/social', label: t('nav.social'), icon: 'solar:share-circle-bold-duotone' },
        { to: '/seo', label: t('nav.seo'), icon: 'solar:document-text-bold-duotone' },
        { to: '/outreach', label: t('nav.outreach'), icon: 'solar:letter-bold-duotone' },
        { to: '/code', label: t('nav.code'), icon: 'solar:code-square-bold-duotone' },
      ],
    },
    {
      label: t('nav.groupBrand'),
      items: [
        { to: '/skills', label: t('nav.skills'), icon: 'solar:notebook-bookmark-bold-duotone' },
        { to: '/agents', label: t('nav.manageAgents'), icon: 'solar:user-speak-bold-duotone' },
        { to: '/brain', label: t('nav.brain'), icon: 'solar:brain-bold-duotone' },
        { to: '/files', label: t('nav.files'), icon: 'solar:folder-bold-duotone' },
        { to: '/audit', label: t('nav.audit'), icon: 'solar:clipboard-check-bold-duotone' },
        { to: '/foundation', label: t('nav.foundation'), icon: 'solar:buildings-3-bold-duotone' },
      ],
    },
  ]
  let delay = 40
  return rows.map(group => ({
    ...group,
    items: group.items.map((item) => {
      delay += 36
      return { ...item, delay }
    }),
  }))
})

function bare(path: string) {
  return path.replace(/^\/en(?=\/|$)/, '') || '/'
}

function active(path: string) {
  const current = bare(route.path)
  if (path === '/') return current === '/'
  return current === path || current.startsWith(`${path}/`)
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') open.value = false
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
watch(() => route.fullPath, () => {
  open.value = false
})

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  useNuxtApp().$pb.authStore.clear()
  useCookie('pb_auth').value = null
  useState('me').value = null
  useState('me-loaded').value = false
  await navigateTo(localePath('/login'))
}
</script>

<template>
  <div v-if="open" class="fixed inset-0 z-30 bg-black/50 backdrop-blur-[2px] lg:hidden" @click="open = false" />
  <aside
    class="z-40 flex h-dvh w-[min(17rem,85vw)] shrink-0 flex-col overflow-hidden border-r border-[var(--sidebar-line)] bg-sidebar px-4 py-5 text-sidebar-ink sm:w-64"
    :class="open
      ? 'fixed inset-y-0 left-0 shadow-2xl lg:static lg:shadow-none'
      : 'max-lg:hidden'"
  >
    <NuxtLink :to="localePath('/')" class="flex shrink-0 items-center gap-3 px-1" @click="open = false">
      <AppMark mark class="size-9" />
      <span>
        <span class="block font-display text-lg font-semibold tracking-tight">{{ t('app.name') }}</span>
        <span class="block text-xs text-sidebar-muted">{{ t('nav.dashboard') }}</span>
      </span>
    </NuxtLink>
    <div class="theme-scroll mt-4 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
      <div class="flex flex-col gap-6 pb-2">
        <BrandSwitcher />
        <div>
          <p class="px-3 text-xs font-medium text-sidebar-muted">
            {{ t('nav.groupTalk') }}
          </p>
          <NuxtLink
            v-if="lead"
            :to="localePath(agentTalkPath(lead.slug))"
            class="mt-2 flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-cta px-3 py-2 text-sm font-medium text-cta-ink"
            @click="open = false"
          >
            <Icon name="solar:add-circle-bold" class="size-5" />
            {{ t('home.start') }}
          </NuxtLink>
          <div class="mt-2 flex flex-col gap-0.5">
            <NuxtLink
              v-for="agent in agents"
              :key="agent.id"
              :to="localePath(agentTalkPath(agent.slug))"
              class="flex min-h-11 items-center gap-3 rounded-2xl px-2 py-1.5 text-sm text-sidebar-muted transition hover:bg-[var(--sidebar-hover)] hover:text-sidebar-ink"
              @click="open = false"
            >
              <img v-if="agent.avatarId" :key="agent.avatarId" :src="`/api/media/${agent.avatarId}`" alt="" class="size-10 shrink-0 rounded-xl object-cover corner-squircle">
              <span v-else class="size-10 shrink-0 rounded-xl bg-[var(--sidebar-field)] corner-squircle" />
              <span class="min-w-0 truncate">{{ agent.name }}</span>
            </NuxtLink>
          </div>
        </div>
        <nav class="flex flex-col gap-6">
          <div v-for="group in groups" :key="group.label">
            <p class="px-3 text-xs font-medium text-sidebar-muted">
              {{ group.label }}
            </p>
            <div class="mt-1.5 flex flex-col gap-0.5">
              <NuxtLink
                v-for="item in group.items"
                :key="item.to"
                :to="localePath(item.to)"
                class="nav-link flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-sm transition duration-200"
                :class="active(item.to) ? 'bg-sidebar-active text-sidebar-ink' : 'text-sidebar-muted hover:translate-x-0.5 hover:bg-[var(--sidebar-hover)] hover:text-sidebar-ink'"
                :style="{ '--d': `${item.delay}ms` }"
                @click="open = false"
              >
                <Icon :name="item.icon" class="size-5 shrink-0" />
                {{ item.label }}
              </NuxtLink>
            </div>
          </div>
        </nav>
        <AppChatHistory />
      </div>
    </div>
    <div class="mt-4 shrink-0 space-y-1 border-t border-[var(--sidebar-line)] pt-3">
      <NuxtLink
        :to="localePath('/settings')"
        class="flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition"
        :class="active('/settings') ? 'bg-sidebar-active text-sidebar-ink' : 'text-sidebar-muted hover:bg-[var(--sidebar-hover)] hover:text-sidebar-ink'"
        @click="open = false"
      >
        <Icon name="solar:settings-bold-duotone" class="size-5" />
        {{ t('nav.settings') }}
      </NuxtLink>
      <AppInstallPrompt />
      <button type="button" class="flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm text-sidebar-muted transition hover:bg-[var(--sidebar-hover)] hover:text-sidebar-ink" @click="logout">
        <Icon name="solar:logout-2-bold-duotone" class="size-5" />
        {{ t('nav.logout') }}
      </button>
    </div>
  </aside>
</template>
