import { requireUser } from '../../../utils/auth'
import { apiError } from '../../../utils/http'
import { readBlockInput } from '../../../utils/planner/input'
import { updateBlock } from '../../../utils/planner/records'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id') || ''
  const input = readBlockInput(await readBody(event))
  const block = await updateBlock(user.id, id, input)
  if (!block) apiError(404, 'Blok niet gevonden')
  return block
})
