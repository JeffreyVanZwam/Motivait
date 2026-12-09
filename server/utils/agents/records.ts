import { createRecord, filterOf, firstRecord, listRecords, oneRecord, removeFiltered, removeRecord, updateRecord } from '../pb'

export type AgentRecord = {
  id: string
  userId: string
  brandId: string
  slug: string
  name: string
  role: string
  systemPrompt: string
  avatarId: string | null
  color: string
  kind: 'orchestrator' | 'specialist'
  module: string
  enabled: boolean
}

export type SkillRecord = {
  id: string
  userId: string
  brandId: string
  slug: string
  name: string
  description: string
  instructions: string
  toolIds: string[]
  source: string
  origin: string | null
}

export type AgentSkillLink = {
  id: string
  agentId: string
  skillSlug: string | null
  skillId: string | null
}

export async function listAgents(userId: string, brandId: string) {
  const rows = await listRecords('agents', {
    filter: await filterOf('user = {:user} && brand = {:brand}', { user: userId, brand: brandId }),
    sort: 'created',
  })
  return rows.map(mapAgent)
}

export async function findAgent(id: string, userId: string, brandId: string) {
  const row = await oneRecord('agents', id)
  if (!row) return null
  const agent = mapAgent(row)
  if (agent.userId !== userId || agent.brandId !== brandId) return null
  return agent
}

export async function findAgentBySlug(userId: string, brandId: string, slug: string) {
  const row = await firstRecord('agents', await filterOf('user = {:user} && brand = {:brand} && slug = {:slug}', { user: userId, brand: brandId, slug }))
  return row ? mapAgent(row) : null
}

export async function createAgent(input: Omit<AgentRecord, 'id' | 'enabled'> & { enabled?: boolean }) {
  const row = await createRecord('agents', {
    user: input.userId,
    brand: input.brandId,
    slug: input.slug,
    name: input.name,
    role: input.role,
    systemPrompt: input.systemPrompt,
    avatar: input.avatarId || '',
    color: input.color,
    kind: input.kind,
    module: input.module,
    enabled: input.enabled ?? true,
  })
  return mapAgent(row)
}

export async function updateAgent(id: string, values: Partial<Pick<AgentRecord, 'name' | 'role' | 'systemPrompt' | 'avatarId' | 'color' | 'enabled' | 'module'>>) {
  await updateRecord('agents', id, {
    ...(values.name !== undefined ? { name: values.name } : {}),
    ...(values.role !== undefined ? { role: values.role } : {}),
    ...(values.systemPrompt !== undefined ? { systemPrompt: values.systemPrompt } : {}),
    ...(values.avatarId !== undefined ? { avatar: values.avatarId || '' } : {}),
    ...(values.color !== undefined ? { color: values.color } : {}),
    ...(values.enabled !== undefined ? { enabled: values.enabled } : {}),
    ...(values.module !== undefined ? { module: values.module } : {}),
  })
}

export async function deleteAgent(id: string) {
  await removeFiltered('agent_skills', await filterOf('agent = {:agent}', { agent: id }))
  await removeRecord('agents', id)
}

export async function listSkills(userId: string, brandId: string) {
  const rows = await listRecords('skills', {
    filter: await filterOf('user = {:user} && brand = {:brand}', { user: userId, brand: brandId }),
    sort: 'name',
  })
  return rows.map(mapSkill).filter(skill => skill.source !== 'draft')
}

export async function findConversationDraft(userId: string, brandId: string, conversationId: string) {
  const rows = await listRecords('skills', {
    filter: await filterOf('user = {:user} && brand = {:brand} && source = {:source}', { user: userId, brand: brandId, source: 'draft' }),
  })
  return rows.map(mapSkill).find(skill => skill.origin?.startsWith(`conv:${conversationId}|`)) || null
}

export async function deleteSkill(id: string) {
  await removeRecord('skills', id)
}

export async function findSkill(id: string, userId: string, brandId: string) {
  const row = await oneRecord('skills', id)
  if (!row) return null
  const skill = mapSkill(row)
  if (skill.userId !== userId || skill.brandId !== brandId) return null
  return skill
}

export async function createSkill(input: Omit<SkillRecord, 'id'>) {
  const row = await createRecord('skills', {
    user: input.userId,
    brand: input.brandId,
    slug: input.slug,
    name: input.name,
    description: input.description,
    instructions: input.instructions,
    toolIds: input.toolIds,
    source: input.source,
    origin: input.origin || '',
  })
  return mapSkill(row)
}

export async function updateSkill(id: string, values: Partial<Pick<SkillRecord, 'name' | 'description' | 'instructions' | 'toolIds'>>) {
  await updateRecord('skills', id, values)
}

export async function listLinks(agentId: string) {
  const rows = await listRecords('agent_skills', {
    filter: await filterOf('agent = {:agent}', { agent: agentId }),
    sort: 'created',
  })
  return rows.map(row => ({
    id: row.id,
    agentId: String(row.agent || ''),
    skillSlug: String(row.skillSlug || '') || null,
    skillId: String(row.skill || '') || null,
  }))
}

export async function linkSkill(input: { userId: string, brandId: string, agentId: string, skillSlug?: string, skillId?: string }) {
  const existing = await listLinks(input.agentId)
  const duplicate = existing.find(link => (input.skillSlug && link.skillSlug === input.skillSlug) || (input.skillId && link.skillId === input.skillId))
  if (duplicate) return duplicate
  const row = await createRecord('agent_skills', {
    user: input.userId,
    brand: input.brandId,
    agent: input.agentId,
    skillSlug: input.skillSlug || '',
    skill: input.skillId || '',
  })
  return {
    id: row.id,
    agentId: input.agentId,
    skillSlug: input.skillSlug || null,
    skillId: input.skillId || null,
  }
}

function mapAgent(row: { id: string, [key: string]: unknown }): AgentRecord {
  return {
    id: row.id,
    userId: String(row.user || ''),
    brandId: String(row.brand || ''),
    slug: String(row.slug || ''),
    name: String(row.name || ''),
    role: String(row.role || ''),
    systemPrompt: String(row.systemPrompt || ''),
    avatarId: String(row.avatar || '') || null,
    color: String(row.color || '#1F6B4A'),
    kind: row.kind === 'orchestrator' ? 'orchestrator' : 'specialist',
    module: String(row.module || ''),
    enabled: row.enabled !== false,
  }
}

function mapSkill(row: { id: string, [key: string]: unknown }): SkillRecord {
  const tools = Array.isArray(row.toolIds) ? row.toolIds.map(item => String(item)) : []
  return {
    id: row.id,
    userId: String(row.user || ''),
    brandId: String(row.brand || ''),
    slug: String(row.slug || ''),
    name: String(row.name || ''),
    description: String(row.description || ''),
    instructions: String(row.instructions || ''),
    toolIds: tools,
    source: String(row.source || 'agent'),
    origin: String(row.origin || '') || null,
  }
}
