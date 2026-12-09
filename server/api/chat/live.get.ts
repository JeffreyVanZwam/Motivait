import { requireBrand } from '../../utils/scope'
import { apiError } from '../../utils/http'
import { findConversation } from '../../utils/store'
import { isRunning, keepChatOpen, liveResponse } from '../../utils/chat/live'

export default defineEventHandler(async (event) => {
  keepChatOpen(event)
  const { user, brand } = await requireBrand(event)
  const query = getQuery(event)
  const conversationId = typeof query.conversation === 'string' ? query.conversation : ''
  if (!conversationId) apiError(400, 'Gesprek ontbreekt')
  const conversation = await findConversation(conversationId, user.id, brand.id)
  if (!conversation) apiError(404, 'Gesprek niet gevonden')
  if (!isRunning(conversationId)) {
    setResponseStatus(event, 204)
    return null
  }
  return liveResponse(conversationId)
})
