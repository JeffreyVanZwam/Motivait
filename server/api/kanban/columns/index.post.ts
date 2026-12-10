import { kanbanBoardSchema } from '~~/shared/kanban'
import { readColumnCreate } from '../../../utils/kanban/input'
import { createColumn } from '../../../utils/kanban/records'
import { requireBrand } from '../../../utils/scope'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = readColumnCreate(await readBody(event))
  return kanbanBoardSchema.parse(await createColumn(user.id, brand.id, input.title))
})
