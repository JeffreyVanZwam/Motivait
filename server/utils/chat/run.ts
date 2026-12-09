import { stepCountIs, streamText } from 'ai'
import { z } from 'zod'
import { chatModuleForAgent, chatModules, type ChatModule } from '~~/shared/platforms'
import { starterAgents } from '~~/shared/agents'
import { aiConfig, classicContextLimits, getLanguageModel } from '../ai'
import { brandInstructions, getBrand } from '../brand'
import { listNotes } from '../knowledge'
import { socialBrief } from '../social/history'
import { createConversation, createMessage, findConversation, listMessages, touchConversation } from '../store'
import { ensureWorkspace } from '../agents/seed'
import { listAgents } from '../agents/records'
import { describeAgent, toolsForAgent } from './agentTools'
import { replyToSkillDraft } from '../skills/decision'

const chatSchema = z.object({
  module: z.enum(chatModules),
  conversationId: z.string().optional(),
  agentSlug: z.string().max(80).optional(),
  content: z.string().min(1).max(8000),
  locale: z.enum(['nl', 'en']).default('nl'),
})

export function parseChat(data: unknown) {
  return chatSchema.parse(data)
}

export async function streamChat(userId: string, brandId: string, input: z.infer<typeof chatSchema>) {
  await ensureWorkspace(userId, brandId)
  const agents = await listAgents(userId, brandId)
  const moduleAgent = (module: ChatModule) => module === 'team'
    ? agents.find(item => item.kind === 'orchestrator')
    : agents.find(item => item.module === module)
  let agent = moduleAgent(input.module)
  let conversationId = input.conversationId
  if (conversationId) {
    const existing = await findConversation(conversationId, userId, brandId)
    if (!existing || existing.module !== input.module) {
      throw createError({ statusCode: 404, statusMessage: 'Gesprek niet gevonden' })
    }
    if (existing.agentId) agent = agents.find(item => item.id === existing.agentId) || agent
  }
  else {
    if (input.agentSlug) {
      const requested = agents.find(item => item.slug === input.agentSlug && item.enabled)
      if (!requested) throw createError({ statusCode: 404, statusMessage: 'Agent niet gevonden' })
      if (chatModuleForAgent(requested) !== input.module) {
        throw createError({ statusCode: 400, statusMessage: 'Deze agent hoort niet bij dit gesprek' })
      }
      agent = requested
    }
    conversationId = await createConversation({
      userId,
      brandId,
      module: input.module,
      title: input.content.slice(0, 80),
      agentId: agent?.id,
    })
  }
  await createMessage({ conversationId, role: 'user', content: input.content })
  await touchConversation(conversationId)
  if (conversationId && input.module === 'team') {
    const answer = await replyToSkillDraft({
      userId,
      brandId,
      conversationId,
      text: input.content,
    })
    if (answer) {
      await createMessage({
        conversationId,
        role: 'assistant',
        content: answer,
        agentId: agent?.id,
        speaker: agent?.name,
      })
      return new Response(answer, {
        status: 200,
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'x-conversation-id': conversationId,
        },
      })
    }
  }
  const history = await listMessages(conversationId)
  const latestUserText = () => [...history].reverse().find(message => message.role === 'user')?.content || input.content
  const brand = await getBrand(userId)
  const notes = await listNotes(userId, brandId)
  const limits = classicContextLimits()
  const language = input.locale === 'en' ? 'Answer in English.' : 'Antwoord in het Nederlands.'
  const briefRaw = input.module === 'social' ? await socialBrief(userId, brandId, input.locale) : ''
  const brief = limits ? briefRaw.slice(0, limits.brief) : briefRaw
  const fallbackAgent = starterAgents.find(item => item.module === input.module)
  const instructions = agent
    ? await describeAgent(agent, limits?.agent)
    : (fallbackAgent?.prompt || 'Help het merk.')
  const ai = aiConfig()
  const fallback = input.locale === 'en'
    ? 'Done. The result is saved in this module.'
    : 'Klaar. Het resultaat staat in deze module.'
  let saved = false
  async function saveAssistant(content: string) {
    if (saved) return
    saved = true
    await createMessage({
      conversationId: conversationId!,
      role: 'assistant',
      content,
      agentId: agent?.id,
      speaker: agent?.name,
    })
  }
  const result = streamText({
    model: getLanguageModel(),
    maxRetries: ai.tier === 'free' ? 0 : 2,
    instructions: `${language}\n\n${instructions}${brief ? `\n\n${brief}` : ''}\n\nMerkprofiel:\n${brandInstructions(brand, notes, limits?.brand)}`,
    messages: history
      .filter(message => message.role === 'user' || message.role === 'assistant')
      .slice(limits ? -limits.history : undefined)
      .map((message, index, all) => {
        const content = message.speaker ? `${message.speaker}: ${message.content}` : message.content
        const clipped = limits && index < all.length - 1 ? content.slice(0, limits.historyClip) : content
        return { role: message.role as 'user' | 'assistant', content: clipped }
      }),
    tools: agent ? toolsForAgent(agent, conversationId, input.locale, latestUserText) : {},
    stopWhen: stepCountIs(5),
    abortSignal: AbortSignal.timeout(240_000),
    onError: async ({ error }) => {
      await saveAssistant(failureText(error, input.locale))
    },
    onFinish: async ({ text, toolCalls, steps }) => {
      await saveAssistant(replyText(text, toolCalls, steps, fallback))
    },
  })
  const response = result.toTextStreamResponse()
  const headers = new Headers(response.headers)
  headers.set('x-conversation-id', conversationId)
  return new Response(response.body, { status: response.status, headers })
}

function replyText(text: string, toolCalls: readonly unknown[], steps: readonly { text: string }[], fallback: string) {
  const prose = steps
    .map(step => step.text.trim())
    .filter(part => part.length > 0 && !part.startsWith('{') && !part.startsWith('['))
  if (prose.length) return prose.join('\n\n')
  if (toolCalls.length) return fallback
  return text.trim() || fallback
}

function failureText(error: unknown, locale: 'nl' | 'en') {
  const message = error instanceof Error ? error.message : ''
  if (/prompt too long/i.test(message)) {
    return locale === 'en'
      ? 'The free model only accepts a short prompt. Try a shorter message, or add a Pollinations key in .env.'
      : 'Het gratis model accepteert alleen een korte prompt. Stuur een korter bericht, of zet een Pollinations-sleutel in .env.'
  }
  const retry = message.match(/retry after (\d+)/i)?.[1]
  if (locale === 'en') {
    if (retry) return `The free model is busy. Try again in ${retry} seconds.`
    return message ? `The model did not answer. ${message.slice(0, 280)}` : 'The model did not answer.'
  }
  if (retry) return `Het gratis model is even bezet. Probeer het over ${retry} seconden opnieuw.`
  return message ? `Het model gaf geen antwoord. ${message.slice(0, 280)}` : 'Het model gaf geen antwoord.'
}

