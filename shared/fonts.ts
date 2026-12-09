export type BrandFont = { family: string, href: string }

const genericFamilies = new Set([
  'inherit', 'initial', 'unset', 'revert', 'serif', 'sans-serif', 'monospace', 'system-ui',
  'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'emoji', 'cursive', 'fantasy',
  'math', 'fangsong',
])

export function normalizeFonts(value: unknown): BrandFont[] {
  if (!Array.isArray(value)) return []
  const fonts: BrandFont[] = []
  for (const item of value) {
    if (typeof item === 'string') {
      const family = usableFamily(item)
      if (family) fonts.push({ family, href: '' })
      continue
    }
    if (!item || typeof item !== 'object') continue
    const record = item as { family?: unknown, href?: unknown }
    const family = usableFamily(String(record.family || ''))
    if (!family) continue
    fonts.push({ family, href: safeFontHref(String(record.href || '')) })
  }
  return fonts.slice(0, 4)
}

export function mergeFonts(typed: string, known: unknown): BrandFont[] {
  const previous = normalizeFonts(known)
  return typed.split(',').map(item => item.trim()).filter(Boolean).slice(0, 4).flatMap((family) => {
    const clean = usableFamily(family)
    if (!clean) return []
    const match = previous.find(font => font.family.toLowerCase() === clean.toLowerCase())
    return [{ family: match?.family || clean, href: match?.href || '' }]
  })
}

export function fontFamilies(value: unknown) {
  return normalizeFonts(value).map(font => font.family).join(', ')
}

export function isFontFile(href: string) {
  return /\.(woff2?|ttf|otf)(\?|#|$)/i.test(href)
}

export function fontStylesheetHrefs(fonts: BrandFont[]) {
  return [...new Set(fonts.map(font => font.href).filter(href => href && !isFontFile(href)))]
}

export function fontFaceCss(fonts: BrandFont[]) {
  return fonts.filter(font => font.href && isFontFile(font.href)).map((font) => {
    const family = font.family.replace(/["\\]/g, '')
    const format = /\.woff2(\?|#|$)/i.test(font.href) ? 'woff2' : /\.woff(\?|#|$)/i.test(font.href) ? 'woff' : /\.otf(\?|#|$)/i.test(font.href) ? 'opentype' : 'truetype'
    return `@font-face{font-family:"${family}";src:url("${font.href.replace(/["\\]/g, '')}") format("${format}");font-display:swap;}`
  }).join('')
}

export function googleFontHref(family: string) {
  const clean = usableFamily(family)
  if (!clean) return ''
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(clean).replace(/%20/g, '+')}:wght@400;600;700&display=swap`
}

export function collectBrandFonts(sheets: Array<{ css: string, base: string }>, stylesheets: string[]): BrandFont[] {
  const variables = new Map<string, string>()
  for (const sheet of sheets) {
    for (const match of sheet.css.matchAll(/(--[\w-]+)\s*:\s*([^;}{]+)/g)) {
      if (!variables.has(match[1])) variables.set(match[1], match[2].trim())
    }
  }
  const files = new Map<string, string>()
  const counts = new Map<string, { family: string, count: number }>()
  for (const sheet of sheets) {
    for (const block of sheet.css.match(/@font-face\s*\{[^}]*\}/gi) || []) {
      const declared = block.match(/font-family\s*:\s*([^;}{]+)/i)?.[1] || ''
      const family = firstFamily(declared, variables)
      const sources = [...block.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)].map(item => item[2])
      const file = sources.find(item => isFontFile(item)) || ''
      if (!family || !file || files.has(family.toLowerCase())) continue
      try {
        files.set(family.toLowerCase(), new URL(file, sheet.base).href)
      }
      catch {
        continue
      }
    }
    const used = sheet.css.replace(/@font-face\s*\{[^}]*\}/gi, '')
    for (const match of used.match(/font-family\s*:\s*([^;}{]+)/gi) || []) {
      const family = firstFamily(match.split(':').slice(1).join(':'), variables)
      if (!family) continue
      const key = family.toLowerCase()
      const current = counts.get(key)
      if (current) current.count += 1
      else counts.set(key, { family, count: 1 })
    }
  }
  let ranked = [...counts.values()].sort((left, right) => right.count - left.count).map(item => item.family)
  if (!ranked.length) {
    ranked = [...files.keys()].map(key => {
      const known = [...counts.values()].find(item => item.family.toLowerCase() === key)
      return known?.family || key
    })
  }
  const links = stylesheets.filter(isFontStylesheet)
  return ranked.slice(0, 4).map((family) => ({
    family,
    href: hrefFor(family, files, links),
  }))
}

function hrefFor(family: string, files: Map<string, string>, stylesheets: string[]) {
  const needle = family.toLowerCase().replace(/\s+/g, '')
  const sheet = stylesheets.find((href) => {
    const decoded = decodeURIComponent(href).toLowerCase().replace(/[\s+]/g, '')
    return decoded.includes(needle)
  })
  if (sheet) return sheet
  return files.get(family.toLowerCase()) || ''
}

function firstFamily(value: string, variables: Map<string, string>) {
  const resolved = resolveCss(value, variables)
  for (const part of splitCssList(resolved)) {
    const family = usableFamily(part)
    if (family) return family
  }
  return ''
}

function resolveCss(value: string, variables: Map<string, string>, depth = 0): string {
  if (depth > 6 || !value.includes('var(')) return value
  let result = ''
  for (let index = 0; index < value.length; index += 1) {
    if (value.startsWith('var(', index)) {
      const end = matchingParen(value, index + 3)
      if (end < 0) return result + value.slice(index)
      const inner = splitCssList(value.slice(index + 4, end))
      const name = inner[0]?.trim() || ''
      const fallback = inner.slice(1).join(',').trim()
      const target = name.startsWith('--') ? variables.get(name) || '' : ''
      result += resolveCss(target || fallback, variables, depth + 1)
      index = end
      continue
    }
    result += value[index]
  }
  return result
}

function matchingParen(value: string, open: number) {
  let depth = 1
  for (let index = open + 1; index < value.length; index += 1) {
    if (value[index] === '(') depth += 1
    if (value[index] === ')') depth -= 1
    if (depth === 0) return index
  }
  return -1
}

function splitCssList(value: string) {
  const parts: string[] = []
  let current = ''
  let depth = 0
  for (const char of value) {
    if (char === '(') depth += 1
    if (char === ')' && depth) depth -= 1
    if (char === ',' && depth === 0) {
      parts.push(current.trim())
      current = ''
      continue
    }
    current += char
  }
  if (current.trim()) parts.push(current.trim())
  return parts
}

function usableFamily(value: string) {
  const family = value.trim().replace(/^['"]|['"]$/g, '').trim()
  if (!family || family.length > 80) return ''
  if (/fallback$/i.test(family)) return ''
  if (/var\(|^--|url\(|[<>{}]/.test(family)) return ''
  if (genericFamilies.has(family.toLowerCase())) return ''
  if (!/\p{L}/u.test(family)) return ''
  return family
}

function safeFontHref(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    return url.href
  }
  catch {
    return ''
  }
}

function isFontStylesheet(href: string) {
  return /fonts\.googleapis\.com|use\.typekit\.net|p\.typekit\.net|fontshare\.com|fonts\.adobe\.com|use\.fontawesome\.com/i.test(href)
}
