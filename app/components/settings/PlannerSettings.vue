<script setup lang="ts">
import { parseWorkWeek, type WorkDay } from '~~/shared/planner'

type PlannerSettingsView = {
  hours: WorkDay[]
  google: { configured: boolean, connected: boolean, email: string | null, redirect: string }
}

const { t, locale } = useI18n()
const route = useRoute()
const api = useRequestFetch()
const hours = ref<WorkDay[]>([])
const google = ref<PlannerSettingsView['google']>({ configured: false, connected: false, email: null, redirect: '' })
const saving = ref(false)
const busy = ref(false)
const error = ref('')
const message = ref('')

const loaded = await api<PlannerSettingsView>('/api/planner')
hours.value = parseWorkWeek(loaded.hours)
google.value = loaded.google

const notice = computed(() => {
  const flag = String(route.query.google || '')
  if (flag === 'connected') return t('planner.googleConnected')
  if (flag === 'denied') return t('planner.googleDenied')
  if (flag === 'failed') return t('planner.googleFailed')
  if (flag === 'state') return t('planner.googleState')
  return ''
})

function dayName(day: number) {
  return new Intl.DateTimeFormat(locale.value, { weekday: 'long' }).format(new Date(2024, 0, 7 + day))
}

async function saveHours() {
  saving.value = true
  error.value = ''
  message.value = ''
  try {
    const saved = await api<{ hours: WorkDay[] }>('/api/planner/hours', { method: 'PUT', body: { hours: hours.value } })
    hours.value = parseWorkWeek(saved.hours)
    message.value = t('planner.saved')
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  finally {
    saving.value = false
  }
}

async function disconnect() {
  busy.value = true
  error.value = ''
  try {
    await api('/api/planner/google', { method: 'DELETE' })
    google.value = { ...google.value, connected: false, email: null }
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <UiAlert :message="error" />
    <p v-if="notice" class="text-sm text-accent">
      {{ notice }}
    </p>
    <UiCard>
      <h2 class="font-display text-2xl font-semibold tracking-tight">
        {{ t('planner.hours') }}
      </h2>
      <p class="mt-1 text-sm text-muted">
        {{ t('planner.hoursLead') }}
      </p>
      <div class="mt-4 divide-y divide-line">
        <div v-for="day in hours" :key="day.day" class="flex flex-wrap items-center gap-3 py-3">
          <button
            type="button"
            class="relative h-6 w-11 shrink-0 rounded-full transition"
            :class="day.enabled ? 'bg-ink' : 'bg-line'"
            :aria-pressed="day.enabled"
            :aria-label="dayName(day.day)"
            @click="day.enabled = !day.enabled"
          >
            <span class="absolute top-0.5 size-5 rounded-full bg-surface transition" :class="day.enabled ? 'left-5' : 'left-0.5'" />
          </button>
          <span class="w-28 text-sm font-medium capitalize">{{ dayName(day.day) }}</span>
          <input v-model="day.start" type="time" class="rounded-xl border border-line bg-surface px-3 py-2 text-sm" :disabled="!day.enabled">
          <span class="text-sm text-muted">–</span>
          <input v-model="day.end" type="time" class="rounded-xl border border-line bg-surface px-3 py-2 text-sm" :disabled="!day.enabled">
        </div>
      </div>
      <div class="mt-2 flex items-center gap-3">
        <UiButton type="button" :disabled="saving" @click="saveHours">
          {{ saving ? t('common.loading') : t('planner.saveHours') }}
        </UiButton>
        <p v-if="message" class="text-sm text-accent">
          {{ message }}
        </p>
      </div>
    </UiCard>

    <UiCard>
      <h2 class="font-display text-2xl font-semibold tracking-tight">
        {{ t('planner.calendar') }}
      </h2>
      <p class="mt-1 max-w-2xl text-sm text-muted">
        {{ t('planner.calendarLead') }}
      </p>
      <p v-if="!google.configured" class="mt-4 text-sm text-muted">
        {{ t('planner.missingKeys', { url: google.redirect }) }}
      </p>
      <div v-else class="mt-4 flex flex-wrap items-center gap-3">
        <a
          v-if="!google.connected"
          class="inline-flex min-h-10 items-center rounded-full bg-cta px-4 text-sm font-medium text-cta-ink"
          :href="`/api/planner/google/start?locale=${locale}`"
        >
          {{ t('planner.connect') }}
        </a>
        <template v-else>
          <p class="text-sm">
            {{ t('planner.connected', { email: google.email || t('planner.calendar') }) }}
          </p>
          <UiButton type="button" variant="ghost" :disabled="busy" @click="disconnect">
            {{ t('planner.disconnect') }}
          </UiButton>
        </template>
      </div>
    </UiCard>
  </div>
</template>
