import { requireUser } from '../../../utils/auth'
import { apiError } from '../../../utils/http'
import { deleteBlock } from '../../../utils/planner/records'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id') || ''
  const removed = await deleteBlock(user.id, id)
  if (!removed) apiError(404, 'Blok niet gevonden')
  return { ok: true }
})
