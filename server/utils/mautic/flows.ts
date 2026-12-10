import type { FlowEmail, FlowRemote, FlowSpec, FlowStep, MailBlock } from '~~/shared/flows'
import { createRecord, filterOf, listRecords, oneRecord, updateRecord } from '../pb'
import { plainFromEmail } from './html'
import { mauticFetch } from './client'

export type FlowRecord = {
  id: string
  userId: string
  brandId: string
  conversationId: string | null
  name: string
  status: string
  spec: FlowSpec
  remote: FlowRemote
}

export async function listFlows(userId: string, brandId: string, conversationId?: string) {
  const filter = conversationId
    ? await filterOf('user = {:user} && brand = {:brand} && conversation = {:conversation}', { user: userId, brand: brandId, conversation: conversationId })
    : await filterOf('user = {:user} && brand = {:brand}', { user: userId, brand: brandId })
  const rows = await listRecords('mautic_flows', { filter, sort: '-created' })
  return rows.map(mapFlow)
}

export async function findFlow(id: string, userId: string, brandId: string) {
  const row = await oneRecord('mautic_flows', id)
  if (!row) return null
  const flow = mapFlow(row)
  if (flow.userId !== userId || flow.brandId !== brandId) return null
  return flow
}

export async function createFlow(input: { userId: string, brandId: string, conversationId?: string, name: string, spec: FlowSpec }) {
  const row = await createRecord('mautic_flows', {
    user: input.userId,
    brand: input.brandId,
    conversation: input.conversationId || '',
    name: input.name,
    status: 'draft',
    spec: input.spec,
    remote: {},
  })
  return mapFlow(row)
}

export async function saveFlowSpec(id: string, spec: FlowSpec) {
  await updateRecord('mautic_flows', id, { spec })
}

export async function pushEmail(userId: string, brandId: string, flow: FlowRecord, email: FlowEmail, html: string) {
  const remoteId = flow.remote.emailIds?.[email.key]
  const body = {
    name: email.subject.slice(0, 180),
    subject: email.subject,
    customHtml: html,
    plainText: plainFromEmail(email),
    emailType: 'template',
    isPublished: false,
  }
  if (!remoteId) return null
  await mauticFetch(userId, brandId, `emails/${remoteId}/edit`, { method: 'PUT', body: JSON.stringify(body) })
  return remoteId
}

export async function materializeFlow(userId: string, brandId: string, flow: FlowRecord, htmlFor: (email: FlowEmail) => string | Promise<string>) {
  const segmentId = await ensureSegment(userId, brandId, flow.spec)
  const emailIds: Record<string, number> = {}
  for (const email of flow.spec.emails) {
    const created = await mauticFetch(userId, brandId, 'emails/new', {
      method: 'POST',
      body: JSON.stringify({
        name: email.subject.slice(0, 180),
        subject: email.subject,
        customHtml: await htmlFor(email),
        plainText: plainFromEmail(email),
        emailType: 'template',
        isPublished: false,
        template: 'blank',
      }),
    })
    const id = numberId(created.email)
    if (!id) throw createError({ statusCode: 502, statusMessage: 'Mautic gaf geen mail-id terug' })
    emailIds[email.key] = id
  }
  const campaign = await mauticFetch(userId, brandId, 'campaigns/new', {
    method: 'POST',
    body: JSON.stringify(campaignPayload(flow.name, segmentId, flow.spec, emailIds)),
  })
  const campaignId = numberId(campaign.campaign)
  if (!campaignId) throw createError({ statusCode: 502, statusMessage: 'Mautic gaf geen campagne-id terug' })
  const remote: FlowRemote = { campaignId, segmentId, emailIds }
  await updateRecord('mautic_flows', flow.id, { status: 'created', remote, spec: { ...flow.spec, segment: { ...flow.spec.segment, id: segmentId } } })
  return remote
}

export async function publishFlow(userId: string, brandId: string, flow: FlowRecord) {
  if (!flow.remote.campaignId) throw createError({ statusCode: 400, statusMessage: 'De flow staat nog niet in Mautic' })
  await mauticFetch(userId, brandId, `campaigns/${flow.remote.campaignId}/edit`, {
    method: 'PUT',
    body: JSON.stringify({ isPublished: true }),
  })
  await updateRecord('mautic_flows', flow.id, { status: 'active' })
}

