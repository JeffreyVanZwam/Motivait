import { kanbanBoardSchema } from '~~/shared/kanban'
import { apiError } from '../../../utils/http'
import { readColumnPatch } from '../../../utils/kanban/input'
import { patchColumn } from '../../../utils/kanban/records'
import { requireBrand } from '../../../utils/scope'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id') || ''
  if (!id) apiError(400, 'Kolom niet gevonden')
  const input = readColumnPatch(await readBody(event))
  return kanbanBoardSchema.parse(await patchColumn(user.id, brand.id, id, input))
})
