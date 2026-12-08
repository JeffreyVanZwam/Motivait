import { requireUser } from '../../../utils/auth'
import { disconnectGoogle } from '../../../utils/planner/google'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await disconnectGoogle(user.id)
  return { ok: true }
})
