import { kanbanBoardSchema } from '~~/shared/kanban'
import { readCardCreate } from '../../../utils/kanban/input'
import { createCard } from '../../../utils/kanban/records'
import { requireBrand } from '../../../utils/scope'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = readCardCreate(await readBody(event))
  return kanbanBoardSchema.parse(await createCard(user.id, brand.id, input))
})
