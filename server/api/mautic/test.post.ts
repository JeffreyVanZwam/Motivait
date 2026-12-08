import { requireBrand } from '../../utils/scope'
import { mauticFetch } from '../../utils/mautic/client'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  await mauticFetch(user.id, brand.id, 'segments?limit=1')
  return { ok: true }
})
