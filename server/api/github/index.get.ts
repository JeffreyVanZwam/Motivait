import { githubStatus } from '../../utils/github/client'
import { requireBrand } from '../../utils/scope'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  return githubStatus(user.id, brand.id)
})
