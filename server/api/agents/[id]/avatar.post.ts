import { z } from 'zod'
import { requireBrand } from '../../../utils/scope'
import { apiError, parseInput } from '../../../utils/http'
import { findAgent, updateAgent } from '../../../utils/agents/records'
import { readPresetAvatar, storeAvatar } from '../../../utils/agents/avatars'

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Agent ontbreekt')
  const agent = await findAgent(id, user.id, brand.id)
  if (!agent) apiError(404, 'Agent niet gevonden')

  const type = getHeader(event, 'content-type') || ''
  let bytes: Buffer | null = null
  let name = `${agent.slug}-avatar.jpg`
  if (type.includes('multipart/form-data')) {
    const parts = await readMultipartFormData(event)
    const file = parts?.find(part => part.name === 'file' && part.data?.length)
    if (!file?.data) apiError(400, 'Bestand ontbreekt')
    if (file.data.length > 8_000_000) apiError(400, 'Bestand is te groot')
    const mime = file.type || ''
    if (!imageTypes.has(mime)) apiError(400, 'Gebruik een jpg, png, webp of gif')
    bytes = file.data
    name = file.filename || name
  }
  else {
    const input = parseInput(z.object({ preset: z.string().min(1).max(40) }), await readBody(event))
    bytes = await readPresetAvatar(input.preset)
    name = `${input.preset}.jpg`
  }
  if (!bytes) apiError(400, 'Avatar ontbreekt')
  const avatarId = await storeAvatar(user.id, brand.id, bytes, name)
  await updateAgent(agent.id, { avatarId })
  return { avatarId }
})
