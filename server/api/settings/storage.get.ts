import { requireAdmin } from '../../utils/auth'
import { storageView } from '../../utils/storage'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return storageView()
})
