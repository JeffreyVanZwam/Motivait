import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { dayBounds } from '~~/shared/planner'
import { decrypt, encrypt, signValue, verifyValue } from '../crypto'
import { appBaseUrl } from '../http'
import { readSettings, saveGoogle } from './records'

const scope = 'https://www.googleapis.com/auth/calendar.readonly'
const stateCookie = 'planner_oauth_state'

export type GoogleEvent = {
  id: string
  title: string
  startsAt: string | null
  endsAt: string | null
  allDay: boolean
  startDate: string | null
  endDate: string | null
}

export function googleConfigured() {
  const config = useRuntimeConfig()
  return Boolean(config.googleClientId && config.googleClientSecret)
}

function credentials() {
  const config = useRuntimeConfig()
  return {
    clientId: String(config.googleClientId || ''),
    clientSecret: String(config.googleClientSecret || ''),
  }
}

export function googleRedirectUri() {
  return `${appBaseUrl()}/api/planner/google/callback`
}

export function beginGoogleAuth(event: H3Event, userId: string) {
  const nonce = randomBytes(16).toString('base64url')
  const payload = `${userId}.${nonce}`
  setCookie(event, stateCookie, `${payload}.${signValue(payload)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  })
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  const { clientId } = credentials()
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', googleRedirectUri())
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', scope)
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent')
  url.searchParams.set('state', payload)
  return url.toString()
}

export function readGoogleState(event: H3Event, state: string) {
  const cookie = getCookie(event, stateCookie) || ''
  deleteCookie(event, stateCookie, { path: '/' })
  const [userId, nonce, signature] = cookie.split('.')
  const payload = `${userId}.${nonce}`
  if (!userId || !nonce || !signature || state !== payload || !verifyValue(payload, signature)) return ''
  return userId
}

export async function exchangeGoogleCode(code: string) {
  const { clientId, clientSecret } = credentials()
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: googleRedirectUri(),
    grant_type: 'authorization_code',
  })
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  })
  const data = await response.json() as { refresh_token?: string, access_token?: string, error?: string }
  if (!response.ok || !data.refresh_token) {
    throw createError({ statusCode: 400, statusMessage: 'Google gaf geen toestemming om de agenda te lezen' })
  }
  return data.refresh_token
}

async function accessToken(refreshToken: string) {
  const { clientId, clientSecret } = credentials()
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
  })
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  })
  const data = await response.json() as { access_token?: string, error?: string }
  if (!response.ok || !data.access_token) {
    const invalid = data.error === 'invalid_grant'
    return { token: '', invalid }
  }
  return { token: data.access_token, invalid: false }
}

export async function googleIdentity(refreshToken: string) {
  const access = await accessToken(refreshToken)
  if (!access.token) return ''
  const response = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList/primary', {
    headers: { authorization: `Bearer ${access.token}` },
  })
  if (!response.ok) return ''
  const data = await response.json() as { id?: string, summary?: string }
  return data.id || data.summary || ''
}

export async function connectGoogle(userId: string, refreshToken: string) {
  const email = await googleIdentity(refreshToken)
  await saveGoogle(userId, {
    refreshEnc: encrypt(refreshToken),
    email,
    calendarId: 'primary',
  })
  return email
}

export async function disconnectGoogle(userId: string) {
  await saveGoogle(userId, { refreshEnc: '', email: '', calendarId: '' })
}

export async function readGoogleEvents(userId: string, day = new Date()) {
  const { start, end } = dayBounds(day)
  return readGoogleSpan(userId, start, end)
}

export async function readGoogleSpan(userId: string, start: Date, end: Date): Promise<{ events: GoogleEvent[], error: string }> {
  const settings = await readSettings(userId)
  if (!settings?.googleRefreshEnc) return { events: [], error: '' }
  let refresh = ''
  try {
    refresh = decrypt(settings.googleRefreshEnc)
  }
  catch {
    return { events: [], error: 'De opgeslagen Google-koppeling is onleesbaar' }
  }
  try {
    return await loadGoogleEvents(refresh, settings.googleCalendarId || 'primary', userId, start, end)
  }
  catch {
    return { events: [], error: 'De agenda kon niet worden gelezen' }
  }
}

async function loadGoogleEvents(refresh: string, calendar: string, userId: string, start: Date, end: Date): Promise<{ events: GoogleEvent[], error: string }> {
  const access = await accessToken(refresh)
  if (!access.token) {
    if (access.invalid) await disconnectGoogle(userId)
    return { events: [], error: 'Google Agenda is niet meer gekoppeld. Verbind opnieuw in de instellingen.' }
  }
  const calendarId = encodeURIComponent(calendar)
  const events: GoogleEvent[] = []
  let pageToken = ''
  for (let page = 0; page < 3; page += 1) {
    const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`)
    url.searchParams.set('timeMin', start.toISOString())
    url.searchParams.set('timeMax', end.toISOString())
    url.searchParams.set('singleEvents', 'true')
    url.searchParams.set('orderBy', 'startTime')
    url.searchParams.set('maxResults', '250')
    if (pageToken) url.searchParams.set('pageToken', pageToken)
    const response = await fetch(url, { headers: { authorization: `Bearer ${access.token}` } })
    if (!response.ok) return { events: [], error: 'De agenda kon niet worden gelezen' }
    const data = await response.json() as {
      nextPageToken?: string
      items?: Array<{ id?: string, summary?: string, start?: { dateTime?: string, date?: string }, end?: { dateTime?: string, date?: string }, status?: string }>
    }
    for (const item of data.items || []) {
      if (item.status === 'cancelled' || !item.id) continue
      const allDay = Boolean(item.start?.date && !item.start.dateTime)
      const event = {
        id: String(item.id),
        title: String(item.summary || 'Bezig'),
        startsAt: item.start?.dateTime || null,
        endsAt: item.end?.dateTime || null,
        allDay,
        startDate: allDay ? item.start?.date || null : null,
        endDate: allDay ? item.end?.date || null : null,
      }
      if (event.allDay ? event.startDate : event.startsAt && event.endsAt) events.push(event)
    }
    pageToken = data.nextPageToken || ''
    if (!pageToken) break
  }
  return { events, error: '' }
}
