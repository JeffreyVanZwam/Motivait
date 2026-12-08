import sharp from 'sharp'
import { studioSizes, type StudioTemplate } from '~~/shared/flows'

export async function renderStudioCard(input: {
  template: StudioTemplate
  headline: string
  body: string
  color: string
  photo?: Buffer | null
}) {
  const size = studioSizes[input.template]
  const color = /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : '#1F6B4A'
  const base = sharp({
    create: { width: size.width, height: size.height, channels: 3, background: color },
  })
  const layers: Array<{ input: Buffer, top: number, left: number }> = []
  if (input.photo) {
    const photoHeight = Math.round(size.height * (input.template === 'story' ? 0.62 : 0.58))
    const photo = await sharp(input.photo).resize(size.width, photoHeight, { fit: 'cover' }).png().toBuffer()
    layers.push({ input: photo, top: 0, left: 0 })
  }
  layers.push({
    input: Buffer.from(overlay(size.width, size.height, input.headline, input.body, Boolean(input.photo))),
    top: 0,
    left: 0,
  })
  return base.composite(layers).png().toBuffer()
}

function overlay(width: number, height: number, headline: string, body: string, hasPhoto: boolean) {
  const title = wrap(headline, width > 1000 ? 28 : 22).slice(0, 4)
  const copy = wrap(body, width > 1000 ? 42 : 32).slice(0, 4)
  const titleSize = Math.round(width / 16)
  const bodySize = Math.round(width / 32)
  const start = hasPhoto ? Math.round(height * 0.68) : Math.round(height * 0.28)
  const titleLines = title.map((line, index) => `<text x="${Math.round(width * 0.08)}" y="${start + index * (titleSize + 12)}" font-size="${titleSize}" font-family="sans-serif" font-weight="700" fill="#ffffff">${escapeXml(line)}</text>`).join('')
  const bodyStart = start + title.length * (titleSize + 12) + 28
  const bodyLines = copy.map((line, index) => `<text x="${Math.round(width * 0.08)}" y="${bodyStart + index * (bodySize + 10)}" font-size="${bodySize}" font-family="sans-serif" fill="#ffffff">${escapeXml(line)}</text>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${titleLines}${bodyLines}</svg>`
}

function wrap(value: string, size: number) {
  const words = value.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (next.length > size && current) {
      lines.push(current)
      current = word
    }
    else current = next
  }
  if (current) lines.push(current)
  return lines
}

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char] || char)
}
