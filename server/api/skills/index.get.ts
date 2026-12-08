import { requireBrand } from '../../utils/scope'
import { ensureWorkspace } from '../../utils/agents/seed'
import { listSkills } from '../../utils/agents/records'
import { listStandardSkills, readStandardSkill } from '../../utils/skills/catalog'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  await ensureWorkspace(user.id, brand.id)
  const slug = String(getQuery(event).slug || '')
  if (slug) return readStandardSkill(slug)
  return {
    standard: listStandardSkills(),
    custom: await listSkills(user.id, brand.id),
  }
})
