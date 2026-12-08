import { requireBrand } from '../../../../utils/scope'
import { apiError } from '../../../../utils/http'
import { findFlow, publishFlow } from '../../../../utils/mautic/flows'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Flow ontbreekt')
  const flow = await findFlow(id, user.id, brand.id)
  if (!flow) apiError(404, 'Flow niet gevonden')
  await publishFlow(user.id, brand.id, flow)
  return { ok: true }
})
