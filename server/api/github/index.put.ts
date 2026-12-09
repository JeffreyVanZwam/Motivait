import { z } from 'zod'
import { saveGithubToken } from '../../utils/github/client'
import { parseInput } from '../../utils/http'
import { requireBrand } from '../../utils/scope'

const schema = z.object({
  token: z.string().trim().min(20).max(500).regex(/^\S+$/),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = parseInput(schema, await readBody(event))
  return saveGithubToken(user.id, brand.id, input.token)
})
