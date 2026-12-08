import { requireBrand } from '../../utils/scope'
import { apiError } from '../../utils/http'
import { findAgentBySlug } from '../../utils/agents/records'
import { ensureWorkspace } from '../../utils/agents/seed'
import { skillFromDocument } from '../../utils/skills/author'
import { createConversation, createMessage } from '../../utils/store'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const parts = await readMultipartFormData(event)
  const file = parts?.find(part => part.name === 'file' && part.data?.length)
  if (!file?.data) apiError(400, 'Bestand ontbreekt')
  if (file.data.length > 12_000_000) apiError(400, 'Bestand is te groot')
  const note = String(parts?.find(part => part.name === 'note')?.data?.toString('utf8') || '')
  const filename = file.filename || 'document.md'
  const skill = await skillFromDocument({
    userId: user.id,
    brandId: brand.id,
    filename,
    bytes: file.data,
    mime: file.type || 'application/octet-stream',
    note,
  })
  let conversationId = String(parts?.find(part => part.name === 'conversationId')?.data?.toString('utf8') || '')
  if (conversationId === 'new') conversationId = ''
  if (!conversationId && note) {
    conversationId = await createConversation({ userId: user.id, brandId: brand.id, module: 'team', title: skill.name })
  }
  if (conversationId) {
    await ensureWorkspace(user.id, brand.id)
    const hoofd = await findAgentBySlug(user.id, brand.id, 'hoofd')
    await createMessage({ conversationId, role: 'user', content: note || `Maak een skill van ${filename}` })
    await createMessage({
      conversationId,
      role: 'assistant',
      content: `Skill ${skill.name} staat in de catalogus. ${skill.description}`,
      agentId: hoofd?.id,
      speaker: hoofd?.name || 'Hoofd',
    })
  }
  return { skill, conversationId: conversationId || null }
})
