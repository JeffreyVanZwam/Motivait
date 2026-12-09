import { z } from 'zod'
import { chatModules } from '~~/shared/platforms'
import { requireBrand } from '../../utils/scope'
import { listConversations, searchConversations } from '../../utils/store'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const query = z.object({
    module: z.enum(chatModules).optional(),
    q: z.string().max(200).optional(),
  }).parse(getQuery(event))
  if (query.q?.trim()) return searchConversations(user.id, brand.id, query.q, query.module)
  return listConversations(user.id, brand.id, query.module)
})
