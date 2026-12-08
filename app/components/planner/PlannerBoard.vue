<script setup lang="ts">
import { clockLabel, localDateKey, minutes, type WorkDay } from '~~/shared/planner'

type Block = {
  id: string
  title: string
  note: string
  startsAt: string
  endsAt: string
  source: 'manual' | 'ai' | 'google'
  editable: boolean
}

type AllDay = {
  id: string
  title: string
  startDate: string
  endDate: string
}

type RangeView = {
  hours: WorkDay[]
  blocks: Block[]
  allDay: AllDay[]
  google: { connected: boolean, error: string }
}

type View = 'day' | 'week' | 'month'

type Draft = {
  id: string
  title: string
  note: string
  date: string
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

const { t, locale } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const router = useRouter()
const api = useRequestFetch()
const now = ref(new Date())
const saving = ref(false)
const error = ref('')
const draft = ref<Draft | null>(null)

const view = computed<View>(() => {
  const value = String(route.query.view || '')
  return value === 'week' || value === 'month' ? value : 'day'
})

const anchor = computed(() => parseDay(String(route.query.date || '')) || startOfDay(new Date()))

const period = computed(() => {
  if (view.value === 'week') {
    const start = weekStart(anchor.value)
    return { start, end: addDays(start, 6), days: Array.from({ length: 7 }, (_, index) => addDays(start, index)) }
  }
  if (view.value === 'month') {
    const days = monthDays(anchor.value)
    return { start: days[0] || anchor.value, end: days.at(-1) || anchor.value, days }
  }
  return { start: anchor.value, end: anchor.value, days: [anchor.value] }
})

const fromKey = computed(() => localDateKey(period.value.start))
const toKey = computed(() => localDateKey(period.value.end))

const { data, refresh, error: loadError, status } = await useAsyncData(
  'planner-board',
  () => api<RangeView>(`/api/planner/range?from=${fromKey.value}&to=${toKey.value}`),
  { watch: [fromKey, toKey] },
)

const tabs = computed(() => [
  { id: 'day', label: t('planner.day') },
  { id: 'week', label: t('planner.week') },
  { id: 'month', label: t('planner.month') },
])

const weekdayLabels = computed(() => {
  const start = weekStart(new Date(2024, 0, 7))
  return Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(locale.value, { weekday: 'short' }).format(addDays(start, index)))
})

const grid = computed(() => {
  let start = 8
  let end = 18
  if (view.value !== 'month') {
    for (const date of period.value.days) {
      const hours = data.value?.hours.find(item => item.day === date.getDay())
      if (hours?.enabled) {
        start = Math.min(start, Math.floor(minutes(hours.start) / 60))
        end = Math.max(end, Math.ceil(minutes(hours.end) / 60))
      }
      for (const block of blocksOn(date)) {
        const blockStart = new Date(block.startsAt)
        const blockEnd = new Date(block.endsAt)
        start = Math.min(start, blockStart.getHours())
        const finish = localDateKey(blockEnd) !== localDateKey(blockStart) || blockEnd.getMinutes()
          ? blockEnd.getHours() + 1
          : blockEnd.getHours()
        end = Math.max(end, finish)
      }
    }
  }
  start = Math.max(0, start)
  end = Math.min(24, Math.max(end, start + 6))
  if (end > 24) end = 24
  if (end - start < 6) start = Math.max(0, end - 6)
  return {
    start,
    end,
    hours: Array.from({ length: Math.max(end - start, 1) }, (_, index) => start + index),
  }
})

const periodLabel = computed(() => {
  if (view.value === 'month') return new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric' }).format(anchor.value)
  if (view.value === 'week') {
    const format = new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short' })
    return `${format.format(period.value.start)} – ${format.format(period.value.end)}`
  }
  return new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric', month: 'long' }).format(anchor.value)
})

const loadMessage = computed(() => loadError.value ? errorText(loadError.value) : '')

function startOfDay(date: Date) {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

function addDays(date: Date, amount: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

function parseDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year || 0, (month || 1) - 1, day || 1)
  date.setHours(0, 0, 0, 0)
  if (localDateKey(date) !== value) return null
  return date
}

function weekStart(date: Date) {
  const start = startOfDay(date)
  const first = locale.value.startsWith('en') ? 0 : 1
  start.setDate(start.getDate() - ((start.getDay() - first + 7) % 7))
  return start
}

function monthDays(date: Date) {
  const first = new Date(date.getFullYear(), date.getMonth(), 1)
  const cursor = weekStart(first)
  const days: Date[] = []
  while (days.length < 42) {
    days.push(new Date(cursor))
    cursor.setDate(cursor.getDate() + 1)
    if (days.length >= 28 && cursor.getDay() === weekStart(first).getDay() && cursor.getMonth() !== first.getMonth()) break
  }
  return days
}

