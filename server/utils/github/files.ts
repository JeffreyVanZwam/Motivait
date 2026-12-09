import type { GithubRepo } from '~~/shared/github'
import { githubFetch } from './client'
import { blockedWrite, safeRepoPath } from './paths'

const treeLimit = 800
const readLimit = 80_000

export async function listRepoFiles(token: string, repo: GithubRepo, prefix = '', query = '') {
  const branch = await defaultBranch(token, repo)
  const result = await githubFetch(token, `/repos/${repo.fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`)
  const tree = Array.isArray(result.data.tree) ? result.data.tree as Array<Record<string, unknown>> : []
  const needle = query.trim().toLowerCase()
  const start = prefix.replace(/^\/+|\/+$/g, '')
  const files = tree.flatMap((item) => {
    if (item.type !== 'blob') return []
    const path = String(item.path || '')
    if (start && path !== start && !path.startsWith(`${start}/`)) return []
    if (needle && !path.toLowerCase().includes(needle)) return []
    return [{ path, size: Number(item.size || 0) }]
  })
  return {
    repository: repo.fullName,
    branch,
    total: files.length,
    truncated: Boolean(result.data.truncated) || files.length > treeLimit,
    files: files.slice(0, treeLimit),
  }
}

export async function readRepoFiles(token: string, repo: GithubRepo, paths: string[]) {
  const branch = await defaultBranch(token, repo)
  const files = []
  for (const raw of paths) {
    const path = safeRepoPath(raw)
    if (!path) {
      files.push({ path: raw, error: 'Dit pad is niet toegestaan.' })
      continue
    }
    files.push(await readOne(token, repo.fullName, branch, path))
  }
  return { repository: repo.fullName, branch, files }
}

export async function searchRepo(token: string, repo: GithubRepo, query: string) {
  const cleaned = query.replace(/\b(repo|org|user|filename):/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
  if (cleaned.length < 2) return { error: 'De zoekterm is te kort.' }
  try {
    const result = await githubFetch(
      token,
      `/search/code?q=${encodeURIComponent(`${cleaned} repo:${repo.fullName}`)}&per_page=8`,
      { headers: { accept: 'application/vnd.github.text-match+json' } },
    )
    const items = Array.isArray(result.data.items) ? result.data.items as Array<Record<string, unknown>> : []
    return {
      repository: repo.fullName,
      matches: items.slice(0, 8).map((item) => {
        const matches = Array.isArray(item.text_matches) ? item.text_matches as Array<{ fragment?: string }> : []
        return {
          path: String(item.path || ''),
          fragment: String(matches[0]?.fragment || '').slice(0, 500),
        }
      }),
    }
  }
  catch {
    const listed = await listRepoFiles(token, repo, '', cleaned)
    return {
      repository: repo.fullName,
      matches: listed.files.slice(0, 20).map(file => ({ path: file.path, fragment: '' })),
      note: 'GitHub-codezoeken lukte niet. Dit zijn padnamen die op de zoekterm lijken.',
    }
  }
}

export async function commitRepoFiles(token: string, repo: GithubRepo, input: {
  title: string
  body: string
  files: Array<{ path: string, content: string }>
  deletePaths: string[]
}) {
  if (!repo.canPush) return { error: 'Deze repository is alleen-lezen voor de gekoppelde token.' }
  const files = []
  for (const file of input.files) {
    const path = safeRepoPath(file.path)
    if (!path) return { error: `Pad niet toegestaan: ${file.path}` }
    if (blockedWrite(path)) return { error: `Dit bestand wordt niet weggeschreven: ${path}` }
    if (file.content.includes('\u0000')) return { error: `${path} lijkt geen tekstbestand.` }
    files.push({ path, content: file.content })
  }
  const deletePaths = []
  for (const raw of input.deletePaths) {
    const path = safeRepoPath(raw)
    if (!path || blockedWrite(path)) return { error: `Verwijderen is niet toegestaan: ${raw}` }
    deletePaths.push(path)
  }
  if (!files.length && !deletePaths.length) return { error: 'Geen bestanden om te wijzigen.' }

  const meta = await githubFetch(token, `/repos/${repo.fullName}`)
  const base = String(meta.data.default_branch || repo.defaultBranch || 'main')
  const ref = await githubFetch(token, `/repos/${repo.fullName}/git/ref/heads/${encodeURIComponent(base)}`)
  const parent = String((ref.data.object as { sha?: string } | undefined)?.sha || '')
  if (!parent) return { error: 'De standaardbranch heeft geen commit.' }
  const parentCommit = await githubFetch(token, `/repos/${repo.fullName}/git/commits/${parent}`)
  const baseTree = String((parentCommit.data.tree as { sha?: string } | undefined)?.sha || '')
  const tree: Array<{ path: string, mode: '100644', type: 'blob', sha: string | null }> = []
  for (const file of files) {
    const blob = await githubFetch(token, `/repos/${repo.fullName}/git/blobs`, {
      method: 'POST',
      body: JSON.stringify({ content: file.content, encoding: 'utf-8' }),
    })
    tree.push({ path: file.path, mode: '100644', type: 'blob', sha: String(blob.data.sha || '') })
  }
  for (const path of deletePaths) tree.push({ path, mode: '100644', type: 'blob', sha: null })
  const nextTree = await githubFetch(token, `/repos/${repo.fullName}/git/trees`, {
    method: 'POST',
    body: JSON.stringify({ base_tree: baseTree, tree }),
  })
  const message = input.body ? `${input.title}\n\n${input.body}` : input.title
  const commit = await githubFetch(token, `/repos/${repo.fullName}/git/commits`, {
    method: 'POST',
    body: JSON.stringify({ message: message.slice(0, 4000), tree: String(nextTree.data.sha || ''), parents: [parent] }),
  })
  const branch = branchName(input.title)
  await githubFetch(token, `/repos/${repo.fullName}/git/refs`, {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: String(commit.data.sha || '') }),
  })
  try {
    const pull = await githubFetch(token, `/repos/${repo.fullName}/pulls`, {
      method: 'POST',
      body: JSON.stringify({
        title: input.title.slice(0, 120),
        head: branch,
        base,
        body: input.body.slice(0, 8000),
      }),
    })
    return {
      repository: repo.fullName,
      branch,
      base,
      url: String(pull.data.html_url || ''),
      number: Number(pull.data.number || 0),
    }
  }
  catch (error) {
    const messageText = error instanceof Error ? error.message : 'Pull request aanmaken lukte niet.'
    return {
      repository: repo.fullName,
      branch,
      base,
      url: `https://github.com/${repo.fullName}/compare/${encodeURIComponent(base)}...${encodeURIComponent(branch)}?expand=1`,
      error: messageText,
    }
  }
}

