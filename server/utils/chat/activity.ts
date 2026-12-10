export type ChatStreamEvent = {
  type: 'status' | 'text' | 'error' | 'done'
  text: string
}

type Locale = 'nl' | 'en'

export function encodeEvent(event: ChatStreamEvent) {
  return `${JSON.stringify(event)}\n`
}

export function preparingText(locale: Locale) {
  return locale === 'en' ? 'Preparing the conversation' : 'Het gesprek aan het voorbereiden'
}

export function thinkingText(locale: Locale) {
  return locale === 'en' ? 'Thinking' : 'Aan het nadenken'
}

export function writingText(locale: Locale) {
  return locale === 'en' ? 'Writing the answer' : 'Het antwoord aan het schrijven'
}

export function activityText(locale: Locale, toolName: string, input: unknown) {
  const value = input && typeof input === 'object' ? input as Record<string, unknown> : {}
  const text = (key: string) => typeof value[key] === 'string' ? value[key].trim() : ''
  const list = (key: string) => Array.isArray(value[key]) ? value[key].filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : []
  const clip = (item: string, max = 90) => item.length > max ? `${item.slice(0, max - 1)}…` : item
  const quoted = (item: string) => `“${clip(item)}”`
  const paths = list('paths').map(item => clip(item, 60))
  const pathLabel = paths.length > 3 ? `${paths.slice(0, 3).join(', ')}…` : paths.join(', ')
  const nl = locale !== 'en'
  const agent = text('slug') || text('agentSlug')
  switch (toolName) {
    case 'searchWeb':
      return text('query')
        ? (nl ? `Op het internet aan het zoeken naar ${quoted(text('query'))}` : `Searching the web for ${quoted(text('query'))}`)
        : (nl ? 'Op het internet aan het zoeken' : 'Searching the web')
    case 'listRepoFiles': {
      const where = text('prefix') || text('query')
      return where
        ? (nl ? `Bestanden aan het bekijken in ${clip(where)}` : `Looking through files in ${clip(where)}`)
        : (nl ? 'De bestanden in de repository aan het bekijken' : 'Looking through the repository files')
    }
    case 'readRepoFile':
      return pathLabel
        ? (nl ? `Code aan het lezen: ${pathLabel}` : `Reading code: ${pathLabel}`)
        : (nl ? 'Code aan het lezen' : 'Reading code')
    case 'searchRepo':
      return text('query')
        ? (nl ? `In de code aan het zoeken naar ${quoted(text('query'))}` : `Searching the code for ${quoted(text('query'))}`)
        : (nl ? 'In de code aan het zoeken' : 'Searching the code')
    case 'commitRepoFiles': {
      const files = list('files').length
        ? list('files')
        : (Array.isArray(value.files) ? value.files.flatMap(file => file && typeof file === 'object' && typeof (file as { path?: unknown }).path === 'string' ? [(file as { path: string }).path] : []) : [])
      const label = files.length ? files.slice(0, 3).map(item => clip(item, 60)).join(', ') : text('title')
      return label
        ? (nl ? `Wijzigingen aan het opslaan: ${clip(label, 120)}` : `Saving changes: ${clip(label, 120)}`)
        : (nl ? 'Wijzigingen aan het opslaan' : 'Saving changes')
    }
    case 'readSkillReference':
      return text('name')
        ? (nl ? `Naslag aan het lezen: ${clip(text('slug') ? `${text('slug')}/${text('name')}` : text('name'))}` : `Reading a reference: ${clip(text('slug') ? `${text('slug')}/${text('name')}` : text('name'))}`)
        : (nl ? 'Naslag aan het lezen' : 'Reading a reference')
    case 'askAgent':
      return agent
        ? (nl ? `${clip(agent)} aan het vragen` : `Asking ${clip(agent)}`)
        : (nl ? 'Een specialist aan het vragen' : 'Asking a specialist')
    case 'startCouncil': {
      const slugs = list('slugs')
      return slugs.length
        ? (nl ? `Specialisten aan het raadplegen: ${slugs.map(item => clip(item, 40)).join(', ')}` : `Consulting specialists: ${slugs.map(item => clip(item, 40)).join(', ')}`)
        : (nl ? 'Specialisten aan het raadplegen' : 'Consulting specialists')
    }
    case 'stageBrain':
      return nl ? 'Een Brain-voorstel aan het klaarzetten' : 'Preparing a Brain suggestion'
    case 'composeVisual':
      return text('headline')
        ? (nl ? `Een beeld aan het maken: ${quoted(text('headline'))}` : `Making an image: ${quoted(text('headline'))}`)
        : (nl ? 'Een beeld aan het maken' : 'Making an image')
    case 'listInbox':
      return nl ? 'De inbox aan het lezen' : 'Reading the inbox'
    case 'readMail':
      return nl ? 'Een mail aan het lezen' : 'Reading an email'
    case 'listAgents':
      return nl ? 'De agents aan het bekijken' : 'Looking through the agents'
    case 'createAgent':
      return text('name')
        ? (nl ? `Een agent aan het maken: ${quoted(text('name'))}` : `Creating an agent: ${quoted(text('name'))}`)
        : (nl ? 'Een agent aan het maken' : 'Creating an agent')
    case 'updateAgent':
      return agent
        ? (nl ? `${clip(agent)} aan het bijwerken` : `Updating ${clip(agent)}`)
        : (nl ? 'Een agent aan het bijwerken' : 'Updating an agent')
    case 'listSkills':
      return nl ? 'De skills aan het bekijken' : 'Looking through the skills'
    case 'createSkill':
      return text('name')
        ? (nl ? `Een skill aan het schrijven: ${quoted(text('name'))}` : `Writing a skill: ${quoted(text('name'))}`)
        : (nl ? 'Een skill aan het schrijven' : 'Writing a skill')
    case 'assignSkill':
      return nl ? 'Een skill aan het koppelen' : 'Assigning a skill'
    case 'listMauticSegments':
      return nl ? 'Mautic-segmenten aan het ophalen' : 'Loading Mautic segments'
    case 'proposeMauticFlow':
      return text('name')
        ? (nl ? `Een flow aan het ontwerpen: ${quoted(text('name'))}` : `Designing a flow: ${quoted(text('name'))}`)
        : (nl ? 'Een flow aan het ontwerpen' : 'Designing a flow')
    case 'createMauticFlow':
      return nl ? 'Een flow aan het aanmaken in Mautic' : 'Creating a flow in Mautic'
    case 'activateMauticFlow':
      return nl ? 'Een flow aan het publiceren' : 'Publishing a flow'
    case 'listAccounts':
      return nl ? 'Gekoppelde accounts aan het bekijken' : 'Looking through connected accounts'
    case 'getRecentPosts':
      return nl ? 'Recente posts aan het lezen' : 'Reading recent posts'
    case 'proposePost':
      return nl ? 'Een conceptpost aan het opslaan' : 'Saving a draft post'
    case 'listArticles':
      return nl ? 'Bestaande artikelen aan het lezen' : 'Reading existing articles'
    case 'saveArticleDraft':
      return text('title')
        ? (nl ? `Een artikelconcept aan het opslaan: ${quoted(text('title'))}` : `Saving an article draft: ${quoted(text('title'))}`)
        : (nl ? 'Een artikelconcept aan het opslaan' : 'Saving an article draft')
    case 'listKanban':
      return nl ? 'Het Kanban-bord aan het lezen' : 'Reading the Kanban board'
    case 'moveKanbanCard':
      return nl ? 'Een Kanban-kaart aan het verplaatsen' : 'Moving a Kanban card'
    case 'createKanbanCard':
      return text('title')
        ? (nl ? `Een Kanban-kaart aan het maken: ${quoted(text('title'))}` : `Adding a Kanban card: ${quoted(text('title'))}`)
        : (nl ? 'Een Kanban-kaart aan het maken' : 'Adding a Kanban card')
    case 'updateKanbanCard':
      return nl ? 'Een Kanban-kaart aan het bijwerken' : 'Updating a Kanban card'
    case 'saveOutreachPlan':
      return text('name')
        ? (nl ? `Een mailreeks aan het opslaan: ${quoted(text('name'))}` : `Saving an email sequence: ${quoted(text('name'))}`)
        : (nl ? 'Een mailreeks aan het opslaan' : 'Saving an email sequence')
    default:
      return nl ? `Bezig met ${clip(toolName, 60)}` : `Running ${clip(toolName, 60)}`
  }
}