async function ensureSegment(userId: string, brandId: string, spec: FlowSpec) {
  if (spec.segment.id) return spec.segment.id
  const filters = spec.segment.filter?.type === 'domain'
    ? [{ glue: 'and', field: 'email', object: 'lead', type: 'email', operator: 'endsWith', filter: spec.segment.filter.value }]
    : spec.segment.filter?.type === 'tag'
      ? [{ glue: 'and', field: 'tags', object: 'lead', type: 'tags', operator: 'in', filter: [spec.segment.filter.value] }]
      : []
  const created = await mauticFetch(userId, brandId, 'segments/new', {
    method: 'POST',
    body: JSON.stringify({ name: spec.segment.name, isPublished: true, filters }),
  })
  const id = numberId(created.list)
  if (!id) throw createError({ statusCode: 502, statusMessage: 'Mautic gaf geen segment-id terug' })
  return id
}

function campaignPayload(name: string, segmentId: number, spec: FlowSpec, emailIds: Record<string, number>) {
  const events = eventsFor(spec.steps, emailIds)
  return {
    name,
    description: 'Aangemaakt vanuit het dashboard, nog niet gepubliceerd.',
    isPublished: false,
    lists: [{ id: segmentId }],
    events,
    canvasSettings: {
      nodes: events.map((event, index) => ({
        id: event.id,
        positionX: 160,
        positionY: 80 + index * 140,
      })),
    },
  }
}

function eventsFor(steps: FlowStep[], emailIds: Record<string, number>) {
  const events: Array<Record<string, unknown>> = []
  let previous: string | null = null
  for (const step of steps) {
    if (step.type === 'email') {
      const id = `new_${step.emailKey}`
      events.push(sendEvent(id, emailIds[step.emailKey], previous, step.waitDays || 0))
      previous = id
      continue
    }
    const decision = `new_open_${step.emailKey}`
    events.push({
      id: decision,
      name: 'Geopend?',
      type: 'email.open',
      eventType: 'decision',
      order: events.length + 1,
      properties: { emails: [emailIds[step.emailKey]] },
      triggerMode: 'immediate',
      parent: previous,
      children: [`new_${step.yesEmailKey}`, `new_${step.noEmailKey}`],
      decisionPath: null,
    })
    events.push(sendEvent(`new_${step.yesEmailKey}`, emailIds[step.yesEmailKey], decision, step.waitDays || 0, 'yes'))
    events.push(sendEvent(`new_${step.noEmailKey}`, emailIds[step.noEmailKey], decision, step.waitDays || 0, 'no'))
    previous = null
  }
  return events
}

function sendEvent(id: string, emailId: number | undefined, parent: string | null, waitDays: number, decisionPath?: string) {
  return {
    id,
    name: 'Verstuur mail',
    type: 'email.send',
    eventType: 'action',
    order: 1,
    properties: { email: emailId, email_type: 'transactional' },
    triggerMode: waitDays > 0 ? 'interval' : 'immediate',
    triggerInterval: waitDays,
    triggerIntervalUnit: 'd',
    parent,
    children: [],
    decisionPath: decisionPath || null,
  }
}

function numberId(value: unknown) {
  if (!value || typeof value !== 'object') return 0
  const id = Number((value as { id?: number }).id)
  return Number.isFinite(id) ? id : 0
}

function mapFlow(row: { id: string, [key: string]: unknown }): FlowRecord {
  const spec = row.spec && typeof row.spec === 'object' ? row.spec as FlowSpec : { segment: { name: 'Segment' }, emails: [], steps: [] }
  const remote = row.remote && typeof row.remote === 'object' ? row.remote as FlowRemote : {}
  return {
    id: row.id,
    userId: String(row.user || ''),
    brandId: String(row.brand || ''),
    conversationId: String(row.conversation || '') || null,
    name: String(row.name || ''),
    status: String(row.status || 'draft'),
    spec: {
      segment: spec.segment || { name: 'Segment' },
      emails: Array.isArray(spec.emails) ? spec.emails : [],
      steps: Array.isArray(spec.steps) ? spec.steps : [],
    },
    remote,
  }
}

export function isMailBlock(value: unknown): value is MailBlock {
  if (!value || typeof value !== 'object') return false
  const block = value as MailBlock
  if (block.type === 'heading' || block.type === 'text') return typeof block.text === 'string'
  if (block.type === 'button') return typeof block.label === 'string' && typeof block.url === 'string'
  if (block.type === 'image') return typeof block.mediaId === 'string'
  return false
}
