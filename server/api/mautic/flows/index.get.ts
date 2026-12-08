import { requireBrand } from '../../../utils/scope'
import { listFlows } from '../../../utils/mautic/flows'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const conversation = String(getQuery(event).conversation || '')
  return listFlows(user.id, brand.id, conversation || undefined)
})
