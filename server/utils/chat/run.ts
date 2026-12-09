import { stepCountIs, streamText } from 'ai'
import { z } from 'zod'
import { chatModuleForAgent, chatModules, type ChatModule } from '~~/shared/platforms'
import { starterAgents } from '~~/shared/agents'
import { aiConfig, classicContextLimits, getLanguageModel } from '../ai'
import { brandInstructions, getBrand } from '../brand'
import { listNotes } from '../knowledge'
import { socialBrief } from '../social/history'
import { conversationTitle } from './title'
import { createConversation, createMessage, findConversation, listMessages, renameConversation, touchConversation } from '../store'
import { ensureWorkspace } from '../agents/seed'
import { listAgents } from '../agents/records'
import { githubBrief } from '../github/client'
import { describeAgent, toolsForAgent } from './agentTools'
import { replyToSkillDraft } from '../skills/decision'
import { activityText, encodeEvent, problemOf, stopText, thinkingText, unfinishedText, writingText, type ChatStreamEvent } from './activity'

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
      return eventResponse(conversationId, encodeEvent({ type: 'text', text: answer }))
    }
  }
  const history = await listMessages(conversationId)
  await retitleConversation(conversationId, agent?.name || '', history)
  const latestUserText = () => [...history].reverse().find(message => message.role === 'user')?.content || input.content
  const brand = await getBrand(userId)
  const notes = await listNotes(userId, brandId)
  const limits = classicContextLimits()
  const language = input.locale === 'en' ? 'Answer in English.' : 'Antwoord in het Nederlands.'
  const briefRaw = input.module === 'social' ? await socialBrief(userId, brandId, input.locale) : ''
  const repoRaw = agent?.module === 'code' ? await githubBrief(userId, brandId) : ''
  const brief = limits ? briefRaw.slice(0, limits.brief) : briefRaw
  const repoBrief = limits ? repoRaw.slice(0, 1500) : repoRaw
  const fallbackAgent = starterAgents.find(item => item.module === input.module)
  const instructions = agent
    ? await describeAgent(agent, limits?.agent)
    : (fallbackAgent?.prompt || 'Help het merk.')
  const ai = aiConfig()
  const fallback = input.locale === 'en'
    ? 'Done. The result is saved in this module.'
    : 'Klaar. Het resultaat staat in deze module.'
  const stepLimit = agent?.module === 'code' ? 12 : 5
  let saveTask: Promise<void> | null = null
  function saveAssistant(content: string) {
    if (!saveTask) {
      saveTask = createMessage({
        conversationId: conversationId!,
        role: 'assistant',
        content,
        agentId: agent?.id,
        speaker: agent?.name,
      }).then(() => undefined, () => undefined)
    }
    return saveTask
  }
  const result = streamText({
    model: getLanguageModel(),
    maxRetries: ai.tier === 'free' ? 0 : 2,
    instructions: `${language}\n\n${instructions}${brief ? `\n\n${brief}` : ''}${repoBrief ? `\n\n${repoBrief}` : ''}\n\nMerkprofiel:\n${brandInstructions(brand, notes, limits?.brand)}`,
    messages: history
      .filter(message => message.role === 'user' || message.role === 'assistant')
      .slice(limits ? -limits.history : undefined)
      .map((message, index, all) => {
        const content = message.speaker ? `${message.speaker}: ${message.content}` : message.content
        const clipped = limits && index < all.length - 1 ? content.slice(0, limits.historyClip) : content
        return { role: message.role as 'user' | 'assistant', content: clipped }
      }),
    tools: agent ? toolsForAgent(agent, conversationId, input.locale, latestUserText) : {},
    stopWhen: stepCountIs(stepLimit),
    abortSignal: AbortSignal.timeout(240_000),
    onError: async ({ error }) => {
      await saveAssistant(failureText(error, input.locale))
    },
    onAbort: async ({ reason }) => {
      await saveAssistant(stopText(input.locale, reason))
    },
    onFinish: async ({ text, toolCalls, steps }) => {
      await saveAssistant(replyText(text, toolCalls, steps, fallback, input.locale, stepLimit))
    },
  })
  const encoder = new TextEncoder()
  let current = ''
  const body = new ReadableStream({
    async start(controller) {
      const send = (event: ChatStreamEvent) => {
        controller.enqueue(encoder.encode(encodeEvent(event)))
      }
      const status = (text: string) => {
        if (!text || text === current) return
        current = text
        send({ type: 'status', text })
      }
      const running = new Map<string, string>()
      status(thinkingText(input.locale))
      try {
        for await (const part of result.fullStream) {
          if (part.type === 'start-step' || part.type === 'reasoning-start' || part.type === 'reasoning-delta') {
            if (!running.size) status(thinkingText(input.locale))
          }
          else if (part.type === 'tool-input-start') {
            running.set(part.id, activityText(input.locale, part.toolName, {}))
            status([...running.values()].join(' · '))
          }
          else if (part.type === 'tool-call') {
            running.set(part.toolCallId, activityText(input.locale, part.toolName, part.input))
            status([...running.values()].join(' · '))
          }
          else if (part.type === 'tool-result' || part.type === 'tool-error') {
            running.delete(part.toolCallId)
            const problem = part.type === 'tool-result'
              ? problemOf(part.output)
              : part.error instanceof Error
                ? part.error.message
                : typeof part.error === 'string'
                  ? part.error
                  : ''
            if (running.size) status([...running.values()].join(' · '))
            else if (problem) status(input.locale === 'en' ? `This step failed: ${problem.slice(0, 180)}` : `Deze stap mislukte: ${problem.slice(0, 180)}`)
            else status(thinkingText(input.locale))
          }
          else if (part.type === 'text-delta' && part.text) {
            status(writingText(input.locale))
            send({ type: 'text', text: part.text })
          }
          else if (part.type === 'error') {
            const text = failureText(part.error, input.locale)
            await saveAssistant(text)
            send({ type: 'error', text })
          }
          else if (part.type === 'abort') {
            const text = stopText(input.locale, part.reason)
            await saveAssistant(text)
            send({ type: 'error', text })
          }
        }
      }
      catch (error) {
        const text = failureText(error, input.locale)
        await saveAssistant(text)
        send({ type: 'error', text })
      }
      finally {
        controller.close()
      }
    },
  })
  return eventResponse(conversationId, body)
}

