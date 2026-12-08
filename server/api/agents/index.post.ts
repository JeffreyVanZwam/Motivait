import { z } from 'zod'
import { slugify } from '~~/shared/agents'
import { requireBrand } from '../../utils/scope'
import { parseInput } from '../../utils/http'
import { avatarFor } from '../../utils/agents/seed'
import { createAgent } from '../../utils/agents/records'

const schema = z.object({
  name: z.string().min(1).max(80),
  role: z.string().max(200).default(''),
  systemPrompt: z.string().min(1).max(8000),
  module: z.enum(['strategy', 'social', 'seo', 'outreach', '']).default(''),
  color: z.string().max(20).optional(),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = parseInput(schema, await readBody(event))
  const color = input.color || '#3D5A80'
  const avatarId = await avatarFor(user.id, brand.id, input.name, color)
  return createAgent({
    userId: user.id,
    brandId: brand.id,
    slug: slugify(input.name),
    name: input.name,
    role: input.role,
    systemPrompt: input.systemPrompt,
    avatarId,
    color,
    kind: 'specialist',
    module: input.module,
  })
})
