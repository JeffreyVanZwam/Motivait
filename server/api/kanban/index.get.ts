import { kanbanBoardSchema } from '~~/shared/kanban'
import { ensureBoard } from '../../utils/kanban/records'
import { requireBrand } from '../../utils/scope'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  return kanbanBoardSchema.parse(await ensureBoard(user.id, brand.id))
})
