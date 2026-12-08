import { defaultSkillSlugs, slugify, starterAgents } from '~~/shared/agents'
import { saveMedia } from '../media'
import { findMedia } from '../store'
import { createAgent, findAgentBySlug, linkSkill, listAgents, listLinks, updateAgent } from './records'

export async function ensureWorkspace(userId: string, brandId: string) {
  for (const starter of starterAgents) {
    const existing = await findAgentBySlug(userId, brandId, starter.slug)
    if (existing) {
      if (await circleAvatar(existing.avatarId)) {
        const avatarId = await avatarFor(userId, brandId, starter.name, starter.color)
        await updateAgent(existing.id, { avatarId })
      }
      const links = await listLinks(existing.id)
      if (!links.length) await linkDefaults(userId, brandId, existing.id, starter.slug)
      continue
    }
    const avatarId = await avatarFor(userId, brandId, starter.name, starter.color)
    const agent = await createAgent({
      userId,
      brandId,
      slug: starter.slug,
      name: starter.name,
      role: starter.role,
      systemPrompt: starter.prompt,
      avatarId,
      color: starter.color,
      kind: starter.kind,
      module: starter.module,
    })
    await linkDefaults(userId, brandId, agent.id, starter.slug)
  }
  const agents = await listAgents(userId, brandId)
  for (const agent of agents) {
    if (starterAgents.some(starter => starter.slug === agent.slug)) continue
    if (!await circleAvatar(agent.avatarId)) continue
    await updateAgent(agent.id, { avatarId: await avatarFor(userId, brandId, agent.name, agent.color || '#3D5A80') })
  }
  return listAgents(userId, brandId)
}

export async function avatarFor(userId: string, brandId: string, name: string, color: string) {
  const initials = name.split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || '').join('') || 'A'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="960" viewBox="0 0 720 960"><rect width="720" height="960" fill="${escapeXml(color)}"/><text x="360" y="480" text-anchor="middle" dominant-baseline="central" font-size="200" font-family="sans-serif" fill="#ffffff">${escapeXml(initials)}</text></svg>`
  try {
    const sharp = (await import('sharp')).default
    const bytes = await sharp(Buffer.from(svg)).jpeg({ quality: 86 }).toBuffer()
    return saveMedia({ userId, brandId, bytes, mime: 'image/jpeg', source: 'generated', name: `${slugify(name)}-portrait.jpg` })
  }
  catch {
    return saveMedia({ userId, brandId, bytes: Buffer.from(svg), mime: 'image/svg+xml', source: 'generated', name: `${slugify(name)}-portrait.svg`, extension: '.svg' })
  }
}

async function circleAvatar(avatarId: string | null) {
  if (!avatarId) return true
  const media = await findMedia(avatarId)
  if (!media || media.source !== 'generated') return false
  return !media.name.includes('-portrait.')
}

async function linkDefaults(userId: string, brandId: string, agentId: string, slug: string) {
  for (const skillSlug of defaultSkillSlugs[slug] || []) {
    await linkSkill({ userId, brandId, agentId, skillSlug })
  }
}

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char] || char)
}
