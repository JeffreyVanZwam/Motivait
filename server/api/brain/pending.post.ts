import { requireBrand } from '../../utils/scope'
import { applyBrainPending } from '../../utils/chat/crew'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  return applyBrainPending(user.id, brand.id)
})
