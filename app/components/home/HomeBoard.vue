<script setup lang="ts">
import { agentTalkPath } from '~~/shared/platforms'

type Agent = {
  id: string
  slug: string
  name: string
  role: string
  kind: string
  module: string
  avatarId: string | null
  enabled: boolean
}

type Post = {
  id: string
  body: string
  status: string
  angle: string | null
  scheduledAt: string | null
}

type Draft = { id: string, title: string }
type Campaign = { id: string, name: string, status: string }
type BrainPending = { question?: string, field?: string, value?: string, source?: string }

type BoardItem = {
  id: string
  title: string
  meta: string
  to: string
  approve: boolean
}

const { t, locale } = useI18n()
const localePath = useLocalePath()
const api = useRequestFetch()
const me = useState<{ user: { name: string } } | null>('me')
const ask = ref('')
const approving = ref(false)
const approveError = ref('')
const clock = useState('home-clock', () => new Date().toISOString())
const now = computed(() => new Date(clock.value))

onMounted(() => {
  clock.value = new Date().toISOString()
})

const { data, refresh } = await useAsyncData('home-board', async () => {
  const [agents, posts, drafts, campaigns, brain] = await Promise.all([
    api<Agent[]>('/api/agents').catch(() => []),
    api<Post[]>('/api/social/posts').catch(() => []),
    api<Draft[]>('/api/seo/drafts').catch(() => []),
    api<Campaign[]>('/api/outreach/campaigns').catch(() => []),
    api<{ pending: BrainPending | null }>('/api/brain/pending').catch(() => ({ pending: null })),
  ])
  return { agents, posts, drafts, campaigns, pending: brain.pending }
})

const crew = computed(() => (data.value?.agents || []).filter(agent => agent.enabled))
const lead = computed(() => crew.value.find(agent => agent.kind === 'orchestrator') || crew.value[0])
const firstName = computed(() => me.value?.user.name?.trim().split(/\s+/)[0] || t('nav.home'))

const greeting = computed(() => {
  const hour = now.value.getHours()
  const key = hour < 12 ? 'home.greetingMorning' : hour < 18 ? 'home.greetingAfternoon' : 'home.greetingEvening'
  return t(key, { name: firstName.value })
})

const dateLabel = computed(() => new Intl.DateTimeFormat(locale.value, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
}).format(now.value))

function agentFor(module: string) {
  return crew.value.find(agent => agent.module === module) || lead.value
}

function named(module: string) {
  return agentFor(module)?.name || t('nav.agents')
}

function roleOf(module: string) {
  return agentFor(module)?.role || ''
}

