import { z } from 'zod'
import { studioTemplates } from '~~/shared/flows'
import { requireBrand } from '../../utils/scope'
import { parseInput } from '../../utils/http'
import { renderVisual } from '../../utils/chat/agentTools'

const schema = z.object({
  template: z.enum(studioTemplates),
  headline: z.string().min(1).max(120),
  body: z.string().max(400).default(''),
  mediaId: z.string().optional(),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = parseInput(schema, await readBody(event))
  return renderVisual(user.id, brand.id, input)
})
