import { z } from 'zod'
import { findAgentBySlug } from '../../utils/agents/records'
import { replyToSkillDraft } from '../../utils/skills/decision'
import { requireBrand } from '../../utils/scope'
import { apiError, parseInput } from '../../utils/http'
import { createMessage, findConversation } from '../../utils/store'

const schema = z.object({
  conversationId: z.string().min(1),
  choice: z.enum(['merge', 'separate', 'stop']),
  locale: z.enum(['nl', 'en']).default('nl'),
})

const labels = {
  nl: { merge: 'Voeg samen met de bestaande skill', separate: 'Maak een aparte skill', stop: 'Stop' },
  en: { merge: 'Merge with the existing skill', separate: 'Make a separate skill', stop: 'Stop' },
}

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = parseInput(schema, await readBody(event))
  const conversation = await findConversation(input.conversationId, user.id, brand.id)
  if (!conversation) apiError(404, 'Gesprek niet gevonden')
  const hoofd = await findAgentBySlug(user.id, brand.id, 'hoofd')
  const phrase = labels[input.locale][input.choice]
  await createMessage({ conversationId: conversation.id, role: 'user', content: phrase })
  const content = await replyToSkillDraft({
    userId: user.id,
    brandId: brand.id,
    conversationId: conversation.id,
    text: phrase,
  })
  if (!content) apiError(409, 'Er staat geen skillkeuze open')
  await createMessage({
    conversationId: conversation.id,
    role: 'assistant',
    content,
    agentId: hoofd?.id,
    speaker: hoofd?.name || 'Hoofd',
  })
  return { ok: true }
})
