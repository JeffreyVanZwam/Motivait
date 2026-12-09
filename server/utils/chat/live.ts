import type { H3Event } from 'h3'
import type { ChatStreamEvent } from './activity'
import { encodeEvent } from './activity'

export const chatRunLimitMs = 20 * 60 * 1000

type Listener = (event: ChatStreamEvent) => void

type Run = {
  events: ChatStreamEvent[]
  listeners: Set<Listener>
  done: boolean
}

const runs = new Map<string, Run>()

export function isRunning(conversationId: string) {
  const run = runs.get(conversationId)
  return Boolean(run && !run.done)
}

export function beginRun(conversationId: string) {
  if (isRunning(conversationId)) return false
  runs.set(conversationId, { events: [], listeners: new Set(), done: false })
  return true
}

export function publishRun(conversationId: string, event: ChatStreamEvent) {
  const run = runs.get(conversationId)
  if (!run || run.done) return
  run.events.push(event)
  for (const listener of [...run.listeners]) listener(event)
}

export function endRun(conversationId: string) {
  const run = runs.get(conversationId)
  if (!run || run.done) return
  run.done = true
  const event: ChatStreamEvent = { type: 'done', text: '' }
  run.events.push(event)
  for (const listener of [...run.listeners]) listener(event)
  run.listeners.clear()
  const timer = setTimeout(() => {
    if (runs.get(conversationId) === run) runs.delete(conversationId)
  }, 60_000)
  if (typeof timer === 'object' && timer && 'unref' in timer) timer.unref()
}

export function subscribeRun(conversationId: string, listener: Listener) {
  const run = runs.get(conversationId)
  if (!run) return null
  for (const event of run.events) listener(event)
  if (run.done) return () => {}
  run.listeners.add(listener)
  return () => {
    run.listeners.delete(listener)
  }
}

export function keepChatOpen(event: H3Event) {
  event.node.req.setTimeout(0)
  event.node.res.setTimeout(0)
}

export function eventResponse(conversationId: string, body: BodyInit) {
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-cache',
      'x-conversation-id': conversationId,
      'x-accel-buffering': 'no',
    },
  })
}

export function liveStream(conversationId: string) {
  const encoder = new TextEncoder()
  let unsubscribe = () => {}
  let timer: ReturnType<typeof setInterval> | undefined
  let closed = false
  const close = (controller: ReadableStreamDefaultController<Uint8Array>) => {
    if (closed) return
    closed = true
    clearInterval(timer)
    unsubscribe()
    try {
      controller.close()
    }
    catch {
      // De stream was al dicht omdat de luisteraar weg is.
    }
  }
  return new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: ChatStreamEvent) => {
        if (closed) return
        controller.enqueue(encoder.encode(encodeEvent(event)))
        if (event.type === 'done') close(controller)
      }
      const off = subscribeRun(conversationId, send)
      if (!off) {
        send({ type: 'done', text: '' })
        return
      }
      unsubscribe = off
      if (closed) {
        unsubscribe()
        return
      }
      timer = setInterval(() => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode('\n'))
        }
        catch {
          close(controller)
        }
      }, 15_000)
    },
    cancel() {
      closed = true
      clearInterval(timer)
      unsubscribe()
    },
  })
}

export function liveResponse(conversationId: string) {
  return eventResponse(conversationId, liveStream(conversationId))
}
