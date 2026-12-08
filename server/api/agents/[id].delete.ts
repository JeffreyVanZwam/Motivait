import { requireBrand } from '../../utils/scope'
import { apiError } from '../../utils/http'
import { deleteAgent, findAgent } from '../../utils/agents/records'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Agent ontbreekt')
  const agent = await findAgent(id, user.id, brand.id)
  if (!agent) apiError(404, 'Agent niet gevonden')
  if (agent.kind === 'orchestrator') apiError(400, 'De hoofdagent kan niet weg')
  await deleteAgent(id)
  return { ok: true }
})
