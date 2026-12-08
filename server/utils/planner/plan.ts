import { clockLabel, localDateKey, minutes, workRange, type WorkDay } from '~~/shared/planner'
import { completeText, parseJsonBlock } from '../complete'
import { readGoogleEvents, type GoogleEvent } from './google'
import { clearAiBlocks, createBlock, ensureSettings, listBlocks, markPlanned, type StoredBlock } from './records'
import { plannerTodos } from './todos'

type DraftBlock = { title: string, start: string, end: string, note?: string }

function atMinutes(day: Date, total: number) {
  const next = new Date(day)
  next.setHours(0, 0, 0, 0)
  next.setMinutes(total)
  return next
}

function overlaps(start: number, end: number, busy: Array<{ start: number, end: number }>) {
  return busy.some(slot => start < slot.end && end > slot.start)
}

export async function planDay(userId: string, locale: string, force = false) {
  const settings = await ensureSettings(userId)
  const today = new Date()
  const key = localDateKey(today)
  if (!force && settings.plannedFor === key) return
  const hours = workRange(today, settings.hours.find(day => day.day === today.getDay()) || settings.hours[0] as WorkDay)
  if (!hours || today.getTime() >= hours.end.getTime()) {
    await markPlanned(userId, key)
    return
  }
  const windowStart = new Date(Math.max(hours.start.getTime(), today.getTime() + 10 * 60 * 1000))
  if (windowStart.getTime() >= hours.end.getTime() - 20 * 60 * 1000) {
    await markPlanned(userId, key)
    return
  }
  const [stored, google, work] = await Promise.all([
    listBlocks(userId, today),
    readGoogleEvents(userId, today),
    plannerTodos(userId),
  ])
  const manual = stored.filter(block => block.source === 'manual')
  const drafts = await propose(locale, windowStart, hours.end, manual, google.events, work.todos, work.progress)
  const busy = [
    ...manual.map(block => ({ start: Date.parse(block.startsAt), end: Date.parse(block.endsAt) })),
    ...google.events.filter(event => event.startsAt && event.endsAt).map(event => ({ start: Date.parse(event.startsAt as string), end: Date.parse(event.endsAt as string) })),
  ]
  const accepted: Array<{ title: string, note: string, startsAt: Date, endsAt: Date }> = []
  for (const block of drafts) {
    if (!/^\d{2}:\d{2}$/.test(block.start) || !/^\d{2}:\d{2}$/.test(block.end)) continue
    const startsAt = atMinutes(today, minutes(block.start))
    const endsAt = atMinutes(today, minutes(block.end))
    const length = endsAt.getTime() - startsAt.getTime()
    if (length < 20 * 60 * 1000 || length > 90 * 60 * 1000) continue
    if (startsAt < windowStart || endsAt > hours.end) continue
    const slot = { start: startsAt.getTime(), end: endsAt.getTime() }
    if (overlaps(slot.start, slot.end, [...busy, ...accepted.map(item => ({ start: item.startsAt.getTime(), end: item.endsAt.getTime() }))])) continue
    accepted.push({
      title: block.title.replace(/\s+/g, ' ').trim().slice(0, 120),
      note: String(block.note || '').replace(/\s+/g, ' ').trim().slice(0, 500),
      startsAt,
      endsAt,
    })
    if (accepted.length >= 5) break
  }
  await clearAiBlocks(userId, today)
  for (const block of accepted) {
    await createBlock(userId, { ...block, source: 'ai' })
  }
  await markPlanned(userId, key)
}

async function propose(locale: string, start: Date, end: Date, manual: StoredBlock[], events: GoogleEvent[], todos: Array<{ title: string, kind: string }>, progress: string) {
  if (!todos.length) return []
  const busy = [
    ...manual.map(block => `${clockLabel(new Date(block.startsAt))}–${clockLabel(new Date(block.endsAt))} ${block.title}`),
    ...events.filter(event => !event.allDay && event.startsAt && event.endsAt).map(event => `${clockLabel(new Date(event.startsAt as string))}–${clockLabel(new Date(event.endsAt as string))} ${event.title}`),
    ...events.filter(event => event.allDay).map(event => `hele dag ${event.title}`),
  ]
  const language = locale.startsWith('en') ? 'English' : 'Nederlands'
  const system = 'Je plant focusblokken in een werkdag. Antwoord alleen met JSON {"blocks":[{"title":"","start":"HH:MM","end":"HH:MM","note":""}]}.'
  const prompt = [
    `Taal van de titels: ${language}.`,
    `Vrij vanaf ${clockLabel(start)} tot ${clockLabel(end)}.`,
    `Bezet: ${busy.length ? busy.join('; ') : 'niets'}.`,
    `Voortgang: ${progress}`,
    `Open taken: ${todos.map(todo => `${todo.kind}: ${todo.title}`).join('; ')}`,
    'Plan hoogstens vijf blokken van 25 tot 75 minuten die bij deze taken passen. Niet overlappen, niet buiten het vrije venster, minstens 10 minuten ertussen. Verzin geen andere afspraken. Zonder taken: {"blocks":[]}.',
  ].join('\n')
  const text = await completeText(system, prompt)
  const parsed = parseJsonBlock<{ blocks?: DraftBlock[] }>(text)
  return Array.isArray(parsed.blocks) ? parsed.blocks.filter(block => block && block.title && block.start && block.end) : []
}
