<script setup lang="ts">
import { clockLabel, plannerWindow } from '~~/shared/planner'

type Block = {
  id: string
  title: string
  note: string
  startsAt: string
  endsAt: string
  source: 'manual' | 'ai' | 'google'
  editable: boolean
}

type DayView = {
  today: { enabled: boolean, start: string, end: string } | null
  blocks: Block[]
  allDay: Array<{ id: string, title: string }>
  google: { connected: boolean, error: string }
  needsPlan: boolean
}

type Draft = {
  id: string
  title: string
  note: string
  start: string
  end: string
  editable: boolean
}

const tones = [
  { bg: '#efe7ff', fg: '#4c1d95' },
  { bg: '#e7f8ec', fg: '#14532d' },
  { bg: '#fff1e4', fg: '#9a3412' },
  { bg: '#e7f0ff', fg: '#1e3a8a' },
]

function minuteNow() {
  const date = new Date()
  date.setSeconds(0, 0)
  return date
}

const { t, locale } = useI18n()
const localePath = useLocalePath()
const api = useRequestFetch()
const now = ref(minuteNow())
const planning = ref(false)
const saving = ref(false)
const error = ref('')
const draft = ref<Draft | null>(null)

const { data, refresh } = await useAsyncData('planner-day', () => api<DayView>('/api/planner/day'))

const placed = computed(() => {
  const { start, end } = plannerWindow(now.value)
  const span = end - start
  const rows = (data.value?.blocks || [])
    .map(block => ({ ...block, startMs: Date.parse(block.startsAt), endMs: Date.parse(block.endsAt) }))
    .filter(block => block.endMs > start && block.startMs < end)
    .sort((a, b) => a.startMs - b.startMs)
  const laneEnds: number[] = []
  return rows.map((block) => {
    let lane = laneEnds.findIndex(until => until <= block.startMs)
    if (lane < 0) {
      lane = laneEnds.length
      laneEnds.push(block.endMs)
    }
    else laneEnds[lane] = block.endMs
    const anchor = Math.max(block.startMs, start)
    const barStart = Math.max(block.startMs, start)
    const barEnd = Math.min(block.endMs, end)
    return {
      ...block,
      lane: Math.min(lane, 2),
      left: ((anchor - start) / span) * 100,
      barLeft: ((barStart - start) / span) * 100,
      barWidth: Math.max(((barEnd - barStart) / span) * 100, 1.2),
      time: clockLabel(new Date(block.startsAt)),
    }
  })
})

const ticks = computed(() => {
  const { start, end } = plannerWindow(now.value)
  const first = new Date(start)
  first.setMinutes(0, 0, 0)
  if (first.getTime() < start) first.setHours(first.getHours() + 1)
  const items: Array<{ left: number, label: string }> = []
  for (let cursor = first.getTime(); cursor < end; cursor += 60 * 60 * 1000) {
    const left = ((cursor - start) / (end - start)) * 100
    if (left < 5 || left > 96 || Math.abs(left - 20) < 7) continue
    items.push({ left, label: clockLabel(new Date(cursor)) })
  }
  return items
})

const count = computed(() => (data.value?.blocks.length || 0) + (data.value?.allDay.length || 0))
const nowLabel = computed(() => clockLabel(now.value))

function tone(block: { id: string, source: string }) {
  if (block.source === 'google') return { bg: '#eef0f3', fg: '#3f3f46' }
  let index = 0
  for (const char of block.id) index += char.charCodeAt(0)
  return tones[index % tones.length] || tones[0]
}

function slot(from = new Date()) {
  const start = new Date(from)
  start.setSeconds(0, 0)
  const remainder = start.getMinutes() % 15
  start.setMinutes(start.getMinutes() + (remainder === 0 ? 15 : 15 - remainder))
  const end = new Date(start.getTime() + 45 * 60 * 1000)
  return { start: clockLabel(start), end: clockLabel(end) }
}

function openNew() {
  error.value = ''
  const times = slot(now.value)
  draft.value = { id: '', title: '', note: '', start: times.start, end: times.end, editable: true }
}

function openBlock(block: Block) {
  error.value = ''
  draft.value = {
    id: block.id,
    title: block.title,
    note: block.note,
    start: clockLabel(new Date(block.startsAt)),
    end: clockLabel(new Date(block.endsAt)),
    editable: block.editable,
  }
}

function at(value: string) {
  const [hour, minute] = value.split(':').map(Number)
  const date = new Date()
  date.setHours(hour || 0, minute || 0, 0, 0)
  return date.toISOString()
}

