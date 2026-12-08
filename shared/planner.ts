export type WorkDay = {
  day: number
  enabled: boolean
  start: string
  end: string
}

export const plannerWindowMs = 5 * 60 * 60 * 1000
export const plannerPastRatio = 0.2

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/

export function defaultWorkWeek(): WorkDay[] {
  return [0, 1, 2, 3, 4, 5, 6].map(day => ({
    day,
    enabled: day >= 1 && day <= 5,
    start: '09:00',
    end: day >= 1 && day <= 5 ? '17:30' : '13:00',
  }))
}

export function parseWorkWeek(value: unknown): WorkDay[] {
  const fallback = defaultWorkWeek()
  if (!Array.isArray(value)) return fallback
  return fallback.map((day) => {
    const row = value.find(item => item && typeof item === 'object' && Number((item as WorkDay).day) === day.day) as Partial<WorkDay> | undefined
    const start = typeof row?.start === 'string' && timePattern.test(row.start) ? row.start : day.start
    const end = typeof row?.end === 'string' && timePattern.test(row.end) ? row.end : day.end
    return {
      day: day.day,
      enabled: row?.enabled === true,
      start,
      end: minutes(end) > minutes(start) ? end : day.end,
    }
  })
}

export function minutes(value: string) {
  const [hour, minute] = value.split(':').map(Number)
  return (hour || 0) * 60 + (minute || 0)
}

export function localDateKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function dayBounds(date = new Date()) {
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return { start, end }
}

export function workRange(date: Date, day: WorkDay) {
  if (!day.enabled) return null
  const start = new Date(date)
  const [startHour, startMinute] = day.start.split(':').map(Number)
  start.setHours(startHour || 0, startMinute || 0, 0, 0)
  const end = new Date(date)
  const [endHour, endMinute] = day.end.split(':').map(Number)
  end.setHours(endHour || 0, endMinute || 0, 0, 0)
  if (end.getTime() <= start.getTime()) return null
  return { start, end }
}

export function plannerWindow(now: Date) {
  const start = now.getTime() - plannerWindowMs * plannerPastRatio
  const end = now.getTime() + plannerWindowMs * (1 - plannerPastRatio)
  return { start, end }
}

export function clockLabel(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
