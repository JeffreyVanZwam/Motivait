import { requireUser } from '../../../utils/auth'
import { appBaseUrl } from '../../../utils/http'
import { connectGoogle, exchangeGoogleCode, readGoogleState } from '../../../utils/planner/google'

export default defineEventHandler(async (event) => {
  const locale = getCookie(event, 'planner_oauth_locale') === 'en' ? 'en' : 'nl'
  deleteCookie(event, 'planner_oauth_locale', { path: '/' })
  const prefix = locale === 'en' ? '/en' : ''
  const target = (google: string) => `${appBaseUrl()}${prefix}/settings?tab=planner&google=${encodeURIComponent(google)}`
  const query = getQuery(event)
  if (query.error) return sendRedirect(event, target('denied'))
  try {
    const user = await requireUser(event)
    const state = String(query.state || '')
    const stateUser = readGoogleState(event, state)
    if (!query.code || !stateUser || stateUser !== user.id) return sendRedirect(event, target('state'))
    await connectGoogle(user.id, await exchangeGoogleCode(String(query.code)))
    return sendRedirect(event, target('connected'))
  }
  catch {
    return sendRedirect(event, target('failed'))
  }
})