function isToday(date: Date) {
  return localDateKey(date) === localDateKey(now.value)
}

function inMonth(date: Date) {
  return date.getMonth() === anchor.value.getMonth()
}

function blocksOn(date: Date) {
  const key = localDateKey(date)
  return (data.value?.blocks || []).filter(block => localDateKey(new Date(block.startsAt)) === key)
}

function allDayOn(date: Date) {
  const key = localDateKey(date)
  return (data.value?.allDay || []).filter(item => key >= item.startDate && key < item.endDate)
}

function tone(block: { id: string, source: string }) {
  if (block.source === 'google') return { bg: '#eef0f3', fg: '#3f3f46' }
  if (block.source === 'ai') return tones[1]
  let index = 0
  for (const char of block.id) index += char.charCodeAt(0)
  return tones[index % tones.length] || tones[0]
}

function workBand(date: Date) {
  const hours = data.value?.hours.find(item => item.day === date.getDay())
  if (!hours?.enabled) return null
  const origin = grid.value.start * 60
  const span = (grid.value.end - grid.value.start) * 60
  const start = Math.max(minutes(hours.start), origin)
  const end = Math.min(minutes(hours.end), grid.value.end * 60)
  if (end <= start) return null
  return { top: ((start - origin) / span) * 100, height: ((end - start) / span) * 100 }
}

function placed(date: Date) {
  const origin = grid.value.start * 60
  const span = (grid.value.end - grid.value.start) * 60
  const rows = blocksOn(date).flatMap((block) => {
    const start = new Date(block.startsAt)
    const end = new Date(block.endsAt)
    const startMin = start.getHours() * 60 + start.getMinutes()
    const endMin = localDateKey(end) === localDateKey(start) ? end.getHours() * 60 + end.getMinutes() : 24 * 60
    const topMin = Math.max(startMin, origin)
    const bottomMin = Math.min(endMin, grid.value.end * 60)
    if (bottomMin <= topMin) return []
    return [{
      block,
      startMs: start.getTime(),
      endMs: end.getTime(),
      top: ((topMin - origin) / span) * 100,
      height: Math.max(((bottomMin - topMin) / span) * 100, 4.5),
    }]
  }).sort((a, b) => a.startMs - b.startMs)
  const laneEnds: number[] = []
  const withLane = rows.map((item) => {
    let lane = laneEnds.findIndex(until => until <= item.startMs)
    if (lane < 0) {
      lane = Math.min(laneEnds.length, 2)
      if (laneEnds.length < 3) laneEnds.push(item.endMs)
      else laneEnds[lane] = Math.max(laneEnds[lane] || 0, item.endMs)
    }
    else laneEnds[lane] = item.endMs
    return { ...item, lane }
  })
  const columns = Math.max(laneEnds.length, 1)
  return withLane.map(item => ({
    ...item.block,
    top: item.top,
    height: item.height,
    left: (item.lane / columns) * 100,
    width: 100 / columns,
    time: clockLabel(new Date(item.block.startsAt)),
  }))
}

function nowOffset() {
  const value = now.value.getHours() * 60 + now.value.getMinutes()
  const origin = grid.value.start * 60
  const span = (grid.value.end - grid.value.start) * 60
  if (value < origin || value > origin + span) return null
  return ((value - origin) / span) * 100
}

function go(next: { view?: View, date?: Date }) {
  void router.push(localePath({
    path: '/planner',
    query: { view: next.view || view.value, date: localDateKey(next.date || anchor.value) },
  }))
}

function move(direction: number) {
  const next = new Date(anchor.value)
  if (view.value === 'month') next.setMonth(next.getMonth() + direction)
  else if (view.value === 'week') next.setDate(next.getDate() + direction * 7)
  else next.setDate(next.getDate() + direction)
  go({ date: next })
}

function chooseView(id: string) {
  if (id === 'day' || id === 'week' || id === 'month') go({ view: id })
}

function slot(minute = 9 * 60) {
  const snapped = Math.max(0, Math.min(minute, 23 * 60))
  const start = `${String(Math.floor(snapped / 60)).padStart(2, '0')}:${String(snapped % 60).padStart(2, '0')}`
  const endMinute = Math.min(snapped + 45, 23 * 60 + 45)
  const endHour = Math.min(Math.floor(endMinute / 60), 23)
  const end = `${String(endHour).padStart(2, '0')}:${String(endMinute % 60).padStart(2, '0')}`
  return { start, end: minutes(end) > minutes(start) ? end : '23:45' }
}

