import { requireBrand } from '../../../utils/scope'
import { mauticFetch } from '../../../utils/mautic/client'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const data = await mauticFetch(user.id, brand.id, 'emails?limit=40&orderBy=id&orderByDir=DESC')
  const emails = data.emails && typeof data.emails === 'object'
    ? Object.values(data.emails as Record<string, { id?: number, name?: string, subject?: string }>)
    : []
  return emails.map(email => ({ id: email.id, name: email.name, subject: email.subject }))
})
