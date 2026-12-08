import { requireBrand } from '../../utils/scope'
import { ensureWorkspace } from '../../utils/agents/seed'
import { listAgents, listLinks } from '../../utils/agents/records'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const agents = await ensureWorkspace(user.id, brand.id)
  const withSkills = await Promise.all(agents.map(async agent => ({
    ...agent,
    skills: await listLinks(agent.id),
  })))
  return withSkills
})
