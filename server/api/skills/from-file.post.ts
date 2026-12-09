import { findAgentBySlug } from '../../utils/agents/records'
import { ensureWorkspace } from '../../utils/agents/seed'
import { proposeSkillFromDocument, saveUploadedSkill } from '../../utils/skills/author'
import { storeSkillDraft } from '../../utils/skills/decision'
import { createdReport, failedReport, similarReport } from '../../utils/skills/report'
import { createConversation, createMessage } from '../../utils/store'
import { requireBrand } from '../../utils/scope'
import { apiError } from '../../utils/http'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const parts = await readMultipartFormData(event)
  const file = parts?.find(part => part.name === 'file' && part.data?.length)
  if (!file?.data) apiError(400, 'Bestand ontbreekt')
  if (file.data.length > 12_000_000) apiError(400, 'Bestand is te groot')
  const note = String(parts?.find(part => part.name === 'note')?.data?.toString('utf8') || '')
  const filename = file.filename || 'document.md'
  const locale = parts?.find(part => part.name === 'locale')?.data?.toString('utf8') === 'en' ? 'en' : 'nl'
  await ensureWorkspace(user.id, brand.id)
  const hoofd = await findAgentBySlug(user.id, brand.id, 'hoofd')
  let conversationId = String(parts?.find(part => part.name === 'conversationId')?.data?.toString('utf8') || '')
  if (conversationId === 'new') conversationId = ''
  if (!conversationId) {
    conversationId = await createConversation({
      userId: user.id,
      brandId: brand.id,
      module: 'team',
      title: filename.slice(0, 80),
      agentId: hoofd?.id,
    })
  }
  const speaker = hoofd?.name || 'Hoofd'
  await createMessage({
    conversationId,
    role: 'user',
    content: note ? `Bestand: ${filename}\n\n${note}` : `Bestand: ${filename}`,
  })
  try {
    const proposal = await proposeSkillFromDocument({
      userId: user.id,
      brandId: brand.id,
      filename,
      bytes: file.data,
      mime: file.type || 'application/octet-stream',
      locale,
    })
    const content = proposal.similar
      ? similarReport({ locale, filename, proposal })
      : await commit(user.id, brand.id, filename, note, proposal, locale)
    if (proposal.similar) {
      await storeSkillDraft({
        userId: user.id,
        brandId: brand.id,
        conversationId,
        filename,
        locale,
        proposal,
      })
    }
    await createMessage({ conversationId, role: 'assistant', content, agentId: hoofd?.id, speaker })
  }
  catch (cause) {
    const record = cause && typeof cause === 'object' ? cause as { statusMessage?: string, message?: string } : {}
    const reason = record.statusMessage || record.message || 'Onbekende fout'
    await createMessage({
      conversationId,
      role: 'assistant',
      content: failedReport(locale, reason),
      agentId: hoofd?.id,
      speaker,
    })
  }
  return { conversationId }
})

async function commit(userId: string, brandId: string, filename: string, note: string, proposal: Parameters<typeof saveUploadedSkill>[0]['proposal'], locale: 'nl' | 'en') {
  const saved = await saveUploadedSkill({ userId, brandId, filename, note, proposal })
  return createdReport({
    locale,
    name: saved.skill.name,
    description: saved.skill.description,
    toolIds: saved.skill.toolIds,
    linked: saved.linked,
  })
}
