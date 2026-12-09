import { createSkill, deleteSkill, findConversationDraft } from '../agents/records'
import { mergeUploadedSkill, saveUploadedSkill, type SkillProposal } from './author'
import { clarifyReport, mergedReport, separateReport, skillChoice, stoppedReport } from './report'

export function draftOrigin(conversationId: string, proposal: SkillProposal, locale: 'nl' | 'en') {
  const similar = proposal.similar
  const name = (similar?.name || '').replace(/\|/g, ' ').slice(0, 80)
  return `conv:${conversationId}|${similar?.kind || 'custom'}|${similar?.slug || ''}|${similar?.id || ''}|${locale}|${name}`
}

export function readDraftOrigin(origin: string | null) {
  const parts = (origin || '').split('|')
  if (!parts[0]?.startsWith('conv:')) return null
  const locale = parts[4] === 'en' ? 'en' as const : 'nl' as const
  return {
    conversationId: parts[0].slice(5),
    kind: parts[1] === 'standard' ? 'standard' as const : 'custom' as const,
    slug: parts[2] || '',
    id: parts[3] || null,
    locale,
    name: parts.slice(5).join('|') || parts[2] || '',
  }
}

export async function storeSkillDraft(input: {
  userId: string
  brandId: string
  conversationId: string
  filename: string
  locale: 'nl' | 'en'
  proposal: SkillProposal
}) {
  const previous = await findConversationDraft(input.userId, input.brandId, input.conversationId)
  if (previous) await deleteSkill(previous.id)
  return createSkill({
    userId: input.userId,
    brandId: input.brandId,
    slug: `draft-${input.conversationId}`.slice(0, 70),
    name: input.proposal.name,
    description: input.proposal.description,
    instructions: input.proposal.instructions,
    toolIds: input.proposal.toolIds,
    source: 'draft',
    origin: draftOrigin(input.conversationId, input.proposal, input.locale),
  })
}

export async function replyToSkillDraft(input: {
  userId: string
  brandId: string
  conversationId: string
  text: string
}) {
  const draft = await findConversationDraft(input.userId, input.brandId, input.conversationId)
  if (!draft) return null
  const meta = readDraftOrigin(draft.origin)
  const locale = meta?.locale || 'nl'
  const choice = skillChoice(input.text)
  if (!choice || !meta) return clarifyReport(locale, meta?.name || draft.name)
  const proposal: SkillProposal = {
    name: draft.name,
    description: draft.description,
    instructions: draft.instructions,
    toolIds: draft.toolIds,
    overlap: '',
    differences: '',
    similar: meta.slug
      ? { id: meta.id, slug: meta.slug, name: meta.name, kind: meta.kind, description: '' }
      : null,
  }
  if (choice === 'stop') {
    await deleteSkill(draft.id)
    return stoppedReport({ locale, name: meta.name || draft.name })
  }
  if (choice === 'merge') {
    const result = await mergeUploadedSkill({
      userId: input.userId,
      brandId: input.brandId,
      filename: proposal.name || 'document',
      proposal,
    })
    await deleteSkill(draft.id)
    return mergedReport({ locale, name: meta.name || result.skill.name, kind: meta.kind })
  }
  const saved = await saveUploadedSkill({
    userId: input.userId,
    brandId: input.brandId,
    filename: proposal.name || 'document',
    proposal: { ...proposal, similar: null },
  })
  await deleteSkill(draft.id)
  return separateReport({ locale, name: saved.skill.name, kept: meta.name || draft.name })
}
