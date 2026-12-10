import { tool } from 'ai'
import { z } from 'zod'
import { ensureBoard, matchCard, matchColumn, patchCard, presentBoard, createCard } from './records'

export function kanbanTools(userId: string, brandId: string, locale: 'nl' | 'en') {
  return {
    listKanban: tool({
      description: 'Lees het Kanban-bord van dit merk. Geeft kolommen (id, key, title) en kaarten (id, title, body, position). Verplaatst niets.',
      inputSchema: z.object({}),
      execute: async () => presentBoard(await ensureBoard(userId, brandId), locale),
    }),
    moveKanbanCard: tool({
      description: 'Verplaats een kaart naar een kolom. card is een kaart-id of de exacte titel. column is een kolom-id, key (todo, doing, done) of de kolomtitel. position is de plek in die kolom, vanaf 0. Lees eerst listKanban.',
      inputSchema: z.object({
        card: z.string().min(1).max(180),
        column: z.string().min(1).max(80),
        position: z.number().int().min(0).max(500).optional(),
      }),
      execute: async (input) => {
        try {
          const board = await ensureBoard(userId, brandId)
          const column = matchColumn(board, input.column)
          if (column === 'ambiguous') return { error: 'Meerdere kolommen met die naam. Gebruik het id uit listKanban.' }
          if (!column) return { error: 'Kolom niet gevonden', columns: presentBoard(board, locale).columns.map(item => ({ id: item.id, key: item.key, title: item.title })) }
          const card = matchCard(board, input.card)
          if (card === 'ambiguous') return { error: 'Meerdere kaarten met die titel. Gebruik het id uit listKanban.' }
          if (!card) return { error: 'Kaart niet gevonden' }
          const next = await patchCard(userId, brandId, card.id, { columnId: column.id, position: input.position })
          return { moved: locatedCard(next, card.id, locale) }
        }
        catch (error) {
          return failure(error)
        }
      },
    }),
    createKanbanCard: tool({
      description: 'Zet een nieuwe kaart op het Kanban-bord als de gebruiker dat vraagt. column is een kolom-id, key (todo, doing, done) of de kolomtitel. Zonder column komt de kaart in Te doen.',
      inputSchema: z.object({
        title: z.string().min(1).max(160),
        body: z.string().max(2000).optional(),
        column: z.string().min(1).max(80).optional(),
      }),
      execute: async (input) => {
        try {
          const board = await ensureBoard(userId, brandId)
          const column = input.column
            ? matchColumn(board, input.column)
            : (board.columns.find(item => item.key === 'todo') || board.columns[0] || null)
          if (column === 'ambiguous') return { error: 'Meerdere kolommen met die naam. Gebruik het id uit listKanban.' }
          if (!column) return { error: 'Kolom niet gevonden' }
          const known = new Set(board.columns.flatMap(item => item.cards.map(card => card.id)))
          const next = await createCard(userId, brandId, { columnId: column.id, title: input.title.trim(), body: input.body?.trim() || '' })
          const created = next.columns.flatMap(item => item.cards).find(item => !known.has(item.id))
          return { created: created ? locatedCard(next, created.id, locale) : presentBoard(next, locale) }
        }
        catch (error) {
          return failure(error)
        }
      },
    }),
    updateKanbanCard: tool({
      description: 'Pas de titel of toelichting van een bestaande kaart aan. card is een kaart-id of de exacte titel. Verplaatst de kaart niet.',
      inputSchema: z.object({
        card: z.string().min(1).max(180),
        title: z.string().min(1).max(160).optional(),
        body: z.string().max(2000).optional(),
      }),
      execute: async (input) => {
        try {
          if (input.title === undefined && input.body === undefined) return { error: 'Geef een titel of toelichting.' }
          const board = await ensureBoard(userId, brandId)
          const card = matchCard(board, input.card)
          if (card === 'ambiguous') return { error: 'Meerdere kaarten met die titel. Gebruik het id uit listKanban.' }
          if (!card) return { error: 'Kaart niet gevonden' }
          const next = await patchCard(userId, brandId, card.id, {
            ...(input.title !== undefined ? { title: input.title.trim() } : {}),
            ...(input.body !== undefined ? { body: input.body.trim() } : {}),
          })
          return { updated: locatedCard(next, card.id, locale) }
        }
        catch (error) {
          return failure(error)
        }
      },
    }),
  }
}

function locatedCard(board: KanbanBoardView, cardId: string, locale: 'nl' | 'en') {
  const view = presentBoard(board, locale)
  for (const column of view.columns) {
    const card = column.cards.find(item => item.id === cardId)
    if (card) return { ...card, columnId: column.id, columnKey: column.key, columnTitle: column.title }
  }
  return null
}

type KanbanBoardView = Awaited<ReturnType<typeof ensureBoard>>

function failure(error: unknown) {
  if (!error || typeof error !== 'object') return { error: 'Kanban bijwerken mislukte' }
  const record = error as { statusMessage?: unknown, message?: unknown }
  const statusMessage = typeof record.statusMessage === 'string' ? record.statusMessage : ''
  const message = typeof record.message === 'string' ? record.message : ''
  return { error: statusMessage || message || 'Kanban bijwerken mislukte' }
}
