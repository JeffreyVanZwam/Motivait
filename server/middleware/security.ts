import type { H3Event } from 'h3'

type Bucket = { count: number, reset: number }

const buckets = new Map<string, Bucket>()

const rules: Array<{ methods: string[], prefix: string, limit: number, windowMs: number }> = [
  { methods: ['POST'], prefix: '/api/auth/login', limit: 20, windowMs: 15 * 60_000 },
  { methods: ['POST'], prefix: '/api/auth/register', limit: 8, windowMs: 60 * 60_000 },
  { methods: ['POST'], prefix: '/api/chat', limit: 30, windowMs: 60_000 },
  { methods: ['POST'], prefix: '/api/agents/talk', limit: 30, windowMs: 60_000 },
  { methods: ['POST'], prefix: '/api/media/', limit: 20, windowMs: 60_000 },
  { methods: ['POST'], prefix: '/api/brain/extract', limit: 8, windowMs: 60 * 60_000 },
  { methods: ['POST'], prefix: '/api/studio/render', limit: 20, windowMs: 60_000 },
  { methods: ['POST'], prefix: '/api/outreach/smtp/test', limit: 5, windowMs: 10 * 60_000 },
  { methods: ['POST'], prefix: '/api/mautic/test', limit: 5, windowMs: 10 * 60_000 },
  { methods: ['POST'], prefix: '/api/seo/refresh', limit: 6, windowMs: 10 * 60_000 },
  { methods: ['POST'], prefix: '/api/', limit: 120, windowMs: 60_000 },
]

export default defineEventHandler((event) => {
  const path = event.path.split('?')[0] || '/'
  setSecurityHeaders(event, path)
  if (!path.startsWith('/api/')) return
  const rule = rules.find(item => item.methods.includes(event.method) && path.startsWith(item.prefix))
  if (!rule) return
  const key = `${rule.prefix}:${clientIp(event)}`
  if (tooMany(key, rule.limit, rule.windowMs)) {
    setHeader(event, 'retry-after', '60')
    throw createError({ statusCode: 429, statusMessage: 'Te veel verzoeken. Probeer het later opnieuw.' })
  }
})

function setSecurityHeaders(event: H3Event, path: string) {
  setHeader(event, 'x-content-type-options', 'nosniff')
  setHeader(event, 'x-frame-options', 'DENY')
  setHeader(event, 'referrer-policy', 'strict-origin-when-cross-origin')
  setHeader(event, 'permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=()')
  setHeader(event, 'cross-origin-opener-policy', 'same-origin')
  if (path.startsWith('/api/auth') || path === '/api/me' || path.startsWith('/api/users') || path.startsWith('/api/settings')) {
    setHeader(event, 'cache-control', 'no-store')
  }
  if (process.env.NODE_ENV !== 'production') return
  setHeader(event, 'strict-transport-security', 'max-age=31536000; includeSubDomains')
  setHeader(event, 'content-security-policy', [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://use.typekit.net https://p.typekit.net https://fontshare.com https://fonts.adobe.com",
    "font-src 'self' data: https:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "connect-src 'self'",
  ].join('; '))
}

function clientIp(event: H3Event) {
  if (process.env.NODE_ENV === 'production') {
    const forwarded = getRequestHeader(event, 'x-forwarded-for') || ''
    const parts = forwarded.split(',').map(part => part.trim()).filter(Boolean)
    if (parts.length) return parts[parts.length - 1]
  }
  return getRequestIP(event) || 'unknown'
}

function tooMany(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  if (buckets.size > 5000) {
    for (const [name, bucket] of buckets) {
      if (bucket.reset <= now) buckets.delete(name)
    }
  }
  const current = buckets.get(key)
  if (!current || current.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs })
    return false
  }
  current.count += 1
  return current.count > limit
}
