import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { Agent } from 'undici'
import { createError } from 'h3'

const blockedNames = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.internal',
  'pocketbase',
])

export async function assertPublicHttpUrl(value: string) {
  let url: URL
  try {
    url = new URL(value)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Voer een geldige http(s)-URL in' })
  }
  if (url.username || url.password) {
    throw createError({ statusCode: 400, statusMessage: 'URL mag geen inloggegevens bevatten' })
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw createError({ statusCode: 400, statusMessage: 'Alleen http- en https-URL\'s zijn toegestaan' })
  }
  await assertPublicHost(url.hostname)
  return url
}

export async function assertPublicHost(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '')
  if (!host || blockedNames.has(host) || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) {
    throw createError({ statusCode: 400, statusMessage: 'Deze host is geblokkeerd' })
  }
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host) || (/^(\d{1,3}\.){3}\d{1,3}$/.test(host) && !isIP(host))) {
    throw createError({ statusCode: 400, statusMessage: 'Deze host is geblokkeerd' })
  }
  const literal = isIP(host)
  const addresses = literal ? [host] : await resolveHost(host)
  if (!addresses.length || addresses.some(isBlockedAddress)) {
    throw createError({ statusCode: 400, statusMessage: 'Deze host is geblokkeerd' })
  }
  return addresses[0]
}

export async function fetchPublic(raw: string, init: {
  method?: string
  headers?: HeadersInit
  body?: string
  maxBytes?: number
  timeoutMs?: number
} = {}) {
  let current = await assertPublicHttpUrl(raw)
  const maxBytes = init.maxBytes ?? 1_500_000
  const timeoutMs = init.timeoutMs ?? 12_000
  for (let hop = 0; hop < 5; hop += 1) {
    const address = await assertPublicHost(current.hostname)
    const agent = pinnedAgent(address)
    try {
      const response = await fetch(current, {
        method: init.method,
        headers: init.headers,
        body: init.body,
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        dispatcher: agent,
      } as RequestInit)
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location')
        await response.body?.cancel()
        if (!location) throw createError({ statusCode: 400, statusMessage: 'Redirect zonder doel' })
        current = await assertPublicHttpUrl(new URL(location, current).href)
        continue
      }
      const bytes = await readLimited(response, maxBytes)
      return {
        ok: response.ok,
        status: response.status,
        url: current,
        contentType: response.headers.get('content-type') || '',
        text: bytes.toString('utf8'),
        bytes,
      }
    }
    finally {
      await agent.close()
    }
  }
  throw createError({ statusCode: 400, statusMessage: 'Te veel redirects' })
}

function pinnedAgent(address: string) {
  const family = address.includes(':') ? 6 : 4
  return new Agent({
    connect: {
      lookup(_hostname, options, callback) {
        const done = typeof options === 'function' ? options : callback
        const all = typeof options === 'object' && options !== null && 'all' in options && options.all
        if (all) done(null, [{ address, family }])
        else done(null, address, family)
      },
    },
  })
}

async function resolveHost(host: string) {
  try {
    const records = await lookup(host, { all: true, verbatim: true })
    return records.map(record => record.address)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Host niet gevonden' })
  }
}

async function readLimited(response: Response, maxBytes: number) {
  const length = Number(response.headers.get('content-length') || 0)
  if (length > maxBytes) {
    await response.body?.cancel()
    return Buffer.alloc(0)
  }
  if (!response.body) return Buffer.alloc(0)
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (total < maxBytes) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    total += value.byteLength
    chunks.push(value)
  }
  await reader.cancel()
  return Buffer.concat(chunks.map(chunk => Buffer.from(chunk))).subarray(0, maxBytes)
}

function isBlockedAddress(address: string) {
  const mapped = address.toLowerCase().startsWith('::ffff:') ? address.slice(7) : address
  if (mapped.includes(':')) return isBlockedV6(mapped.toLowerCase())
  return isBlockedV4(mapped)
}

function isBlockedV4(address: string) {
  const parts = address.split('.').map(part => Number(part))
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return true
  const [a, b] = parts
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a === 192 && b === 0) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a === 198 && b === 51) return true
  if (a === 203 && b === 0) return true
  if (a >= 224) return true
  return false
}

function isBlockedV6(address: string) {
  if (address === '::' || address === '::1') return true
  if (address.startsWith('fc') || address.startsWith('fd')) return true
  if (/^fe[89ab]/.test(address)) return true
  if (address.startsWith('ff')) return true
  if (address.startsWith('2001:db8')) return true
  return false
}
