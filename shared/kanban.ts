import { z } from 'zod'

export const kanbanColumnCap = 8
export const kanbanCardCap = 200

export const defaultLaneKeys = ['todo', 'doing', 'done'] as const

export type DefaultLaneKey = (typeof defaultLaneKeys)[number]

export function isDefaultLane(key: string): key is DefaultLaneKey {
  return key === 'todo' || key === 'doing' || key === 'done'
}

export const laneLabels: Record<'nl' | 'en', Record<DefaultLaneKey, string>> = {
  nl: { todo: 'Te doen', doing: 'Bezig', done: 'Klaar' },
  en: { todo: 'To do', doing: 'Doing', done: 'Done' },
}

export const defaultKanbanLanes: Array<{ key: DefaultLaneKey, title: string, position: number }> = [
  { key: 'todo', title: laneLabels.nl.todo, position: 1 },
  { key: 'doing', title: laneLabels.nl.doing, position: 2 },
  { key: 'done', title: laneLabels.nl.done, position: 3 },
]

export function laneTitle(key: string, title: string, locale: 'nl' | 'en') {
  if (isDefaultLane(key)) return laneLabels[locale][key]
  return title
}

export const kanbanCardSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  position: z.number().int(),
})

export const kanbanColumnSchema = z.object({
  id: z.string(),
  key: z.string(),
  title: z.string(),
  position: z.number().int(),
  cards: z.array(kanbanCardSchema),
})

export const kanbanBoardSchema = z.object({
  columns: z.array(kanbanColumnSchema),
})

export type KanbanCard = z.infer<typeof kanbanCardSchema>
export type KanbanColumn = z.infer<typeof kanbanColumnSchema>
export type KanbanBoard = z.infer<typeof kanbanBoardSchema>