async function runPlan(force = false) {
  if (planning.value) return
  planning.value = true
  error.value = ''
  try {
    await api('/api/planner/plan', { method: 'POST', body: { locale: locale.value, force } })
    await refresh()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  finally {
    planning.value = false
  }
}

async function save() {
  if (!draft.value?.editable || saving.value) return
  saving.value = true
  error.value = ''
  const body = {
    title: draft.value.title,
    note: draft.value.note,
    startsAt: at(draft.value.start),
    endsAt: at(draft.value.end),
  }
  try {
    if (draft.value.id) await api(`/api/planner/blocks/${draft.value.id}`, { method: 'PATCH', body })
    else await api('/api/planner/blocks', { method: 'POST', body })
    draft.value = null
    await refresh()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  finally {
    saving.value = false
  }
}

async function remove() {
  if (!draft.value?.id || !draft.value.editable || saving.value) return
  saving.value = true
  error.value = ''
  try {
    await api(`/api/planner/blocks/${draft.value.id}`, { method: 'DELETE' })
    draft.value = null
    await refresh()
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  finally {
    saving.value = false
  }
}

let timer = 0
onMounted(() => {
  now.value = new Date()
  if (data.value?.needsPlan) runPlan(false)
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 20_000)
})
onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <section class="home-card rounded-[1.6rem] p-5 sm:p-6">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h2 class="font-display text-xl font-semibold tracking-tight">
          <NuxtLink :to="localePath('/planner')" class="hover:text-accent">
            {{ t('planner.title') }}
          </NuxtLink>
        </h2>
        <p class="mt-0.5 text-xs text-muted">
          {{ t('planner.todayCount', { count }) }}
          <span v-if="data?.today?.enabled"> · {{ t('planner.hoursToday', { start: data.today.start, end: data.today.end }) }}</span>
          <span v-else> · {{ t('planner.freeDay') }}</span>
        </p>
      </div>
      <div class="flex items-center gap-2">
        <NuxtLink :to="localePath('/planner')" class="text-xs font-medium text-muted hover:text-ink">
          {{ t('planner.open') }}
        </NuxtLink>
        <button v-if="data?.today?.enabled" type="button" class="text-xs font-medium text-muted hover:text-ink disabled:opacity-50" :disabled="planning" @click="runPlan(true)">
          {{ planning ? t('planner.planning') : t('planner.replan') }}
        </button>
        <button type="button" class="inline-flex min-h-8 items-center rounded-full bg-cta px-3 text-xs font-medium text-cta-ink" @click="openNew">
          {{ t('planner.add') }}
        </button>
      </div>
    </div>

    <div v-if="data?.allDay.length" class="mt-3 flex gap-2 overflow-hidden">
      <span v-for="item in data.allDay" :key="item.id" class="truncate rounded-full bg-soft px-2.5 py-1 text-[11px] font-medium text-muted">
        {{ t('planner.allDay') }} · {{ item.title }}
      </span>
    </div>

    <div class="relative mt-4 h-40 overflow-hidden">
      <div class="absolute inset-x-0 bottom-5 h-px bg-line" />
      <span
        v-for="item in placed"
        :key="`${item.id}-bar`"
        class="absolute bottom-5 h-1 -translate-y-1/2 rounded-full"
        :style="{ left: `${item.barLeft}%`, width: `${item.barWidth}%`, background: tone(item).fg }"
      />
      <button
        v-for="item in placed"
        :key="item.id"
        type="button"
        class="absolute z-10 flex max-w-40 flex-col rounded-2xl px-2.5 py-1 text-left transition-[left] duration-700 ease-linear"
        :style="{ left: `${item.left}%`, top: `${32 + item.lane * 34}px`, background: tone(item).bg, color: tone(item).fg }"
        :aria-label="`${item.title}, ${item.time}`"
        @click="openBlock(item)"
      >
        <span class="truncate text-[11px] font-semibold leading-4">{{ item.title }}</span>
        <span class="text-[10px] leading-3 opacity-70">{{ item.time }}</span>
      </button>
      <span
        v-for="tick in ticks"
        :key="tick.label"
        class="absolute bottom-0 -translate-x-1/2 text-[10px] tabular-nums text-muted transition-[left] duration-700 ease-linear"
        :style="{ left: `${tick.left}%` }"
      >
        {{ tick.label }}
      </span>
      <div class="pointer-events-none absolute top-0 bottom-5 z-20 flex w-max -translate-x-1/2 flex-col items-center" style="left: 20%">
        <span class="whitespace-nowrap rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold leading-4 tabular-nums">{{ t('planner.now') }} {{ nowLabel }}</span>
        <span class="w-px flex-1 bg-accent" />
        <span class="absolute bottom-0 left-1/2 size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-accent" />
      </div>
      <p v-if="!placed.length && !planning" class="pointer-events-none absolute inset-x-10 top-10 text-center text-xs text-muted">
        {{ t('planner.windowEmpty') }}
      </p>
      <div class="pointer-events-none absolute inset-y-0 left-0 z-30 w-8 bg-gradient-to-r from-surface to-transparent" />
      <div class="pointer-events-none absolute inset-y-0 right-0 z-30 w-8 bg-gradient-to-l from-surface to-transparent" />
    </div>

    <p v-if="data?.google.error" class="mt-3 text-xs text-muted">
      {{ data.google.error }}
    </p>
    <UiAlert class="mt-3" :message="error" />

    <form v-if="draft" class="mt-4 space-y-3 border-t border-line pt-4" @submit.prevent="save">
      <p v-if="!draft.editable" class="text-xs font-medium text-muted">
        {{ t('planner.google') }}
      </p>
      <UiField :label="t('planner.titleField')">
        <UiInput v-model="draft.title" :disabled="!draft.editable" />
      </UiField>
      <div class="grid grid-cols-2 gap-3">
        <UiField :label="t('planner.start')">
          <UiInput v-model="draft.start" type="time" :disabled="!draft.editable" />
        </UiField>
        <UiField :label="t('planner.end')">
          <UiInput v-model="draft.end" type="time" :disabled="!draft.editable" />
        </UiField>
      </div>
      <UiField :label="t('planner.note')">
        <UiTextarea v-model="draft.note" :rows="2" :disabled="!draft.editable" />
      </UiField>
      <div class="flex flex-wrap gap-2">
        <UiButton v-if="draft.editable" type="submit" :disabled="saving || !draft.title.trim()">
          {{ saving ? t('common.loading') : t('planner.save') }}
        </UiButton>
        <UiButton v-if="draft.editable && draft.id" type="button" variant="danger" :disabled="saving" @click="remove">
          {{ t('planner.remove') }}
        </UiButton>
        <UiButton type="button" variant="ghost" @click="draft = null">
          {{ draft.editable ? t('planner.cancel') : t('planner.close') }}
        </UiButton>
      </div>
    </form>
  </section>
</template>
