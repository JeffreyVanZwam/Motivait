import { z } from 'zod'
import { parseInput } from '../http'

const columnTitle = z.string().trim().min(1, 'Vul een kolomnaam in').max(80, 'De kolomnaam is te lang')
const cardTitle = z.string().trim().min(1, 'Vul een titel in').max(160, 'De titel is te lang')
const cardBody = z.string().trim().max(2000, 'De toelichting is te lang')

const createColumnSchema = z.object({
  title: columnTitle,
})

const patchColumnSchema = z.object({
  title: columnTitle.optional(),
  position: z.number().int().min(0).max(20).optional(),
}).refine(value => value.title !== undefined || value.position !== undefined, {
  message: 'Niets om op te slaan',
})

const createCardSchema = z.object({
  columnId: z.string().trim().min(1).max(40),
  title: cardTitle,
  body: cardBody.optional(),
})

const patchCardSchema = z.object({
  title: cardTitle.optional(),
  body: cardBody.optional(),
  columnId: z.string().trim().min(1).max(40).optional(),
  position: z.number().int().min(0).max(500).optional(),
}).refine(value => value.title !== undefined || value.body !== undefined || value.columnId !== undefined || value.position !== undefined, {
  message: 'Niets om op te slaan',
})

export function readColumnCreate(data: unknown) {
  return parseInput(createColumnSchema, data)
}

export function readColumnPatch(data: unknown) {
  return parseInput(patchColumnSchema, data)
}

export function readCardCreate(data: unknown) {
  const input = parseInput(createCardSchema, data)
  return { columnId: input.columnId, title: input.title, body: input.body || '' }
}

export function readCardPatch(data: unknown) {
  return parseInput(patchCardSchema, data)
}
