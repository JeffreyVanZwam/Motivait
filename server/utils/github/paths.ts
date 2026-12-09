export function safeRepoPath(value: string) {
  const path = value.replace(/\\/g, '/').replace(/^\/+/, '').trim()
  if (!path || path.length > 240) return ''
  const parts = path.split('/')
  if (parts.some(part => !part || part === '.' || part === '..')) return ''
  if (path === '.git' || path.startsWith('.git/')) return ''
  return path
}

export function blockedWrite(path: string) {
  const lower = path.toLowerCase()
  if (lower === '.env' || lower.endsWith('/.env')) return true
  if (/(^|\/)\.env\.(local|production|development|test)$/.test(lower)) return true
  if (lower === '.github/workflows' || lower.startsWith('.github/workflows/')) return true
  if (/(^|\/)id_rsa$/.test(lower)) return true
  if (lower.endsWith('.pem') || lower.endsWith('.p12')) return true
  return false
}
