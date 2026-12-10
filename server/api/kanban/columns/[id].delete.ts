import { kanbanBoardSchema } from '~~/shared/kanban'
import { apiError } from '../../../utils/http'
import { deleteColumn } from '../../../utils/kanban/records'
import { requireBrand } from '../../../utils/scope'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id') || ''
  if (!id) apiError(400, 'Kolom niet gevonden')
  return kanbanBoardSchema.parse(await deleteColumn(user.id, brand.id, id))
})
