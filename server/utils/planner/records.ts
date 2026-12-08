import { dayBounds, localDateKey, parseWorkWeek, type WorkDay } from '~~/shared/planner'
import { createRecord, filterOf, firstRecord, listRecords, removeFiltered, removeRecord, updateRecord } from '../pb'

export type PlannerSettings = {
  id: string
  hours: WorkDay[]
  plannedFor: string
  googleRefreshEnc: string
  googleEmail: string
  googleCalendarId: string
}

export type StoredBlock = {
  id: string
  title: string
  note: string
  startsAt: string
  endsAt: string
  source: 'manual' | 'ai'
}

function mapSettings(record: { id: string, hours?: unknown, plannedFor?: string, googleRefreshEnc?: string, googleEmail?: string, googleCalendarId?: string }): PlannerSettings {
  return {
    id: record.id,
    hours: parseWorkWeek(record.hours),
    plannedFor: String(record.plannedFor || ''),
    googleRefreshEnc: String(record.googleRefreshEnc || ''),
    googleEmail: String(record.googleEmail || ''),
    googleCalendarId: String(record.googleCalendarId || ''),
  }
}

export async function readSettings(userId: string) {
  const row = await firstRecord('planner_settings', await filterOf('user = {:user}', { user: userId }))
  if (!row) return null
  return mapSettings(row)
}

export async function ensureSettings(userId: string) {
  const existing = await readSettings(userId)
  if (existing) return existing
  const row = await createRecord('planner_settings', {
    user: userId,
    hours: parseWorkWeek(null),
    plannedFor: '',
    googleRefreshEnc: '',
    googleEmail: '',
    googleCalendarId: 'primary',
  })
  return mapSettings(row)
}

export async function saveHours(userId: string, hours: WorkDay[]) {
  const settings = await ensureSettings(userId)
  await updateRecord('planner_settings', settings.id, { hours })
  return { ...settings, hours }
}

export async function saveGoogle(userId: string, patch: { refreshEnc?: string, email?: string, calendarId?: string }) {
  const settings = await ensureSettings(userId)
  const data: Record<string, string> = {}
  if (patch.refreshEnc !== undefined) data.googleRefreshEnc = patch.refreshEnc
  if (patch.email !== undefined) data.googleEmail = patch.email
  if (patch.calendarId !== undefined) data.googleCalendarId = patch.calendarId
  await updateRecord('planner_settings', settings.id, data)
  return readSettings(userId)
}

export async function markPlanned(userId: string, day = localDateKey()) {
  const settings = await ensureSettings(userId)
  await updateRecord('planner_settings', settings.id, { plannedFor: day })
}

function mapBlock(record: { id: string, title?: string, note?: string, startsAt?: string, endsAt?: string, source?: string }): StoredBlock {
  return {
    id: record.id,
    title: String(record.title || ''),
    note: String(record.note || ''),
    startsAt: new Date(String(record.startsAt || '')).toISOString(),
    endsAt: new Date(String(record.endsAt || '')).toISOString(),
    source: record.source === 'ai' ? 'ai' : 'manual',
  }
}

export async function listBlocksBetween(userId: string, from: Date, to: Date) {
  const start = dayBounds(from).start
  const end = dayBounds(to).end
  const queryFrom = new Date(start)
  queryFrom.setDate(queryFrom.getDate() - 1)
  const rows = await listRecords('planner_blocks', {
    filter: await filterOf('user = {:user} && startsAt >= {:from} && startsAt < {:to}', {
      user: userId,
      from: queryFrom.toISOString(),
      to: end.toISOString(),
    }),
    sort: 'startsAt',
  })
  return rows.map(mapBlock).filter(block => Date.parse(block.endsAt) > start.getTime() && Date.parse(block.startsAt) < end.getTime())
}

export async function listBlocks(userId: string, day = new Date()) {
  return listBlocksBetween(userId, day, day)
}

export async function createBlock(userId: string, input: { title: string, note: string, startsAt: Date, endsAt: Date, source: 'manual' | 'ai' }) {
  const row = await createRecord('planner_blocks', {
    user: userId,
    title: input.title,
    note: input.note,
    startsAt: input.startsAt.toISOString(),
    endsAt: input.endsAt.toISOString(),
    source: input.source,
  })
  return mapBlock(row)
}

export async function findOwnedBlock(userId: string, id: string) {
  const rows = await listRecords('planner_blocks', {
    filter: await filterOf('id = {:id} && user = {:user}', { id, user: userId }),
  })
  const row = rows[0]
  return row ? mapBlock(row) : null
}

export async function updateBlock(userId: string, id: string, input: { title: string, note: string, startsAt: Date, endsAt: Date }) {
  const existing = await findOwnedBlock(userId, id)
  if (!existing) return null
  await updateRecord('planner_blocks', id, {
    title: input.title,
    note: input.note,
    startsAt: input.startsAt.toISOString(),
    endsAt: input.endsAt.toISOString(),
    source: 'manual',
  })
  return findOwnedBlock(userId, id)
}

export async function deleteBlock(userId: string, id: string) {
  const existing = await findOwnedBlock(userId, id)
  if (!existing) return false
  await removeRecord('planner_blocks', id)
  return true
}

export async function clearAiBlocks(userId: string, day = new Date()) {
  const blocks = await listBlocks(userId, day)
  const ids = blocks.filter(block => block.source === 'ai').map(block => block.id)
  if (!ids.length) return
  await removeFiltered('planner_blocks', await filterOf('user = {:user} && source = "ai" && startsAt >= {:from} && startsAt < {:to}', {
    user: userId,
    from: dayBounds(day).start.toISOString(),
    to: dayBounds(day).end.toISOString(),
  }))
}
