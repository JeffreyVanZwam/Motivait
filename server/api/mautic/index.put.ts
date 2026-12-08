import { z } from 'zod'
import { requireBrand } from '../../utils/scope'
import { parseInput } from '../../utils/http'
import { saveMautic } from '../../utils/mautic/client'

const schema = z.object({
  baseUrl: z.string().url(),
  authMode: z.enum(['basic', 'oauth2']),
  username: z.string().max(200).optional(),
  password: z.string().max(200).optional(),
  clientId: z.string().max(300).optional(),
  clientSecret: z.string().max(300).optional(),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = parseInput(schema, await readBody(event))
  await saveMautic(user.id, brand.id, input)
  return { ok: true }
})
