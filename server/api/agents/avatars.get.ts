import { requireBrand } from '../../utils/scope'
import { listPresetAvatars } from '../../utils/agents/avatars'

export default defineEventHandler(async (event) => {
  await requireBrand(event)
  return listPresetAvatars()
})
