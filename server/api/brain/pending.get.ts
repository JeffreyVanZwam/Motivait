import { requireBrand } from '../../utils/scope'
import { readBrainPending } from '../../utils/chat/crew'

export default defineEventHandler(async (event) => {
  const { brand } = await requireBrand(event)
  return { pending: await readBrainPending(brand.id) }
})