async function defaultBranch(token: string, repo: GithubRepo) {
  const meta = await githubFetch(token, `/repos/${repo.fullName}`)
  return String(meta.data.default_branch || repo.defaultBranch || 'main')
}

async function readOne(token: string, fullName: string, branch: string, path: string) {
  const result = await githubFetch(token, `/repos/${fullName}/contents/${encodePath(path)}?ref=${encodeURIComponent(branch)}`)
  if (Array.isArray(result.data)) {
    const entries = (result.data as Array<{ path?: string, type?: string }>).slice(0, 200)
    return { path, directory: entries.map(item => ({ path: String(item.path || ''), type: String(item.type || '') })) }
  }
  const size = Number(result.data.size || 0)
  if (size > 200_000) return { path, size, truncated: true, content: '', note: 'Bestand is te groot om volledig te lezen.' }
  const encoded = String(result.data.content || '')
  if (!encoded && result.data.git_url) {
    const blob = await githubFetch(token, new URL(String(result.data.git_url)).pathname)
    return decodeContent(path, String(blob.data.content || ''), size)
  }
  return decodeContent(path, encoded, size)
}

function decodeContent(path: string, encoded: string, size: number) {
  const bytes = Buffer.from(encoded.replace(/\n/g, ''), 'base64')
  if (bytes.includes(0)) return { path, size, binary: true }
  const content = bytes.toString('utf8')
  return {
    path,
    size,
    truncated: content.length > readLimit,
    content: content.slice(0, readLimit),
  }
}

function encodePath(path: string) {
  return path.split('/').map(encodeURIComponent).join('/')
}

function branchName(title: string) {
  const slug = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'wijziging'
  const suffix = Math.random().toString(36).slice(2, 6)
  return `developer/${slug}-${suffix}`
}
