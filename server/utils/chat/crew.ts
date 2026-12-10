import { generateText, stepCountIs } from 'ai'
import { activatesFlow, approvesFlow } from '~~/shared/agents'
import { aiConfig, classicContextLimits, getLanguageModel } from '../ai'
import { brandInstructions, getBrand, saveBrand } from '../brand'
import { createMessage } from '../store'
import { createNote } from '../knowledge'
import { readSkillReference, skillPrompt } from '../skills/catalog'
import { findAgentBySlug, findSkill, listLinks, listSkills } from '../agents/records'
import type { AgentRecord } from '../agents/records'
import { completeText } from '../complete'
import { oneRecord, updateRecord } from '../pb'
import { githubBrief } from '../github/client'
import { proposalTools, toolsForAgent } from './agentTools'

export async function agentInstructions(agent: AgentRecord, limit = 12_000) {
  const links = await listLinks(agent.id)
  const standard = links.map(link => link.skillSlug).filter((slug): slug is string => Boolean(slug))
  const piece = limit >= 8000 ? 1400 : 700
  const owned = await listSkills(agent.userId, agent.brandId)
  const bySlug = new Map(owned.map(skill => [skill.slug, skill]))
  const fileSlugs = standard.filter(slug => !bySlug.has(slug))
  const replaced = standard.flatMap((slug) => {
    const skill = bySlug.get(slug)
    return skill ? [`## ${skill.name}\n${skill.instructions.slice(0, piece)}`] : []
  })
  const custom: string[] = []
  for (const link of links) {
    if (!link.skillId) continue
    const skill = await findSkill(link.skillId, agent.userId, agent.brandId)
    if (skill && !standard.includes(skill.slug)) custom.push(`## ${skill.name}\n${skill.instructions.slice(0, piece)}`)
  }
  const note = 'Kanban: listKanban leest het bord. moveKanbanCard verplaatst een kaart. createKanbanCard maakt een kaart als de gebruiker dat vraagt. updateKanbanCard past titel of toelichting aan.'
  const body = [agent.systemPrompt, skillPrompt(fileSlugs, limit >= 8000 ? 7000 : Math.floor(limit * 0.55)), ...replaced, custom.join('\n\n')].filter(Boolean).join('\n\n')
  return `${body.slice(0, Math.max(0, limit - note.length - 2))}\n\n${note}`
}

export async function askAgent(input: {
  userId: string
  brandId: string
  conversationId: string
  slug: string
  task: string
  locale: 'nl' | 'en'
}) {
  const agent = await findAgentBySlug(input.userId, input.brandId, input.slug)
  if (!agent || !agent.enabled) return { error: 'Agent niet gevonden' }
  const brand = await getBrand(input.userId)
  const limits = classicContextLimits()
  const instructions = await agentInstructions(agent, limits?.agent)
  const language = input.locale === 'en' ? 'Answer in English.' : 'Antwoord in het Nederlands.'
  const writing = agent.module === 'code'
  const guard = writing
    ? `${await githubBrief(input.userId, input.brandId)}\n\nJe mag een branch en een pull request maken in een gekozen repository. Merge niet en push niet naar de standaardbranch.`
    : 'Geef een voorstel. Publiceer niets en verstuur niets.'
  const text = await replyAs(
    agent,
    input.conversationId,
    `${language}\n\n${instructions}\n\nMerkprofiel:\n${brandInstructions(brand, [], limits?.brand)}\n\n${guard}`,
    input.task.slice(0, limits ? 2000 : 4000),
    writing,
    input.locale,
  )
  await createMessage({ conversationId: input.conversationId, role: 'assistant', content: text, agentId: agent.id, speaker: agent.name })
  return { agent: agent.name, text }
}

export async function runCouncil(input: {
  userId: string
  brandId: string
  conversationId: string
  slugs: string[]
  task: string
}) {
  const chosen = [...new Set(input.slugs)].filter(slug => slug !== 'hoofd').slice(0, 3)
  const brand = await getBrand(input.userId)
  const profile = brandInstructions(brand)
  const drafts: string[] = []
  for (const slug of chosen) {
    const agent = await findAgentBySlug(input.userId, input.brandId, slug)
    if (!agent) continue
    const text = await replyAs(
      agent,
      input.conversationId,
      `${agent.systemPrompt}\n\nMerkprofiel:\n${profile}\n\nPubliceer niets en verstuur niets.`,
      `Schrijf een kort voorstel, hoogstens 120 woorden.\n\n${input.task}`,
    )
    drafts.push(`${agent.name}: ${text}`)
    await createMessage({ conversationId: input.conversationId, role: 'assistant', content: text, agentId: agent.id, speaker: agent.name })
  }
  for (const slug of chosen) {
    const agent = await findAgentBySlug(input.userId, input.brandId, slug)
    if (!agent) continue
    const text = await completeText(
      agent.systemPrompt,
      `Noem één verbetering op de andere voorstellen. Hoogstens 60 woorden.\n\n${drafts.join('\n\n')}`,
    )
    await createMessage({ conversationId: input.conversationId, role: 'assistant', content: text, agentId: agent.id, speaker: agent.name })
  }
  return { drafts }
}

export async function stageBrain(brandId: string, pending: { question: string, field: string, value: string, source: string }) {
  await updateRecord('brands', brandId, { brainPending: pending })
  return pending
}

export async function readBrainPending(brandId: string) {
  const row = await oneRecord('brands', brandId)
  const pending = row?.brainPending
  if (!pending || typeof pending !== 'object') return null
  return pending as { question?: string, field?: string, value?: string, source?: string }
}

export async function applyBrainPending(userId: string, brandId: string) {
  const pending = await readBrainPending(brandId)
  if (!pending?.value) throw createError({ statusCode: 400, statusMessage: 'Er staat geen Brain-voorstel klaar' })
  const field = pending.field || 'note'
  if (field === 'audience' || field === 'toneOfVoice' || field === 'whoTheyAre' || field === 'whatTheyDo') {
    await saveBrand(userId, { [field]: pending.value })
  }
  await createNote({
    userId,
    brandId,
    kind: 'note',
    title: pending.question || 'Brain',
    body: `${pending.value}${pending.source ? `\n\nBron: ${pending.source}` : ''}`,
  })
  await updateRecord('brands', brandId, { brainPending: {} })
  return { saved: field }
}

async function replyAs(agent: AgentRecord, conversationId: string, instructions: string, prompt: string, write = false, locale: 'nl' | 'en' = 'nl') {
  const { text } = await generateText({
    model: getLanguageModel(),
    instructions,
    prompt,
    tools: write ? toolsForAgent(agent, conversationId, locale, () => prompt) : proposalTools(agent, conversationId, locale),
    stopWhen: stepCountIs(write ? 10 : 3),
    maxRetries: aiConfig().tier === 'free' ? 0 : 1,
    abortSignal: AbortSignal.timeout(120_000),
  })
  return text.trim()
}

export function userApproved(text: string) {
  return approvesFlow(text)
}

export function userActivated(text: string) {
  return activatesFlow(text)
}

export async function referenceFor(slug: string, name: string) {
  return readSkillReference(slug, name)
}

