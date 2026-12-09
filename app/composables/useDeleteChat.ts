export function useDeleteChat() {
  const { touch, clearPromotion } = useChatHistory()

  async function deleteChat(id: string) {
    await $fetch(`/api/conversations/${id}`, { method: 'DELETE' })
    clearPromotion(id)
    touch()
  }

  return { deleteChat }
}
