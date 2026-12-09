export const chatModules = ['strategy', 'social', 'seo', 'outreach', 'code', 'team'] as const
export type ChatModule = (typeof chatModules)[number]

export function conversationPath(module: string, id: string) {
  if (module === 'strategy') return `/strategy/${id}`
  if (module === 'social') return `/social/chat/${id}`
  if (module === 'seo') return `/seo/chat/${id}`
  if (module === 'code') return `/code/${id}`
  if (module === 'team') return `/team/${id}`
  return `/outreach/chat/${id}`
}

export function chatModuleForAgent(agent: { kind: string, module: string }): ChatModule {
  if (agent.kind === 'orchestrator') return 'team'
  if (agent.module === 'strategy' || agent.module === 'social' || agent.module === 'seo' || agent.module === 'outreach' || agent.module === 'code') return agent.module
  return 'team'
}

export function agentTalkPath(slug: string) {
  return `/talk/${slug}`
}

export function moduleHome(module: string) {
  if (module === 'strategy') return '/strategy'
  if (module === 'social') return '/social'
  if (module === 'seo') return '/seo'
  if (module === 'code') return '/code'
  if (module === 'team') return '/team'
  return '/outreach'
}

export const socialPlatforms = ['linkedin', 'facebook', 'instagram', 'youtube', 'tiktok', 'x', 'pinterest'] as const
export type SocialPlatform = (typeof socialPlatforms)[number]

export const connectProviders = ['linkedin', 'facebook', 'instagram', 'youtube', 'tiktok', 'x', 'pinterest'] as const
export type ConnectProvider = (typeof connectProviders)[number]

export const postStatuses = ['draft', 'scheduled', 'publishing', 'published', 'failed'] as const
export type PostStatus = (typeof postStatuses)[number]

export const platformLimits: Record<SocialPlatform, { body: number; title?: number; requires: 'none' | 'image' | 'video' }> = {
  linkedin: { body: 3000, requires: 'none' },
  facebook: { body: 5000, requires: 'none' },
  instagram: { body: 2200, requires: 'image' },
  youtube: { body: 5000, title: 100, requires: 'video' },
  tiktok: { body: 2200, title: 150, requires: 'video' },
  x: { body: 280, requires: 'none' },
  pinterest: { body: 500, title: 100, requires: 'image' },
}

export const platformLabels: Record<SocialPlatform, string> = {
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  x: 'X',
  pinterest: 'Pinterest',
}

export const platformIcons: Record<SocialPlatform, string> = {
  linkedin: 'selfhst:linkedin',
  facebook: 'selfhst:facebook',
  instagram: 'selfhst:instagram',
  youtube: 'selfhst:youtube',
  tiktok: 'selfhst:tiktok',
  x: 'selfhst:x',
  pinterest: 'selfhst:pinterest',
}

export function platformLabel(platform: string) {
  return isSocialPlatform(platform) ? platformLabels[platform] : platform
}

export function isSocialPlatform(value: string): value is SocialPlatform {
  return (socialPlatforms as readonly string[]).includes(value)
}

export function isConnectProvider(value: string): value is ConnectProvider {
  return (connectProviders as readonly string[]).includes(value)
}

export function chatSearchWords(query: string) {
  return [...new Set(
    query
      .toLowerCase()
      .split(/\s+/)
      .map(word => word.replace(/[%_]/g, '').trim())
      .filter(word => word.length >= 2),
  )].slice(0, 8)
}
