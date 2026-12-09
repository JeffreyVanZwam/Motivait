import { requireBrand } from '../utils/scope'
import { parseChat, streamChat } from '../utils/chat/run'
import { apiError } from '../utils/http'
import { keepChatOpen } from '../utils/chat/live'

export default defineEventHandler(async (event) => {
  keepChatOpen(event)
  const { user, brand } = await requireBrand(event)
  try {
    const input = parseChat(await readBody(event))
    return streamChat(user.id, brand.id, input)
  }
  catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) throw error
    apiError(400, error instanceof Error ? error.message : 'Ongeldige chat')
  }
})
