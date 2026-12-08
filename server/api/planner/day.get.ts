import { requireUser } from '../../utils/auth'
import { plannerDay } from '../../utils/planner/view'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  return plannerDay(user.id)
})
