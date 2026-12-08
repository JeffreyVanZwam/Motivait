import { z } from 'zod'
import { requireBrand } from '../../utils/scope'
import { apiError, parseInput } from '../../utils/http'
import { findAgent, updateAgent } from '../../utils/agents/records'
import { getOwnedMedia } from '../../utils/media'

const schema = z.object({
  name: z.string().min(1).max(80).optional(),
  role: z.string().max(200).optional(),
  systemPrompt: z.string().max(8000).optional(),
  color: z.string().max(20).optional(),
  avatarId: z.string().nullable().optional(),
  enabled: z.boolean().optional(),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Agent ontbreekt')
  const agent = await findAgent(id, user.id, brand.id)
  if (!agent) apiError(404, 'Agent niet gevonden')
  const input = parseInput(schema, await readBody(event))
  if (agent.kind === 'orchestrator' && input.enabled === false) apiError(400, 'De hoofdagent blijft aan')
  if (input.avatarId) {
    const media = await getOwnedMedia(user.id, input.avatarId)
    if (!media || media.brandId !== brand.id || !media.mime.startsWith('image/')) apiError(400, 'Avatar niet gevonden')
  }
  await updateAgent(id, input)
  return { ok: true }
})
