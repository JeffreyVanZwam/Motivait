import { z } from 'zod'
import { localDateKey } from '~~/shared/planner'
import { apiError, parseInput } from '../http'

const schema = z.object({
  title: z.string().trim().min(1).max(120),
  note: z.string().trim().max(500).optional(),
  startsAt: z.string().min(10).max(40),
  endsAt: z.string().min(10).max(40),
})

export function readBlockInput(data: unknown) {
  const input = parseInput(schema, data)
  const startsAt = new Date(input.startsAt)
  const endsAt = new Date(input.endsAt)
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    apiError(400, 'Kies een begin en een einde')
  }
  if (endsAt.getTime() - startsAt.getTime() > 12 * 60 * 60 * 1000) apiError(400, 'Een blok duurt hoogstens 12 uur')
  if (localDateKey(startsAt) !== localDateKey(endsAt)) apiError(400, 'Een blok blijft binnen één dag')
  const past = new Date()
  past.setFullYear(past.getFullYear() - 2)
  const horizon = new Date()
  horizon.setFullYear(horizon.getFullYear() + 2)
  if (startsAt < past || startsAt > horizon) apiError(400, 'Kies een datum binnen twee jaar')
  return { title: input.title, note: input.note || '', startsAt, endsAt }
}
