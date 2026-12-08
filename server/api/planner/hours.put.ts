import { parseWorkWeek } from '~~/shared/planner'
import { requireUser } from '../../utils/auth'
import { saveHours } from '../../utils/planner/records'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody(event)
  const hours = parseWorkWeek(body && typeof body === 'object' && 'hours' in body ? body.hours : body)
  await saveHours(user.id, hours)
  return { hours }
})
