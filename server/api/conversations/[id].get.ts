import { requireBrand } from '../../utils/scope'
import { apiError } from '../../utils/http'
import { findConversationDraft } from '../../utils/agents/records'
import { readDraftOrigin } from '../../utils/skills/decision'
import { findConversation, listMessages } from '../../utils/store'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const conversationId = getRouterParam(event, 'id')
  if (!conversationId) apiError(400, 'Gesprek ontbreekt')
  const conversation = await findConversation(conversationId, user.id, brand.id)
  if (!conversation) apiError(404, 'Gesprek niet gevonden')
  const draft = await findConversationDraft(user.id, brand.id, conversation.id)
  const meta = readDraftOrigin(draft?.origin || null)
  return {
    conversation,
    messages: await listMessages(conversation.id),
    skillDraft: draft ? { similarName: meta?.name || draft.name } : null,
  }
})
