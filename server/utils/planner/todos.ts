import { readBrainPending } from '../chat/crew'
import { ensureActiveBrand, listCampaigns, listDrafts, listPosts } from '../store'

export type PlannerTodo = { title: string, kind: string }

function clip(value: string) {
  const clean = value.replace(/\s+/g, ' ').trim()
  return clean.length > 90 ? `${clean.slice(0, 89)}…` : clean
}

export async function plannerTodos(userId: string): Promise<{ todos: PlannerTodo[], progress: string }> {
  const brand = await ensureActiveBrand(userId)
  if (!brand) return { todos: [], progress: 'Geen actief merk.' }
  const [posts, drafts, campaigns, pending] = await Promise.all([
    listPosts(userId, brand.id, 80).catch(() => []),
    listDrafts(userId, brand.id).catch(() => []),
    listCampaigns(userId, brand.id).catch(() => []),
    readBrainPending(brand.id).catch(() => null),
  ])
  const todos: PlannerTodo[] = []
  if (pending?.question || pending?.value) {
    todos.push({ title: clip(String(pending.question || pending.value || 'Brain-voorstel')), kind: 'brain' })
  }
  for (const post of posts) {
    if (post.status === 'failed') todos.push({ title: clip(post.angle || post.body || 'Mislukte post'), kind: 'social-failed' })
    else if (post.status === 'draft') todos.push({ title: clip(post.angle || post.body || 'Social concept'), kind: 'social-draft' })
  }
  for (const draft of drafts) todos.push({ title: clip(draft.title || 'Artikelconcept'), kind: 'article' })
  for (const campaign of campaigns) {
    if (campaign.status === 'draft') todos.push({ title: clip(campaign.name || 'Campagneconcept'), kind: 'campaign' })
  }
  const published = posts.filter(post => post.status === 'published').length
  const scheduled = posts.filter(post => post.status === 'scheduled').length
  const progress = `${published} posts gepubliceerd, ${scheduled} posts ingepland, ${todos.length} openstaande taken.`
  return { todos: todos.slice(0, 8), progress }
}
