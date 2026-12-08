import { requireUser } from '../../../utils/auth'
import { apiError } from '../../../utils/http'
import { beginGoogleAuth, googleConfigured } from '../../../utils/planner/google'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  if (!googleConfigured()) apiError(400, 'Zet GOOGLE_CLIENT_ID en GOOGLE_CLIENT_SECRET in .env')
  const locale = getQuery(event).locale === 'en' ? 'en' : 'nl'
  setCookie(event, 'planner_oauth_locale', locale, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600 })
  return sendRedirect(event, beginGoogleAuth(event, user.id))
})
