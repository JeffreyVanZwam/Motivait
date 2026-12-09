import { z } from 'zod'
import { isToolId } from '~~/shared/agents'
import { requireBrand } from '../../utils/scope'
import { apiError, parseInput } from '../../utils/http'
import { createSkill, deleteSkill, findSkill, listSkills, updateSkill } from '../../utils/agents/records'
import { readStandardSkill } from '../../utils/skills/catalog'

const schema = z.object({
  name: z.string().min(1).max(140).optional(),
  description: z.string().max(500).optional(),
  instructions: z.string().max(20000).optional(),
  toolIds: z.array(z.string()).optional(),
  standardSlug: z.string().optional(),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = parseInput(schema, await readBody(event))
  if (input.standardSlug) {
    const standard = readStandardSkill(input.standardSlug)
    if (!standard) apiError(404, 'Skill niet gevonden')
    const values = {
      name: input.name || standard.name,
      description: input.description || standard.description,
      instructions: input.instructions || standard.body,
      ...(input.toolIds ? { toolIds: input.toolIds.filter(isToolId) } : {}),
    }
    const matches = (await listSkills(user.id, brand.id)).filter(skill => skill.slug === standard.slug)
    const [keep, ...rest] = matches
    if (keep) {
      await updateSkill(keep.id, values)
      for (const extra of rest) await deleteSkill(extra.id)
      return { id: keep.id }
    }
    return createSkill({
      userId: user.id,
      brandId: brand.id,
      slug: standard.slug,
      name: values.name,
      description: values.description,
      instructions: values.instructions,
      toolIds: values.toolIds || [],
      source: 'override',
      origin: standard.slug,
    })
  }
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Skill ontbreekt')
  const skill = await findSkill(id, user.id, brand.id)
  if (!skill) apiError(404, 'Skill niet gevonden')
  await updateSkill(id, {
    ...input,
    toolIds: input.toolIds?.filter(isToolId),
  })
  return { ok: true }
})