function clip(value: string, max = 78) {
  const clean = value.replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

function startOfDay(date: Date) {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

const scheduled = computed(() => (data.value?.posts || [])
  .filter(post => post.status === 'scheduled' && post.scheduledAt)
  .map(post => ({ ...post, at: new Date(post.scheduledAt as string) }))
  .filter(post => !Number.isNaN(post.at.getTime()))
  .sort((a, b) => a.at.getTime() - b.at.getTime()))

const approvals = computed<BoardItem[]>(() => {
  const items: BoardItem[] = []
  const pending = data.value?.pending
  if (pending?.question || pending?.value) {
    items.push({
      id: 'brain',
      title: clip(pending.question || pending.value || t('home.brainItem')),
      meta: t('home.via', { name: named('') }),
      to: '/brain',
      approve: true,
    })
  }
  for (const post of data.value?.posts || []) {
    if (post.status !== 'draft') continue
    items.push({
      id: `post-${post.id}`,
      title: clip(post.angle || post.body || t('home.socialDraft')),
      meta: t('home.via', { name: named('social') }),
      to: `/social/compose?post=${post.id}`,
      approve: false,
    })
  }
  for (const draft of data.value?.drafts || []) {
    items.push({
      id: `draft-${draft.id}`,
      title: clip(draft.title || t('home.articleDraft')),
      meta: t('home.via', { name: named('seo') }),
      to: `/seo/articles/${draft.id}`,
      approve: false,
    })
  }
  for (const campaign of data.value?.campaigns || []) {
    if (campaign.status !== 'draft') continue
    items.push({
      id: `campaign-${campaign.id}`,
      title: clip(campaign.name || t('home.campaignDraft')),
      meta: t('home.via', { name: named('outreach') }),
      to: `/outreach/${campaign.id}`,
      approve: false,
    })
  }
  return items
})

const priorities = computed<BoardItem[]>(() => {
  const today = startOfDay(now.value).getTime()
  const tomorrow = today + 86_400_000
  const failed = (data.value?.posts || [])
    .filter(post => post.status === 'failed')
    .map(post => ({
      id: `fail-${post.id}`,
      title: clip(post.body || t('home.failedPost')),
      meta: t('home.via', { name: named('social') }),
      to: `/social/compose?post=${post.id}`,
      approve: false,
    }))
  const due = scheduled.value
    .filter(post => post.at.getTime() >= today && post.at.getTime() < tomorrow)
    .map(post => ({
      id: `due-${post.id}`,
      title: clip(post.angle || post.body || t('home.scheduledPost')),
      meta: t('home.via', { name: named('social') }),
      to: `/social/compose?post=${post.id}`,
      approve: false,
    }))
  return [...failed, ...approvals.value, ...due].slice(0, 6)
})

const attention = computed(() => {
  const today = startOfDay(now.value).getTime()
  const tomorrow = today + 86_400_000
  const due = scheduled.value.filter(post => post.at.getTime() >= today && post.at.getTime() < tomorrow).length
  const failed = (data.value?.posts || []).filter(post => post.status === 'failed').length
  return approvals.value.length + failed + due
})

const weekCount = computed(() => {
  const start = startOfDay(now.value).getTime()
  const end = start + 7 * 86_400_000
  return scheduled.value.filter(post => post.at.getTime() >= start && post.at.getTime() < end).length
})

const briefing = computed(() => {
  const waiting = approvals.value.length
  const planned = scheduled.value.length
  const head = attention.value === 0
    ? t('home.briefCalm')
    : attention.value === 1
      ? t('home.briefOne')
      : t('home.briefMany', { count: attention.value })
  const extra: string[] = []
  if (waiting === 1) extra.push(t('home.waitOne'))
  else if (waiting > 1) extra.push(t('home.waitMany', { count: waiting }))
  if (planned === 1) extra.push(t('home.planOne'))
  else if (planned > 1) extra.push(t('home.planMany', { count: planned }))
  return extra.length ? `${head} ${extra.join(' ')}` : head
})

const nextSteps = computed(() => {
  if (attention.value > 0) return []
  const posts = data.value?.posts || []
  const drafts = data.value?.drafts || []
  const campaigns = data.value?.campaigns || []
  const steps: Array<{ to: string, label: string }> = []
  const social = crew.value.find(agent => agent.module === 'social')
  const seo = crew.value.find(agent => agent.module === 'seo')
  const mail = crew.value.find(agent => agent.module === 'outreach')
  if (social && !posts.some(post => post.status === 'draft' || post.status === 'scheduled')) {
    steps.push({ to: agentTalkPath(social.slug), label: t('home.nextSocial', { name: social.name }) })
  }
  if (seo && !drafts.length) steps.push({ to: agentTalkPath(seo.slug), label: t('home.nextSeo', { name: seo.name }) })
  if (mail && !campaigns.some(campaign => campaign.status === 'draft')) {
    steps.push({ to: agentTalkPath(mail.slug), label: t('home.nextMail', { name: mail.name }) })
  }
  if (lead.value && steps.length < 2) steps.push({ to: agentTalkPath(lead.value.slug), label: t('home.nextLead', { name: lead.value.name }) })
  steps.push({ to: '/planner', label: t('home.nextPlan') })
  return steps.slice(0, 3)
})

const featured = computed(() => approvals.value[0] || null)
const moreApprovals = computed(() => approvals.value.slice(1, 4))

const areas = computed(() => [
  { to: '/strategy', label: t('nav.strategy'), module: 'strategy' },
  { to: '/social', label: t('nav.social'), module: 'social' },
  { to: '/seo', label: t('nav.seo'), module: 'seo' },
  { to: '/outreach', label: t('nav.outreach'), module: 'outreach' },
  { to: '/code', label: t('nav.code'), module: 'code' },
])

function submitAsk() {
  if (!lead.value) return
  const q = ask.value.trim()
  navigateTo(localePath({ path: agentTalkPath(lead.value.slug), query: q ? { q } : {} }))
}

async function approveBrain() {
  if (approving.value) return
  approving.value = true
  approveError.value = ''
  try {
    await api('/api/brain/pending', { method: 'POST' })
    await refresh()
  }
  catch (cause) {
    approveError.value = errorText(cause) || t('common.error')
  }
  finally {
    approving.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <p class="text-sm capitalize text-muted">
          {{ dateLabel }}
        </p>
        <h1 class="mt-1 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          {{ greeting }}
        </h1>
      </div>
      <form class="w-full lg:max-w-md" @submit.prevent="submitAsk">
        <label class="flex min-h-12 items-center gap-2 rounded-full border border-line bg-surface px-4 shadow-[0_10px_30px_-24px_rgba(0,0,0,0.45)]">
          <Icon name="solar:stars-bold" class="size-4 shrink-0 text-muted" />
          <input
            v-model="ask"
            class="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
            :placeholder="t('home.ask', { name: lead?.name || t('nav.agents') })"
            :disabled="!lead"
          >
        </label>
      </form>
    </div>

    <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]">
      <div class="space-y-4">
        <section v-if="lead" class="home-card rounded-[1.6rem] p-5 sm:p-6">
          <div class="flex items-center gap-3">
            <img v-if="lead.avatarId" :src="`/api/media/${lead.avatarId}`" alt="" class="size-11 rounded-2xl object-cover">
            <span v-else class="size-11 rounded-2xl bg-soft" />
            <span>
              <span class="block text-sm font-semibold">{{ lead.name }}</span>
              <span class="block text-xs text-muted">{{ lead.role }}</span>
            </span>
          </div>
          <p class="mt-4 max-w-2xl text-lg leading-7">
            {{ briefing }}
          </p>
          <ul v-if="nextSteps.length" class="mt-3 max-w-2xl space-y-1.5">
            <li v-for="step in nextSteps" :key="step.to">
              <NuxtLink :to="localePath(step.to)" class="text-sm font-medium text-accent">
                {{ step.label }}
              </NuxtLink>
            </li>
          </ul>
          <div class="mt-4 flex flex-wrap gap-2">
            <NuxtLink :to="localePath(agentTalkPath(lead.slug))" class="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium transition hover:bg-soft">
              {{ t('home.start') }}
            </NuxtLink>
            <NuxtLink :to="localePath('/planner')" class="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium transition hover:bg-soft">
              {{ t('planner.title') }}
            </NuxtLink>
            <NuxtLink :to="localePath('/kanban')" class="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium transition hover:bg-soft">
              {{ t('kanban.title') }}
            </NuxtLink>
            <a href="#home-chats" class="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium transition hover:bg-soft">
              {{ t('home.chats') }}
            </a>
          </div>
        </section>

        <div class="grid gap-3 sm:grid-cols-2">
          <HomeGlowStat :value="approvals.length" :label="t('home.waitingLabel')" :hint="t('home.waitingHint')" />
          <HomeGlowStat :value="weekCount" :label="t('home.weekLabel')" :hint="t('home.scheduledLabel')" tone="b" />
        </div>

        <section id="home-priorities" class="home-card rounded-[1.6rem] p-5 sm:p-6">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="font-display text-xl font-semibold tracking-tight">
              {{ t('home.priorities') }}
            </h2>
            <p class="text-xs text-muted">
              {{ t('home.openCount', { count: attention }) }}
            </p>
          </div>
          <p v-if="!priorities.length" class="mt-4 text-sm text-muted">
            {{ t('home.prioritiesEmpty') }}
          </p>
          <div v-else class="mt-3 divide-y divide-line">
            <NuxtLink
              v-for="item in priorities"
              :key="item.id"
              :to="localePath(item.to)"
              class="flex items-start gap-3 py-3 transition hover:opacity-80"
            >
              <span class="mt-0.5 size-5 shrink-0 rounded-full border border-line" />
              <span class="min-w-0">
                <span class="block text-sm font-medium">{{ item.title }}</span>
                <span class="mt-0.5 block text-xs text-muted">{{ item.meta }}</span>
              </span>
            </NuxtLink>
          </div>
        </section>

        <section id="home-chats" class="home-card rounded-[1.6rem] p-5 sm:p-6">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="font-display text-xl font-semibold tracking-tight">
              {{ t('home.chats') }}
            </h2>
            <NuxtLink :to="localePath('/chats')" class="text-xs font-medium text-muted hover:text-ink">
              {{ t('nav.allHistory') }}
            </NuxtLink>
          </div>
          <ChatList class="mt-2" plain :limit="6" :empty="t('home.emptyChats')" />
        </section>
      </div>

      <div class="space-y-4">
        <section class="home-card rounded-[1.6rem] p-5 sm:p-6">
          <div class="flex items-center justify-between gap-3">
            <h2 class="flex items-center gap-2 font-display text-xl font-semibold tracking-tight">
              <Icon name="solar:pin-bold" class="size-4 text-muted" />
              {{ t('home.approval') }}
            </h2>
            <a v-if="approvals.length" href="#home-priorities" class="text-xs font-medium text-muted hover:text-ink">
              {{ t('home.all') }}
            </a>
          </div>
          <p v-if="!featured" class="mt-4 text-sm text-muted">
            {{ t('home.approvalEmpty') }}
          </p>
          <div v-else class="mt-4">
            <p class="text-base font-medium leading-6">
              {{ featured.title }}
            </p>
            <p class="mt-1 text-xs text-muted">
              {{ featured.meta }}
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <button
                v-if="featured.approve"
                type="button"
                class="inline-flex min-h-10 items-center rounded-full bg-cta px-4 text-sm font-medium text-cta-ink disabled:opacity-50"
                :disabled="approving"
                @click="approveBrain"
              >
                {{ approving ? t('common.loading') : t('home.approve') }}
              </button>
              <NuxtLink
                :to="localePath(featured.to)"
                class="inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium"
                :class="featured.approve ? 'border border-line bg-surface' : 'bg-cta text-cta-ink'"
              >
                {{ t('home.review') }}
              </NuxtLink>
            </div>
            <UiAlert class="mt-3" :message="approveError" />
            <div v-if="moreApprovals.length" class="mt-4 divide-y divide-line border-t border-line">
              <NuxtLink
                v-for="item in moreApprovals"
                :key="item.id"
                :to="localePath(item.to)"
                class="block py-3"
              >
                <span class="block text-sm font-medium">{{ item.title }}</span>
                <span class="mt-0.5 block text-xs text-muted">{{ item.meta }}</span>
              </NuxtLink>
            </div>
          </div>
        </section>

        <HomePlanner />

        <section class="home-card rounded-[1.6rem] p-5 sm:p-6">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="font-display text-xl font-semibold tracking-tight">
              {{ t('home.team') }}
            </h2>
            <p class="text-xs text-muted">
              {{ t('home.active', { count: crew.length }) }}
            </p>
          </div>
          <div class="mt-4 flex flex-wrap gap-3">
            <NuxtLink
              v-for="agent in crew"
              :key="agent.id"
              :to="localePath(agentTalkPath(agent.slug))"
              class="flex w-16 flex-col items-center gap-1 text-center"
            >
              <span class="relative">
                <img v-if="agent.avatarId" :src="`/api/media/${agent.avatarId}`" alt="" class="size-12 rounded-full object-cover">
                <span v-else class="block size-12 rounded-full bg-soft" />
                <span class="absolute bottom-0 right-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-surface" />
              </span>
              <span class="w-full truncate text-xs font-medium">{{ agent.name }}</span>
            </NuxtLink>
          </div>
          <p class="mt-5 text-xs font-medium text-muted">
            {{ t('home.work') }}
          </p>
          <div class="mt-2 grid grid-cols-2 gap-2">
            <NuxtLink
              v-for="area in areas"
              :key="area.to"
              :to="localePath(area.to)"
              class="rounded-2xl bg-soft px-3 py-3 transition hover:opacity-80"
            >
              <span class="block text-sm font-medium">{{ area.label }}</span>
              <span class="mt-0.5 block truncate text-xs text-muted">{{ roleOf(area.module) }}</span>
            </NuxtLink>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
