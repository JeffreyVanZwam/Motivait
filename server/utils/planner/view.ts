import { dayBounds, localDateKey, workRange } from '~~/shared/planner'
import { readGoogleEvents, readGoogleSpan } from './google'
import { ensureSettings, listBlocks, listBlocksBetween } from './records'

export async function plannerDay(userId: string) {
  const today = new Date()
  const settings = await ensureSettings(userId)
  const hours = settings.hours.find(day => day.day === today.getDay()) || settings.hours[0]
  const range = hours ? workRange(today, hours) : null
  const [blocks, google] = await Promise.all([
    listBlocks(userId, today),
    readGoogleEvents(userId, today),
  ])
  const timed = [
    ...blocks.map(block => ({
      id: block.id,
      title: block.title,
      note: block.note,
      startsAt: block.startsAt,
      endsAt: block.endsAt,
      source: block.source,
      editable: true,
    })),
    ...google.events.filter(event => !event.allDay && event.startsAt && event.endsAt).map(event => ({
      id: `google:${event.id}`,
      title: event.title,
      note: '',
      startsAt: new Date(event.startsAt as string).toISOString(),
      endsAt: new Date(event.endsAt as string).toISOString(),
      source: 'google' as const,
      editable: false,
    })),
  ].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const open = Boolean(range && today.getTime() < range.end.getTime())
  return {
    hours: settings.hours,
    today: hours || null,
    blocks: timed,
    allDay: google.events.filter(event => event.allDay).map(event => ({ id: `google:${event.id}`, title: event.title })),
    google: {
      configured: Boolean(useRuntimeConfig().googleClientId && useRuntimeConfig().googleClientSecret),
      connected: Boolean(settings.googleRefreshEnc),
      email: settings.googleEmail || null,
      error: google.error,
    },
    needsPlan: open && settings.plannedFor !== localDateKey(today),
  }
}

function nextDateKey(key: string) {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(year || 2000, (month || 1) - 1, (day || 1) + 1)
  return localDateKey(date)
}

function slices(startsAt: string, endsAt: string) {
  const pieces: Array<{ startsAt: string, endsAt: string }> = []
  let cursor = new Date(startsAt)
  const end = new Date(endsAt)
  while (cursor < end && pieces.length < 7) {
    const boundary = dayBounds(cursor).end
    const sliceEnd = boundary < end ? boundary : end
    if (sliceEnd > cursor) pieces.push({ startsAt: cursor.toISOString(), endsAt: sliceEnd.toISOString() })
    cursor = sliceEnd
  }
  return pieces
}

export async function plannerRange(userId: string, from: Date, to: Date) {
  const settings = await ensureSettings(userId)
  const [stored, google] = await Promise.all([
    listBlocksBetween(userId, from, to),
    readGoogleSpan(userId, dayBounds(from).start, dayBounds(to).end),
  ])
  const blocks = [
    ...stored.map(block => ({
      id: block.id,
      title: block.title,
      note: block.note,
      startsAt: block.startsAt,
      endsAt: block.endsAt,
      source: block.source,
      editable: true,
    })),
    ...google.events.filter(event => !event.allDay && event.startsAt && event.endsAt).flatMap((event) => {
      return slices(event.startsAt as string, event.endsAt as string).map((piece, index) => ({
        id: index ? `google:${event.id}:${index}` : `google:${event.id}`,
        title: event.title,
        note: '',
        startsAt: piece.startsAt,
        endsAt: piece.endsAt,
        source: 'google' as const,
        editable: false,
      }))
    }),
  ].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  return {
    hours: settings.hours,
    blocks,
    allDay: google.events.filter(event => event.allDay && event.startDate).map(event => ({
      id: `google:${event.id}`,
      title: event.title,
      startDate: event.startDate as string,
      endDate: event.endDate || nextDateKey(event.startDate as string),
    })),
    google: {
      connected: Boolean(settings.googleRefreshEnc),
      error: google.error,
    },
  }
}
