import { z } from 'zod'
import { requireBrand } from '../../../utils/scope'
import { apiError, parseInput } from '../../../utils/http'
import { findFlow, pushEmail, saveFlowSpec } from '../../../utils/mautic/flows'
import { getBrand } from '../../../utils/brand'
import { getOwnedMedia } from '../../../utils/media'
import { renderMailHtml } from '../../../utils/mautic/html'

const block = z.union([
  z.object({ type: z.literal('heading'), text: z.string().min(1).max(200) }),
  z.object({ type: z.literal('text'), text: z.string().min(1).max(2000) }),
  z.object({ type: z.literal('button'), label: z.string().min(1).max(80), url: z.string().max(500) }),
  z.object({ type: z.literal('image'), mediaId: z.string().max(40) }),
])

const schema = z.object({
  key: z.string(),
  subject: z.string().min(1).max(180),
  preheader: z.string().max(180).default(''),
  blocks: z.array(block).min(1).max(8),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const id = getRouterParam(event, 'id')
  if (!id) apiError(400, 'Flow ontbreekt')
  const flow = await findFlow(id, user.id, brand.id)
  if (!flow) apiError(404, 'Flow niet gevonden')
  const input = parseInput(schema, await readBody(event))
  for (const block of input.blocks) {
    if (block.type === 'image' && block.mediaId && !await getOwnedMedia(user.id, block.mediaId, brand.id)) {
      apiError(400, 'Bestand hoort niet bij dit merk')
    }
  }
  const emails = flow.spec.emails.map(email => email.key === input.key ? { ...email, ...input } : email)
  if (!emails.some(email => email.key === input.key)) apiError(404, 'Mail niet gevonden')
  const spec = { ...flow.spec, emails }
  await saveFlowSpec(id, spec)
  const email = emails.find(item => item.key === input.key)!
  const view = await getBrand(user.id)
  const appUrl = useRuntimeConfig().public.appUrl || 'http://localhost:3000'
  const html = renderMailHtml({ email, color: view?.color || '#1F6B4A', logoUrl: null, appUrl, sample: false })
  if (flow.remote.emailIds?.[input.key]) await pushEmail(user.id, brand.id, { ...flow, spec }, email, html)
  return { ok: true }
})