export function toolFailureText(locale: Locale, message: string) {
  const detail = message.trim().slice(0, 280)
  return locale === 'en' ? `This step failed: ${detail}` : `Deze stap mislukte: ${detail}`
}

export function problemOf(output: unknown) {
  if (!output || typeof output !== 'object' || !('error' in output)) return ''
  const error = (output as { error?: unknown }).error
  return typeof error === 'string' ? error.trim() : ''
}

export function stopText(locale: Locale, reason: unknown) {
  const message = reason instanceof Error ? `${reason.name} ${reason.message}` : typeof reason === 'string' ? reason : ''
  const timedOut = /timeout|timed out/i.test(message)
  const cancelled = timedOut || /abort/i.test(message)
  if (locale === 'en') {
    if (timedOut) return 'Stopped: this took longer than twenty minutes, so the run was cancelled before an answer was ready.'
    if (cancelled) return 'Stopped: the run was cancelled before an answer was ready.'
    return message ? `Stopped before an answer was ready. ${message.slice(0, 280)}` : 'Stopped before an answer was ready.'
  }
  if (timedOut) return 'Gestopt: dit duurde langer dan twintig minuten, dus de run is afgebroken voordat er een antwoord was.'
  if (cancelled) return 'Gestopt: de run is afgebroken voordat er een antwoord was.'
  return message ? `Gestopt voordat er een antwoord was. ${message.slice(0, 280)}` : 'Gestopt voordat er een antwoord was.'
}

export function unfinishedText(locale: Locale, steps: number, problem: string) {
  if (locale === 'en') {
    const limit = `Stopped after ${steps} steps, before the answer was finished.`
    return problem ? `${limit} ${problem.slice(0, 280)}` : limit
  }
  const limit = `Gestopt na ${steps} stappen, voordat het antwoord af was.`
  return problem ? `${limit} ${problem.slice(0, 280)}` : limit
}
