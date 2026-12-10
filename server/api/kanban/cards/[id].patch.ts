import { kanbanBoardSchema } from '~~/shared/kanban'
import { apiError } from '../../../utils/http'
import { readCardPatch } from '../../../utils/kanban/input'
import { patchCard } from '../../../utils/kanban/records'
import { requireBrand } from '../../../utils/scope'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id') || ''
  if (!id) apiError(400, 'Kaart niet gevonden')
  const input = readCardPatch(await readBody(event))
  return kanbanBoardSchema.parse(await patchCard(user.id, brand.id, id, input))
})