function openNew(date = anchor.value, minute?: number) {
  error.value = ''
  const times = slot(minute)
  draft.value = { id: '', title: '', note: '', date: localDateKey(date), start: times.start, end: times.end, editable: true }
}

function addAt(date: Date, event: MouseEvent) {
  const target = event.currentTarget
  if (!(target instanceof HTMLElement)) return
  const rect = target.getBoundingClientRect()
  if (!rect.height) return
  const ratio = Math.min(Math.max((event.clientY - rect.top) / rect.height, 0), 1)
  const minute = grid.value.start * 60 + ratio * (grid.value.end - grid.value.start) * 60
  openNew(date, Math.round(minute / 15) * 15)
}

function preview(date: Date) {
  const chips = [
    ...allDayOn(date).map(item => ({
      id: item.id,
      label: item.title,
      tone: { bg: '#eef0f3', fg: '#3f3f46' },
      open: () => openAllDay(item, date),
    })),
    ...blocksOn(date).map(block => ({
      id: block.id,
      label: `${clockLabel(new Date(block.startsAt))} ${block.title}`,
      tone: tone(block),
      open: () => openBlock(block),
    })),
  ]
  return { shown: chips.slice(0, 3), extra: Math.max(chips.length - 3, 0) }
}

function openAllDay(item: AllDay, date: Date) {
  error.value = ''
  draft.value = {
    id: item.id,
    title: item.title,
    note: '',
    date: localDateKey(date),
    start: '00:00',
    end: '23:59',
    editable: false,
  }
}

function openBlock(block: Block) {
  error.value = ''
  draft.value = {
    id: block.id,
    title: block.title,
    note: block.note,
    date: localDateKey(new Date(block.startsAt)),
    start: clockLabel(new Date(block.startsAt)),
    end: clockLabel(new Date(block.endsAt)),
    editable: block.editable,
  }
}

function at(date: string, time: string) {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  return new Date(year || 2000, (month || 1) - 1, day || 1, hour || 0, minute || 0, 0, 0).toISOString()
}

