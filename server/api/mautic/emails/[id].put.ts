import { z } from 'zod'
import { requireBrand } from '../../../utils/scope'
import { apiError, parseInput } from '../../../utils/http'
import { mauticFetch } from '../../../utils/mautic/client'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Mail ontbreekt')
  const input = parseInput(z.object({ subject: z.string().min(1).max(180), preheader: z.string().max(180).optional() }), await readBody(event))
  await mauticFetch(user.id, brand.id, `emails/${id}/edit`, {
    method: 'PUT',
    body: JSON.stringify({ subject: input.subject, preheader: input.preheader || '' }),
  })
  return { ok: true }
})
