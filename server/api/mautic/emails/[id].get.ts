import { requireBrand } from '../../../utils/scope'
import { apiError } from '../../../utils/http'
import { mauticFetch } from '../../../utils/mautic/client'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Mail ontbreekt')
  const data = await mauticFetch(user.id, brand.id, `emails/${id}`)
  const email = data.email && typeof data.email === 'object' ? data.email as { subject?: string, preheader?: string, customHtml?: string } : {}
  return {
    subject: email.subject || '',
    preheader: email.preheader || '',
    html: String(email.customHtml || '').replace(/<script[\s\S]*?<\/script>/gi, ''),
  }
})
