import { z } from 'zod'
import { requireBrand } from '../../../utils/scope'
import { apiError, parseInput } from '../../../utils/http'
import { findAgent, linkSkill } from '../../../utils/agents/records'

const schema = z.object({
  skillSlug: z.string().optional(),
  skillId: z.string().optional(),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Agent ontbreekt')
  const agent = await findAgent(id, user.id, brand.id)
  if (!agent) apiError(404, 'Agent niet gevonden')
  const input = parseInput(schema, await readBody(event))
  if (!input.skillSlug && !input.skillId) apiError(400, 'Skill ontbreekt')
  return linkSkill({ userId: user.id, brandId: brand.id, agentId: agent.id, skillSlug: input.skillSlug, skillId: input.skillId })
})
