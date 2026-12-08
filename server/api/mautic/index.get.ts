import { requireBrand } from '../../utils/scope'
import { findMautic } from '../../utils/mautic/client'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const row = await findMautic(user.id, brand.id)
  if (!row) return null
  return {
    baseUrl: row.baseUrl,
    authMode: row.authMode,
    username: row.username,
    clientId: row.clientId,
    hasPassword: Boolean(row.passwordEnc),
    hasSecret: Boolean(row.clientSecretEnc),
  }
})