async function save() {
  if (!draft.value?.editable || saving.value) return
  saving.value = true
  error.value = ''
  const body = {
    title: draft.value.title,
    note: draft.value.note,
    startsAt: at(draft.value.date, draft.value.start),
    endsAt: at(draft.value.date, draft.value.end),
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
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 20_000)
})
onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <div class="space-y-5">
    <AppPageHead :title="t('planner.title')" :lead="t('planner.pageLead')">
      <template #actions>
        <UiButton type="button" variant="ghost" :to="localePath({ path: '/settings', query: { tab: 'planner' } })">
          {{ t('planner.hoursLink') }}
        </UiButton>
        <UiButton type="button" @click="openNew()">
          {{ t('planner.add') }}
        </UiButton>
      </template>
    </AppPageHead>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <UiTabs :model-value="view" :items="tabs" :label="t('planner.title')" @update:model-value="chooseView" />
      <div class="flex items-center gap-2">
        <button type="button" class="inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface text-sm" :aria-label="t('planner.previous')" @click="move(-1)">
          ‹
        </button>
        <p class="min-w-36 text-center text-sm font-medium capitalize">
          {{ periodLabel }}
        </p>
        <button type="button" class="inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface text-sm" :aria-label="t('planner.next')" @click="move(1)">
          ›
        </button>
        <button type="button" class="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium" @click="go({ date: startOfDay(new Date()) })">
          {{ t('planner.jumpToday') }}
        </button>
      </div>
    </div>

    <p v-if="status === 'pending'" class="text-xs text-muted">
      {{ t('common.loading') }}
    </p>
    <UiAlert :message="loadMessage || data?.google.error || ''" />

    <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section v-if="view === 'month'" class="home-card p-3 sm:p-5">
        <div class="grid grid-cols-7 gap-1">
          <p v-for="label in weekdayLabels" :key="label" class="px-1 py-2 text-center text-[11px] font-medium capitalize text-muted">
            {{ label }}
          </p>
          <div
            v-for="date in period.days"
            :key="localDateKey(date)"
            class="min-h-28 rounded-2xl border border-line p-1.5"
            :class="inMonth(date) ? 'bg-surface' : 'bg-soft/50'"
          >
            <button type="button" class="mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs font-medium" :class="isToday(date) ? 'bg-ink text-surface' : 'text-ink'" @click="go({ view: 'day', date })">
              {{ date.getDate() }}
            </button>
            <button
              v-for="item in preview(date).shown"
              :key="item.id"
              type="button"
              class="mb-1 block w-full truncate rounded-lg px-1.5 py-0.5 text-left text-[10px] font-medium"
              :style="{ background: item.tone?.bg || '#eef0f3', color: item.tone?.fg || '#3f3f46' }"
              @click="item.open()"
            >
              {{ item.label }}
            </button>
            <p v-if="preview(date).extra" class="px-1 text-[10px] text-muted">
              {{ t('planner.more', { count: preview(date).extra }) }}
            </p>
          </div>
        </div>
      </section>

      <section v-else class="home-card overflow-hidden p-3 sm:p-5">
        <div :class="view === 'week' ? 'overflow-x-auto' : ''">
          <div :class="view === 'week' ? 'min-w-[48rem]' : ''">
            <div class="grid" :style="{ gridTemplateColumns: view === 'week' ? '3rem repeat(7, minmax(0, 1fr))' : '3rem minmax(0, 1fr)' }">
              <span />
              <div v-for="date in period.days" :key="localDateKey(date)" class="px-1 pb-2">
                <button type="button" class="block text-left" @click="go({ view: 'day', date })">
                  <span class="block text-[11px] capitalize text-muted">{{ new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date) }}</span>
                  <span class="mt-0.5 inline-flex size-7 items-center justify-center rounded-full text-sm font-medium" :class="isToday(date) ? 'bg-ink text-surface' : ''">{{ date.getDate() }}</span>
                </button>
                <div class="mt-1 space-y-1">
                  <button
                    v-for="item in allDayOn(date)"
                    :key="item.id"
                    type="button"
                    class="block w-full truncate rounded-lg px-1.5 py-0.5 text-left text-[10px] font-medium"
                    :style="{ background: '#eef0f3', color: '#3f3f46' }"
                    @click="openAllDay(item, date)"
                  >
                    {{ item.title }}
                  </button>
                </div>
              </div>
            </div>
            <div class="relative grid" :style="{ gridTemplateColumns: view === 'week' ? '3rem repeat(7, minmax(0, 1fr))' : '3rem minmax(0, 1fr)', height: `${(grid.end - grid.start) * 52}px` }">
              <div class="relative">
                <span
                  v-for="hour in grid.hours"
                  :key="hour"
                  class="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-muted"
                  :style="{ top: `${((hour - grid.start) / (grid.end - grid.start)) * 100}%` }"
                >
                  {{ String(hour).padStart(2, '0') }}:00
                </span>
              </div>
              <div v-for="date in period.days" :key="`${localDateKey(date)}-col`" class="relative border-l border-line">
                <span
                  v-for="hour in grid.hours"
                  :key="hour"
                  class="absolute inset-x-0 border-t border-line/70"
                  :style="{ top: `${((hour - grid.start) / (grid.end - grid.start)) * 100}%` }"
                />
                <span v-if="workBand(date)" class="pointer-events-none absolute inset-x-0 bg-soft/80" :style="{ top: `${workBand(date)?.top}%`, height: `${workBand(date)?.height}%` }" />
                <button type="button" class="absolute inset-0 z-0" :aria-label="t('planner.add')" @click="addAt(date, $event)" />
                <button
                  v-for="block in placed(date)"
                  :key="block.id"
                  type="button"
                  class="absolute z-10 overflow-hidden rounded-xl px-1.5 py-1 text-left"
                  :style="{ top: `${block.top}%`, height: `${block.height}%`, left: `calc(${block.left}% + 2px)`, width: `calc(${block.width}% - 4px)`, background: tone(block).bg, color: tone(block).fg }"
                  @click.stop="openBlock(block)"
                >
                  <span class="block truncate text-[11px] font-semibold leading-4">{{ block.title }}</span>
                  <span class="block truncate text-[10px] leading-3 opacity-70">{{ block.time }}</span>
                </button>
                <span v-if="isToday(date) && nowOffset() !== null" class="pointer-events-none absolute inset-x-0 z-20" :style="{ top: `${nowOffset()}%` }">
                  <span class="absolute inset-x-0 h-px -translate-y-1/2 bg-accent" />
                  <span class="absolute left-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <form v-if="draft" class="home-card space-y-3 p-5" @submit.prevent="save">
        <p v-if="!draft.editable" class="text-xs font-medium text-muted">
          {{ t('planner.google') }}
        </p>
        <UiField :label="t('planner.titleField')">
          <UiInput v-model="draft.title" :disabled="!draft.editable" />
        </UiField>
        <UiField :label="t('planner.date')">
          <UiInput v-model="draft.date" type="date" :disabled="!draft.editable" />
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
          <UiTextarea v-model="draft.note" :rows="3" :disabled="!draft.editable" />
        </UiField>
        <UiAlert :message="error" />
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
    </div>
  </div>
</template>
