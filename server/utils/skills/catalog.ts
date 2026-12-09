import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export type StandardSkill = {
  slug: string
  name: string
  description: string
}

const extras: Record<string, string> = {
  image: 'In deze app maak je beelden met de tool composeVisual en bestaande bibliotheekfoto’s. Geen externe beeldgenerator.',
  video: 'In deze app schrijf je alleen een draaiboek. Video renderen kan niet.',
  sms: 'Er is geen SMS- of WhatsApp-gateway. Geef alleen tekst en de regels.',
  'marketing-loops': 'Er is geen planner die deze lus automatisch uitvoert.',
  'product-marketing': 'Positionering hoort in het Brain-dossier. Laat de hoofdagent stageBrain gebruiken en wacht op bevestiging van de gebruiker.',
  'conversion-tracking': 'Voer geen scripts uit. Beschrijf de controle in woorden.',
  'reverse-engineer-marketing': 'Voer geen sloop-script uit. Volg de werkwijze in tekst.',
}

export function skillsRoot() {
  const fromSource = fileURLToPath(new URL('../../skills/standard', import.meta.url))
  if (existsSync(fromSource)) return fromSource
  return resolve(process.cwd(), 'server/skills/standard')
}

export function listStandardSkills(): StandardSkill[] {
  const root = skillsRoot()
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && existsSync(resolve(root, entry.name, 'SKILL.md')))
    .map(entry => readMeta(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function skillTitle(slug: string) {
  const skill = readStandardSkill(slug)
  if (!skill) return ''
  const heading = skill.body.match(/^#\s+(.+)$/m)?.[1]?.replace(/[#*`]/g, '').trim()
  return heading || skill.name
}

export function readStandardSkill(slug: string) {
  const safe = safeSlug(slug)
  const file = resolve(skillsRoot(), safe, 'SKILL.md')
  if (!existsSync(file)) return null
  const raw = readFileSync(file, 'utf8')
  const meta = frontmatter(raw)
  return {
    slug: safe,
    name: meta.name || safe,
    description: meta.description || '',
    body: adapt(safe, stripFrontmatter(raw)),
  }
}

export function readSkillReference(slug: string, name: string) {
  const safe = safeSlug(slug)
  const fileName = name.replace(/\\/g, '/').split('/').pop() || ''
  if (!/^[\w.-]+\.md$/.test(fileName)) return null
  const root = resolve(skillsRoot(), safe)
  const file = resolve(root, 'references', fileName)
  if (!file.startsWith(root + sep) || !existsSync(file)) return null
  return adapt(safe, readFileSync(file, 'utf8')).slice(0, 8000)
}

export function skillPrompt(slugs: string[], limit = 7000) {
  const parts: string[] = []
  let used = 0
  for (const slug of slugs) {
    const skill = readStandardSkill(slug)
    if (!skill) continue
    const room = limit - used
    if (room < 80) break
    const chunk = `## ${skill.name}\n${skill.body}`.slice(0, Math.min(1400, room))
    parts.push(chunk)
    used += chunk.length
  }
  return parts.join('\n\n')
}

function readMeta(slug: string): StandardSkill {
  const file = resolve(skillsRoot(), slug, 'SKILL.md')
  const meta = frontmatter(readFileSync(file, 'utf8'))
  return { slug, name: meta.name || slug, description: meta.description || '' }
}

function frontmatter(raw: string) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  const body = match?.[1]
  if (!body) return { name: '', description: '' }
  const name = body.match(/^name:\s*"?([^"\n]+)"?/m)?.[1]?.trim() || ''
  const description = body.match(/^description:\s*"([\s\S]*?)"/m)?.[1]?.replace(/\s+/g, ' ').trim() || ''
  return { name, description }
}

function stripFrontmatter(raw: string) {
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim()
}

function adapt(slug: string, text: string) {
  const rewritten = text
    .replace(/\.agents\/product-marketing\.md/g, 'het Brain-dossier van het merk')
    .replace(/\.claude\/product-marketing\.md/g, 'het Brain-dossier van het merk')
    .replace(/product-marketing-context\.md/g, 'het Brain-dossier')
    .replace(/\.agents\/brand\.md/g, 'de merkkleuren, het logo en de bibliotheek')
    .replace(/\.agents\/design\.md/g, 'de merkkleuren, het logo en de bibliotheek')
  const extra = extras[slug]
  return extra ? `${rewritten}\n\n${extra}` : rewritten
}

function safeSlug(slug: string) {
  if (!/^[\w-]+$/.test(slug)) return ''
  return slug
}
