import {
  defaultKanbanLanes,
  isDefaultLane,
  kanbanBoardSchema,
  kanbanCardCap,
  kanbanColumnCap,
  laneTitle,
  type KanbanBoard,
  type KanbanCard,
} from '~~/shared/kanban'
import { apiError } from '../http'
import { createRecord, filterOf, listRecords, removeRecord, updateRecord } from '../pb'

type ColumnRow = { id: string, key?: string, title?: string, position?: number }
type CardRow = { id: string, column?: string, title?: string, body?: string, position?: number }

export async function readBoard(userId: string, brandId: string): Promise<KanbanBoard> {
  const [columns, cards] = await Promise.all([
    listColumns(userId, brandId),
    listCards(userId, brandId),
  ])
  const ordered = [...columns].sort((a, b) => Number(a.position || 0) - Number(b.position || 0) || a.id.localeCompare(b.id))
  return kanbanBoardSchema.parse({
    columns: ordered.map(column => ({
      id: column.id,
      key: String(column.key || 'custom'),
      title: String(column.title || ''),
      position: Number(column.position || 0),
      cards: cards
        .filter(card => String(card.column || '') === column.id)
        .sort((a, b) => Number(a.position || 0) - Number(b.position || 0) || a.id.localeCompare(b.id))
        .map(card => ({
          id: card.id,
          title: String(card.title || ''),
          body: String(card.body || ''),
          position: Number(card.position || 0),
        })),
    })),
  })
}

export async function ensureBoard(userId: string, brandId: string) {
  let board = await readBoard(userId, brandId)
  if (!board.columns.length) {
    for (const lane of defaultKanbanLanes) {
      try {
        await createRecord('kanban_columns', {
          user: userId,
          brand: brandId,
          key: lane.key,
          title: lane.title,
          position: lane.position,
        })
      }
      catch (error) {
        if (!isDuplicate(error)) throw error
      }
    }
    board = await readBoard(userId, brandId)
  }
  if (!hasDuplicateLane(board)) return board
  await mergeDuplicateLanes(board)
  return readBoard(userId, brandId)
}

export async function createColumn(userId: string, brandId: string, title: string) {
  const board = await ensureBoard(userId, brandId)
  if (board.columns.length >= kanbanColumnCap) apiError(400, 'Hoogstens acht kolommen')
  const nextPosition = board.columns.reduce((max, column) => Math.max(max, column.position), 0) + 1
  await createRecord('kanban_columns', {
    user: userId,
    brand: brandId,
    key: 'custom',
    title,
    position: nextPosition,
  })
  return readBoard(userId, brandId)
}

export async function patchColumn(userId: string, brandId: string, id: string, input: { title?: string, position?: number }) {
  const board = await ensureBoard(userId, brandId)
  if (!board.columns.some(column => column.id === id)) apiError(404, 'Kolom niet gevonden')
  if (input.title !== undefined) await updateRecord('kanban_columns', id, { title: input.title, key: 'custom' })
  if (input.position !== undefined) return placeColumn(userId, brandId, id, input.position)
  return readBoard(userId, brandId)
}

export async function deleteColumn(userId: string, brandId: string, id: string) {
  const board = await ensureBoard(userId, brandId)
  if (!board.columns.some(column => column.id === id)) apiError(404, 'Kolom niet gevonden')
  if (board.columns.length <= 1) apiError(400, 'Er moet minstens één kolom blijven')
  await removeRecord('kanban_columns', id)
  return readBoard(userId, brandId)
}

export async function createCard(userId: string, brandId: string, input: { columnId: string, title: string, body: string }) {
  const board = await ensureBoard(userId, brandId)
  const column = board.columns.find(item => item.id === input.columnId)
  if (!column) apiError(404, 'Kolom niet gevonden')
  const total = board.columns.reduce((sum, item) => sum + item.cards.length, 0)
  if (total >= kanbanCardCap) apiError(400, 'Hoogstens 200 kaarten')
  await createRecord('kanban_cards', {
    user: userId,
    brand: brandId,
    column: column.id,
    title: input.title,
    body: input.body,
    position: column.cards.reduce((max, card) => Math.max(max, card.position), 0) + 1,
  })
  return readBoard(userId, brandId)
}

export async function patchCard(userId: string, brandId: string, cardId: string, input: { title?: string, body?: string, columnId?: string, position?: number }) {
  const board = await ensureBoard(userId, brandId)
  const source = board.columns.find(column => column.cards.some(card => card.id === cardId))
  if (!source) apiError(404, 'Kaart niet gevonden')
  if (input.columnId !== undefined || input.position !== undefined) {
    await placeCard(userId, brandId, cardId, input.columnId || source.id, input.position)
  }
  if (input.title !== undefined || input.body !== undefined) {
    const data: Record<string, string> = {}
    if (input.title !== undefined) data.title = input.title
    if (input.body !== undefined) data.body = input.body
    await updateRecord('kanban_cards', cardId, data)
  }
  return readBoard(userId, brandId)
}

