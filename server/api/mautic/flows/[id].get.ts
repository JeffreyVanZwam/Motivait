import { requireBrand } from '../../../utils/scope'
import { apiError } from '../../../utils/http'
import { findFlow } from '../../../utils/mautic/flows'
import { getBrand } from '../../../utils/brand'
import { emailWithOwnedMedia, renderMailHtml } from '../../../utils/mautic/html'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Flow ontbreekt')
  const flow = await findFlow(id, user.id, brand.id)
  if (!flow) apiError(404, 'Flow niet gevonden')
  const view = await getBrand(user.id)
  const appUrl = useRuntimeConfig().public.appUrl || 'http://localhost:3000'
  const sample = getQuery(event).sample === '1'
  const emails = await Promise.all(flow.spec.emails.map(async email => ({
    ...email,
    html: renderMailHtml({
      email: await emailWithOwnedMedia(user.id, brand.id, email),
      color: view?.color || '#1F6B4A',
      logoUrl: null,
      appUrl,
      sample,
    }),
  })))
  return { ...flow, emails }
})
