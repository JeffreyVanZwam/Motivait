import { disconnectGithub } from '../../utils/github/client'
import { requireBrand } from '../../utils/scope'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  await disconnectGithub(user.id, brand.id)
  return { connected: false }
})
