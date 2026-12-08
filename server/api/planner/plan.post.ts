import { z } from 'zod'
import { requireUser } from '../../utils/auth'
import { parseInput } from '../../utils/http'
import { planDay } from '../../utils/planner/plan'
import { plannerDay } from '../../utils/planner/view'

const schema = z.object({
  locale: z.string().max(8).optional(),
  force: z.boolean().optional(),
})

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const input = parseInput(schema, await readBody(event).catch(() => ({})))
  await planDay(user.id, input.locale || 'nl', input.force === true)
  return plannerDay(user.id)
})
