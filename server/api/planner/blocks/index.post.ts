import { requireUser } from '../../../utils/auth'
import { readBlockInput } from '../../../utils/planner/input'
import { createBlock } from '../../../utils/planner/records'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const input = readBlockInput(await readBody(event))
  return createBlock(user.id, { ...input, source: 'manual' })
})
