import { z } from 'zod'
import { localDateKey } from '~~/shared/planner'
import { requireUser } from '../../utils/auth'
import { apiError, parseInput } from '../../utils/http'
import { plannerRange } from '../../utils/planner/view'

const schema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

function parseDay(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year || 0, (month || 1) - 1, day || 1)
  if (localDateKey(date) !== value) return null
  return date
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const query = getQuery(event)
  const input = parseInput(schema, {
    from: Array.isArray(query.from) ? query.from[0] : query.from,
    to: Array.isArray(query.to) ? query.to[0] : query.to,
  })
  const from = parseDay(input.from)
  const to = parseDay(input.to)
  if (!from || !to) apiError(400, 'Kies een geldige periode')
  const span = Math.round((to.getTime() - from.getTime()) / 86_400_000)
  if (span < 0 || span > 41) apiError(400, 'Kies een periode van hoogstens zes weken')
  return plannerRange(user.id, from, to)
})
