import { z } from 'zod'
import { isToolId, slugify } from '~~/shared/agents'
import { requireBrand } from '../../utils/scope'
import { parseInput } from '../../utils/http'
import { createSkill } from '../../utils/agents/records'

const schema = z.object({
  name: z.string().min(1).max(140),
  description: z.string().max(500).default(''),
  instructions: z.string().min(1).max(20000),
  toolIds: z.array(z.string()).default([]),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = parseInput(schema, await readBody(event))
  return createSkill({
    userId: user.id,
    brandId: brand.id,
    slug: slugify(input.name),
    name: input.name,
    description: input.description,
    instructions: input.instructions,
    toolIds: input.toolIds.filter(isToolId),
    source: 'agent',
    origin: null,
  })
})
