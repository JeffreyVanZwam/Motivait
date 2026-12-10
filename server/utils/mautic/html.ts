import type { FlowEmail, MailBlock } from '~~/shared/flows'
import { signValue } from '../crypto'
import { getOwnedMedia } from '../media'

export function renderMailHtml(input: {
  email: FlowEmail
  color: string
  logoUrl?: string | null
  appUrl: string
  sample: boolean
}) {
  const color = /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : '#1F6B4A'
  const blocks = input.email.blocks.map(block => blockHtml(block, input.appUrl, color)).join('')
  const logo = input.logoUrl ? `<img src="${escapeAttr(input.logoUrl)}" alt="" width="120" style="display:block;border:0">` : ''
  const html = `<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Georgia,serif;color:#1c1915">
<div style="display:none;max-height:0;overflow:hidden">${escapeText(show(input.email.preheader, input.sample))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fff;border-radius:16px">
<tr><td style="padding:28px 32px;background:${color}">${logo}</td></tr>
<tr><td style="padding:32px">${blocks}</td></tr>
</table></td></tr></table></body></html>`
  return input.sample ? sampleTokens(html) : html
}

export function plainFromEmail(email: FlowEmail) {
  return [email.subject, email.preheader, ...email.blocks.map(blockText)].filter(Boolean).join('\n\n')
}

export async function emailWithOwnedMedia(userId: string, brandId: string, email: FlowEmail) {
  const blocks = []
  for (const block of email.blocks) {
    if (block.type === 'image' && block.mediaId) {
      const media = await getOwnedMedia(userId, block.mediaId, brandId)
      if (!media) continue
    }
    blocks.push(block)
  }
  return { ...email, blocks }
}

export function signedMediaUrl(appUrl: string, mediaId: string) {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 180
  const sig = signValue(`${mediaId}.${exp}`)
  return `${appUrl.replace(/\/$/, '')}/api/media/${mediaId}?exp=${exp}&sig=${encodeURIComponent(sig)}`
}

function blockHtml(block: MailBlock, appUrl: string, color: string) {
  if (block.type === 'heading') return `<h1 style="margin:0 0 16px;font-size:32px;line-height:1.2">${escapeText(block.text)}</h1>`
  if (block.type === 'text') return `<p style="margin:0 0 16px;font-size:18px;line-height:1.5">${escapeText(block.text)}</p>`
  if (block.type === 'button') return `<p style="margin:24px 0"><a href="${escapeAttr(httpUrl(block.url))}" style="background:${color};color:#fff;text-decoration:none;padding:12px 18px;border-radius:999px;display:inline-block">${escapeText(block.label)}</a></p>`
  if (block.type === 'image' && block.mediaId) return `<p style="margin:0 0 16px"><img src="${escapeAttr(signedMediaUrl(appUrl, block.mediaId))}" alt="" width="536" style="width:100%;border:0;border-radius:12px"></p>`
  return ''
}

function blockText(block: MailBlock) {
  if (block.type === 'heading' || block.type === 'text') return block.text
  if (block.type === 'button') return `${block.label} ${block.url}`
  return ''
}

function show(value: string, sample: boolean) {
  return sample ? sampleTokens(value) : value
}

function sampleTokens(value: string) {
  return value
    .replace(/\{contactfield=firstname(?:\|[^}]*)?\}/gi, 'Jan')
    .replace(/\{contactfield=lastname(?:\|[^}]*)?\}/gi, 'Jansen')
    .replace(/\{contactfield=email(?:\|[^}]*)?\}/gi, 'jan@example.com')
}

function escapeText(value: string) {
  return value.replace(/[&<>]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char] || char)
}

function httpUrl(value: string | undefined) {
  try {
    const url = new URL(value || '')
    if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) return '#'
    return url.href
  }
  catch {
    return '#'
  }
}

function escapeAttr(value: string) {
  return escapeText(value).replace(/"/g, '&quot;')
}
