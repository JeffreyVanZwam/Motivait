import * as cheerio from 'cheerio'
import { fetchPublic } from '../publicUrl'

export async function searchPublic(query: string, siteUrl?: string | null) {
  const findings: Array<{ title: string, url: string, snippet: string }> = []
  if (siteUrl) {
    const page = await readPage(siteUrl)
    if (page) findings.push(page)
  }
  try {
    const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(12_000),
      headers: { 'user-agent': 'MarketingDashboardBot/1.0', accept: 'text/html' },
    })
    if (response.ok) {
      const $ = cheerio.load(await response.text())
      $('.result').each((_, element) => {
        if (findings.length >= 6) return
        const title = $(element).find('.result__a').text().replace(/\s+/g, ' ').trim()
        const url = $(element).find('.result__a').attr('href') || ''
        const snippet = $(element).find('.result__snippet').text().replace(/\s+/g, ' ').trim()
        if (title && snippet) findings.push({ title, url, snippet: snippet.slice(0, 400) })
      })
    }
  }
  catch {
    findings.push({ title: 'Zoeken', url: '', snippet: 'De publieke zoekpagina was niet bereikbaar.' })
  }
  return findings
}

async function readPage(url: string) {
  try {
    const result = await fetchPublic(url, {
      timeoutMs: 12_000,
      maxBytes: 400_000,
      headers: { 'user-agent': 'MarketingDashboardBot/1.0', accept: 'text/html' },
    })
    if (!result.ok || !result.text) return null
    const $ = cheerio.load(result.text)
    $('script, style, noscript').remove()
    const text = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 1200)
    if (!text) return null
    return { title: $('title').text().trim() || url, url: result.url.href, snippet: text }
  }
  catch {
    return null
  }
}
