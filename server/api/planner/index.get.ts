import { requireUser } from '../../utils/auth'
import { googleConfigured, googleRedirectUri } from '../../utils/planner/google'
import { ensureSettings } from '../../utils/planner/records'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const settings = await ensureSettings(user.id)
  return {
    hours: settings.hours,
    google: {
      configured: googleConfigured(),
      connected: Boolean(settings.googleRefreshEnc),
      email: settings.googleEmail || null,
      redirect: googleRedirectUri(),
    },
  }
})