export async function deleteCard(userId: string, brandId: string, cardId: string) {
  const board = await ensureBoard(userId, brandId)
  const source = board.columns.find(column => column.cards.some(card => card.id === cardId))
  if (!source) apiError(404, 'Kaart niet gevonden')
  await removeRecord('kanban_cards', cardId)
  await writeCardOrder(source.id, source.cards.filter(card => card.id !== cardId))
  return readBoard(userId, brandId)
}

export function presentBoard(board: KanbanBoard, locale: 'nl' | 'en') {
  return {
    columns: board.columns.map(column => ({
      id: column.id,
      key: column.key,
      title: laneTitle(column.key, column.title, locale),
      cards: column.cards.map(card => ({
        id: card.id,
        title: card.title,
        body: card.body,
        position: card.position,
      })),
    })),
  }
}

export function matchColumn(board: KanbanBoard, ref: string) {
  const trimmed = ref.trim()
  const byId = board.columns.find(column => column.id === trimmed)
  if (byId) return byId
  const needle = trimmed.toLowerCase()
  const matches = board.columns.filter(column =>
    column.key.toLowerCase() === needle
    || column.title.toLowerCase() === needle
    || laneTitle(column.key, column.title, 'nl').toLowerCase() === needle
    || laneTitle(column.key, column.title, 'en').toLowerCase() === needle,
  )
  if (matches.length === 1) return matches[0]
  if (matches.length > 1) return 'ambiguous' as const
  return null
}

export function matchCard(board: KanbanBoard, ref: string) {
  const trimmed = ref.trim()
  const cards = board.columns.flatMap(column => column.cards)
  const byId = cards.find(card => card.id === trimmed)
  if (byId) return byId
  const needle = trimmed.toLowerCase()
  const titled = cards.filter(card => card.title.toLowerCase() === needle)
  if (titled.length === 1) return titled[0]
  if (titled.length > 1) return 'ambiguous' as const
  return null
}

async function placeColumn(userId: string, brandId: string, columnId: string, position: number) {
  const board = await readBoard(userId, brandId)
  const columns = [...board.columns]
  const current = columns.findIndex(column => column.id === columnId)
  const item = columns[current]
  if (!item) apiError(404, 'Kolom niet gevonden')
  columns.splice(current, 1)
  columns.splice(Math.max(0, Math.min(position, columns.length)), 0, item)
  for (let index = 0; index < columns.length; index += 1) {
    const column = columns[index]
    const position = index + 1
    if (column && column.position !== position) await updateRecord('kanban_columns', column.id, { position })
  }
  return readBoard(userId, brandId)
}

async function placeCard(userId: string, brandId: string, cardId: string, columnId: string, position?: number) {
  const board = await readBoard(userId, brandId)
  const source = board.columns.find(column => column.cards.some(card => card.id === cardId))
  const target = board.columns.find(column => column.id === columnId)
  const moving = source?.cards.find(card => card.id === cardId)
  if (!source || !target || !moving) apiError(404, 'Kaart niet gevonden')
  const next = target.cards.filter(card => card.id !== cardId)
  const index = position === undefined ? next.length : Math.max(0, Math.min(position, next.length))
  next.splice(index, 0, moving)
  await writeCardOrder(target.id, next)
  if (source.id !== target.id) await writeCardOrder(source.id, source.cards.filter(card => card.id !== cardId))
  return readBoard(userId, brandId)
}

async function writeCardOrder(columnId: string, cards: KanbanCard[]) {
  for (let index = 0; index < cards.length; index += 1) {
    const card = cards[index]
    if (!card) continue
    await updateRecord('kanban_cards', card.id, { column: columnId, position: index + 1 })
  }
}

function isDuplicate(error: unknown) {
  const text = JSON.stringify(error instanceof Error ? { message: error.message, response: (error as { response?: unknown }).response } : error)
  return text.includes('validation_not_unique')
}

function hasDuplicateLane(board: KanbanBoard) {
  const seen = new Set<string>()
  for (const column of board.columns) {
    if (!isDefaultLane(column.key)) continue
    if (seen.has(column.key)) return true
    seen.add(column.key)
  }
  return false
}

async function mergeDuplicateLanes(board: KanbanBoard) {
  const kept = new Map<string, string>()
  for (const column of board.columns) {
    if (!isDefaultLane(column.key)) continue
    const target = kept.get(column.key)
    if (!target) {
      kept.set(column.key, column.id)
      continue
    }
    for (const card of column.cards) await updateRecord('kanban_cards', card.id, { column: target })
    await removeRecord('kanban_columns', column.id)
  }
}

async function listColumns(userId: string, brandId: string) {
  return listRecords('kanban_columns', {
    filter: await filterOf('user = {:user} && brand = {:brand}', { user: userId, brand: brandId }),
    sort: 'position',
  }) as Promise<ColumnRow[]>
}

async function listCards(userId: string, brandId: string) {
  return listRecords('kanban_cards', {
    filter: await filterOf('user = {:user} && brand = {:brand}', { user: userId, brand: brandId }),
    sort: 'position',
  }) as Promise<CardRow[]>
}