function eventResponse(conversationId: string, body: BodyInit) {
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-cache',
      'x-conversation-id': conversationId,
      'x-accel-buffering': 'no',
    },
  })
}

async function retitleConversation(id: string, agentName: string, messages: Array<{ role: string, content: string }>) {
  const current = (await findConversation(id))?.title || ''
  const users = messages.filter(message => message.role === 'user')
  const firstUser = users[0]?.content || ''
  const next = conversationTitle(firstUser)
  if (!next) return
  const welcomeTitle = conversationTitle(messages.find(message => message.role === 'assistant')?.content || '')
  const automatic = current === agentName || (users.length === 1 && welcomeTitle && current === welcomeTitle)
  if (!automatic || next === current) return
  await renameConversation(id, next)
}

function replyText(
  text: string,
  toolCalls: readonly unknown[],
  steps: readonly { text: string, toolResults?: readonly { output?: unknown }[] }[],
  fallback: string,
  locale: 'nl' | 'en',
  stepLimit: number,
) {
  const prose = steps
    .map(step => step.text.trim())
    .filter(part => part.length > 0 && !part.startsWith('{') && !part.startsWith('['))
  if (prose.length) return prose.join('\n\n')
  const problem = steps.flatMap(step => step.toolResults || []).map(result => problemOf(result.output)).find(Boolean) || ''
  if (steps.length >= stepLimit) return unfinishedText(locale, steps.length, problem)
  if (problem) return locale === 'en' ? `Stopped. ${problem.slice(0, 280)}` : `Gestopt. ${problem.slice(0, 280)}`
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

