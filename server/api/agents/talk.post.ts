import { z } from 'zod'
import { chatModuleForAgent } from '~~/shared/platforms'
import { conversationTitle } from '../../utils/chat/title'
import { welcomeMessage } from '../../utils/agents/welcome'
import { ensureWorkspace } from '../../utils/agents/seed'
import { findAgentBySlug, findSkill, listLinks } from '../../utils/agents/records'
import { apiError, parseInput } from '../../utils/http'
import { requireBrand } from '../../utils/scope'
import { skillTitle } from '../../utils/skills/catalog'
import { createConversation, createMessage } from '../../utils/store'

const schema = z.object({
  slug: z.string().min(1).max(80),
  locale: z.enum(['nl', 'en']).default('nl'),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = parseInput(schema, await readBody(event))
  await ensureWorkspace(user.id, brand.id)
  const agent = await findAgentBySlug(user.id, brand.id, input.slug)
  if (!agent || !agent.enabled) apiError(404, 'Agent niet gevonden')
  const skills = await skillNames(agent.id, user.id, brand.id)
  const welcome = welcomeMessage({
    name: agent.name,
    role: agent.role,
    kind: agent.kind,
    skills,
    locale: input.locale,
  })
  const id = await createConversation({
    userId: user.id,
    brandId: brand.id,
    module: chatModuleForAgent(agent),
    title: conversationTitle(welcome) || agent.role || agent.name,
    agentId: agent.id,
  })
  await createMessage({
    conversationId: id,
    role: 'assistant',
    content: welcome,
    agentId: agent.id,
    speaker: agent.name,
  })
  return { id, module: chatModuleForAgent(agent) }
})

async function skillNames(agentId: string, userId: string, brandId: string) {
  const links = await listLinks(agentId)
  const names: string[] = []
  for (const link of links) {
    if (link.skillSlug) {
      const title = skillTitle(link.skillSlug)
      if (title) names.push(title)
      continue
    }
    if (!link.skillId) continue
    const skill = await findSkill(link.skillId, userId, brandId)
    if (skill?.name) names.push(skill.name)
  }
  return names
}
