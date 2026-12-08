import { requireBrand } from '../../../../utils/scope'
import { apiError } from '../../../../utils/http'
import { pushFlow } from '../../../../utils/chat/agentTools'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Flow ontbreekt')
  return pushFlow(user.id, brand.id, id)
})
