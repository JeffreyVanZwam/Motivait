import { decrypt, encrypt } from '../crypto'
import { assertPublicHttpUrl, fetchPublic } from '../publicUrl'
import { createRecord, filterOf, firstRecord, updateRecord } from '../pb'

export type MauticConnection = {
  id: string
  baseUrl: string
  authMode: 'basic' | 'oauth2'
  username: string
  passwordEnc: string | null
  clientId: string | null
  clientSecretEnc: string | null
  refreshEnc: string | null
  accessEnc: string | null
  expiresAt: string | null
}

export async function findMautic(userId: string, brandId: string) {
  const row = await firstRecord('mautic_connections', await filterOf('user = {:user} && brand = {:brand}', { user: userId, brand: brandId }))
  if (!row) return null
  return {
    id: row.id,
    baseUrl: String(row.baseUrl || '').replace(/\/$/, ''),
    authMode: row.authMode === 'oauth2' ? 'oauth2' as const : 'basic' as const,
    username: String(row.username || ''),
    passwordEnc: String(row.passwordEnc || '') || null,
    clientId: String(row.clientId || '') || null,
    clientSecretEnc: String(row.clientSecretEnc || '') || null,
    refreshEnc: String(row.refreshEnc || '') || null,
    accessEnc: String(row.accessEnc || '') || null,
    expiresAt: row.expiresAt ? String(row.expiresAt) : null,
  }
}

export async function saveMautic(userId: string, brandId: string, input: {
  baseUrl: string
  authMode: 'basic' | 'oauth2'
  username?: string
  password?: string
  clientId?: string
  clientSecret?: string
}) {
  await assertPublicHttpUrl(input.baseUrl)
  const existing = await findMautic(userId, brandId)
  const data = {
    baseUrl: input.baseUrl.replace(/\/$/, ''),
    authMode: input.authMode,
    username: input.username || '',
    clientId: input.clientId || '',
    ...(input.password ? { passwordEnc: encrypt(input.password) } : {}),
    ...(input.clientSecret ? { clientSecretEnc: encrypt(input.clientSecret) } : {}),
  }
  if (existing) await updateRecord('mautic_connections', existing.id, data)
  else {
    await createRecord('mautic_connections', {
      user: userId,
      brand: brandId,
      passwordEnc: input.password ? encrypt(input.password) : '',
      clientSecretEnc: input.clientSecret ? encrypt(input.clientSecret) : '',
      refreshEnc: '',
      accessEnc: '',
      ...data,
    })
  }
}

export async function mauticFetch(userId: string, brandId: string, path: string, init: RequestInit = {}) {
  const connection = await findMautic(userId, brandId)
  if (!connection) throw createError({ statusCode: 400, statusMessage: 'Mautic is nog niet gekoppeld' })
  const headers = new Headers(init.headers)
  headers.set('accept', 'application/json')
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
  const token = await accessToken(connection)
  if (token) headers.set('authorization', `Bearer ${token}`)
  else if (connection.passwordEnc) headers.set('authorization', `Basic ${Buffer.from(`${connection.username}:${decrypt(connection.passwordEnc)}`).toString('base64')}`)
  const response = await fetchPublic(`${connection.baseUrl}/api/${path.replace(/^\//, '')}`, {
    method: init.method,
    headers,
    body: typeof init.body === 'string' ? init.body : undefined,
    timeoutMs: 30_000,
    maxBytes: 2_000_000,
  })
  const text = response.text
  let data: Record<string, unknown> = {}
  try {
    data = text ? JSON.parse(text) as Record<string, unknown> : {}
  }
  catch {
    data = { raw: text.slice(0, 400) }
  }
  if (!response.ok) {
    const message = typeof data.errors === 'object' && data.errors ? JSON.stringify(data.errors).slice(0, 400) : text.slice(0, 400)
    throw createError({ statusCode: 502, statusMessage: message || 'Mautic weigerde het verzoek' })
  }
  return data
}

async function accessToken(connection: MauticConnection) {
  if (connection.authMode !== 'oauth2') return ''
  if (connection.accessEnc && connection.expiresAt && new Date(connection.expiresAt).getTime() > Date.now() + 30_000) return decrypt(connection.accessEnc)
  if (!connection.clientId || !connection.clientSecretEnc || !connection.passwordEnc) return ''
  const body = new URLSearchParams({
    grant_type: 'password',
    client_id: connection.clientId,
    client_secret: decrypt(connection.clientSecretEnc),
    username: connection.username,
    password: decrypt(connection.passwordEnc),
  })
  const response = await fetchPublic(`${connection.baseUrl}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    timeoutMs: 20_000,
    maxBytes: 200_000,
  })
  const data = JSON.parse(response.text || '{}') as { access_token?: string, refresh_token?: string, expires_in?: number }
  if (!response.ok || !data.access_token) throw createError({ statusCode: 502, statusMessage: 'Mautic-login mislukt' })
  await updateRecord('mautic_connections', connection.id, {
    accessEnc: encrypt(data.access_token),
    refreshEnc: data.refresh_token ? encrypt(data.refresh_token) : connection.refreshEnc || '',
    expiresAt: new Date(Date.now() + (data.expires_in || 3600) * 1000).toISOString(),
  })
  return data.access_token
}
