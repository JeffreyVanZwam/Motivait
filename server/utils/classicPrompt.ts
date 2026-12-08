// Pollinations Classic counts JSON.stringify(normalized messages) plus
// JSON.stringify(tools ?? ""). Their own default system prompt is excluded.
// See text.pollinations.ai origin.js: MAX_PROMPT_CHARS = 16_000.
const CLASSIC_PROMPT_MAX = 15_900

type Message = Record<string, unknown>

export function fitClassicPrompt(raw: string) {
  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw) as Record<string, unknown>
  }
  catch {
    return raw
  }
  if (!Array.isArray(body.messages)) return raw
  const messages = body.messages.map(message => (
    message && typeof message === 'object' ? { ...message as Message } : { role: 'user', content: '' }
  ))
  if (classicLength(messages, body.tools) <= CLASSIC_PROMPT_MAX) return raw
  let tools = body.tools
  let compacted = false
  let guard = 0
  while (classicLength(messages, tools) > CLASSIC_PROMPT_MAX && guard < 500) {
    guard += 1
    if (shrinkRole(messages, tools, ['system', 'developer'], 3200)) continue
    if (dropOldest(messages)) continue
    if (shrinkAfterLastUser(messages, tools, 500)) continue
    if (shrinkLastUser(messages, tools, 1500)) continue
    if (!compacted && Array.isArray(tools)) {
      tools = tools.map(compactTool)
      compacted = true
      continue
    }
    if (loosenLargestTool(tools)) continue
    if (shrinkRole(messages, tools, ['system', 'developer'], 600)) continue
    if (shrinkLastUser(messages, tools, 400)) continue
    if (shrinkToolArguments(messages, 240)) continue
    break
  }
  const next: Record<string, unknown> = { ...body, messages }
  if (tools !== body.tools) next.tools = tools
  return JSON.stringify(next)
}

export function classicPromptLength(raw: string) {
  try {
    const body = JSON.parse(raw) as { messages?: unknown, tools?: unknown }
    if (!Array.isArray(body.messages)) return raw.length
    return classicLength(body.messages as Message[], body.tools)
  }
  catch {
    return raw.length
  }
}

function classicLength(messages: Message[], tools: unknown) {
  const normalized = messages.map(genMessage)
  const toolText = tools == null ? '' : tools
  return JSON.stringify(normalized).length + JSON.stringify(toolText).length
}

function genMessage(message: Message) {
  const role = typeof message.role === 'string' ? message.role : 'user'
  let content = message.content
  if (role === 'user' && isEmpty(content)) content = 'Please provide a response.'
  const normalized: Message = {
    role,
    content: content || '',
  }
  if (message.tool_call_id) normalized.tool_call_id = message.tool_call_id
  if (message.name) normalized.name = message.name
  if (message.tool_calls) normalized.tool_calls = message.tool_calls
  return normalized
}

function isEmpty(content: unknown) {
  if (!content) return true
  if (typeof content === 'string') return content.trim() === ''
  if (Array.isArray(content)) return content.length === 0
  return false
}

function dropOldest(messages: Message[]) {
  const lastUser = findLastUser(messages)
  if (lastUser <= 0) return false
  const index = messages.findIndex((message, position) => (
    position < lastUser && message.role !== 'system' && message.role !== 'developer'
  ))
  if (index < 0) return false
  messages.splice(index, 1)
  return true
}

function shrinkRole(messages: Message[], tools: unknown, roles: string[], floor: number) {
  const index = longestTextIndex(messages, message => roles.includes(String(message.role)) && textLength(message) > floor)
  if (index < 0) return false
  return shrinkMessage(messages[index]!, targetLength(messages, tools, messages[index]!, floor), 'middle')
}

function shrinkLastUser(messages: Message[], tools: unknown, floor: number) {
  const index = findLastUser(messages)
  if (index < 0 || textLength(messages[index]!) <= floor) return false
  return shrinkMessage(messages[index]!, targetLength(messages, tools, messages[index]!, floor), 'end')
}

function shrinkAfterLastUser(messages: Message[], tools: unknown, floor: number) {
  const lastUser = findLastUser(messages)
  const index = longestTextIndex(messages, (message, position) => position > lastUser && textLength(message) > floor)
  if (index < 0) return false
  return shrinkMessage(messages[index]!, targetLength(messages, tools, messages[index]!, floor), 'end')
}

function targetLength(messages: Message[], tools: unknown, message: Message, floor: number) {
  const extra = classicLength(messages, tools) - CLASSIC_PROMPT_MAX + 48
  return Math.max(floor, textLength(message) - extra)
}

function shrinkToolArguments(messages: Message[], max: number) {
  let changed = false
  for (const message of messages) {
    if (!Array.isArray(message.tool_calls)) continue
    for (const call of message.tool_calls) {
      if (!call || typeof call !== 'object') continue
      const fn = (call as { function?: { arguments?: unknown } }).function
      if (!fn || typeof fn.arguments !== 'string' || fn.arguments.length <= max) continue
      fn.arguments = clipEnd(fn.arguments, max)
      changed = true
    }
  }
  return changed
}

function shrinkMessage(message: Message, floor: number, mode: 'middle' | 'end') {
  const length = textLength(message)
  if (length <= floor) return false
  const overflow = length - floor
  if (typeof message.content === 'string') {
    const next = mode === 'middle'
      ? clipMiddle(message.content, message.content.length - overflow)
      : clipEnd(message.content, message.content.length - overflow)
    if (next.length >= message.content.length) return false
    message.content = next
    return true
  }
  if (!Array.isArray(message.content)) return false
  let target = -1
  let size = 0
  message.content.forEach((part, index) => {
    const text = partText(part)
    if (text.length > size) {
      size = text.length
      target = index
    }
  })
  if (target < 0 || size <= 40) return false
  const part = message.content[target] as { text: string }
  const next = mode === 'middle'
    ? clipMiddle(part.text, Math.max(40, part.text.length - overflow))
    : clipEnd(part.text, Math.max(40, part.text.length - overflow))
  if (next.length >= part.text.length) return false
  part.text = next
  return true
}

function loosenLargestTool(tools: unknown) {
  if (!Array.isArray(tools) || tools.length === 0) return false
  let index = 0
  let size = -1
  tools.forEach((tool, position) => {
    const length = JSON.stringify(tool).length
    if (length > size) {
      size = length
      index = position
    }
  })
  const tool = tools[index] as { function?: { parameters?: unknown }, parameters?: unknown }
  const holder = tool?.function?.parameters ? tool.function : tool
  if (!holder || typeof holder !== 'object') {
    tools.splice(index, 1)
    return true
  }
  const parameters = (holder as { parameters?: { additionalProperties?: unknown, type?: unknown } }).parameters
  if (parameters && parameters.type === 'object' && parameters.additionalProperties === true && Object.keys(parameters).length <= 2) {
    tools.splice(index, 1)
    return true
  }
  ;(holder as { parameters: unknown }).parameters = { type: 'object', additionalProperties: true }
  return true
}

function compactTool(tool: unknown) {
  if (!tool || typeof tool !== 'object') return tool
  const copy = structuredClone(tool) as { function?: { description?: unknown, parameters?: unknown }, description?: unknown, parameters?: unknown }
  const fn = copy.function || copy
  if (typeof fn.description === 'string' && fn.description.length > 180) {
    fn.description = `${fn.description.slice(0, 179)}…`
  }
  if (fn.parameters && typeof fn.parameters === 'object') {
    stripSchema(fn.parameters)
  }
  return copy
}

function stripSchema(value: unknown) {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) {
    for (const item of value) stripSchema(item)
    return
  }
  const record = value as Record<string, unknown>
  delete record.$schema
  for (const item of Object.values(record)) stripSchema(item)
}

function longestTextIndex(messages: Message[], include: (message: Message, index: number) => boolean) {
  let index = -1
  let size = 0
  messages.forEach((message, position) => {
    if (!include(message, position)) return
    const length = textLength(message)
    if (length > size) {
      size = length
      index = position
    }
  })
  return index
}

function findLastUser(messages: Message[]) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === 'user') return index
  }
  return -1
}

function textLength(message: Message) {
  if (typeof message.content === 'string') return message.content.length
  if (!Array.isArray(message.content)) return 0
  return message.content.reduce((sum, part) => sum + partText(part).length, 0)
}

function partText(part: unknown) {
  if (!part || typeof part !== 'object' || !('text' in part)) return ''
  const text = (part as { text?: unknown }).text
  return typeof text === 'string' ? text : ''
}

function clipEnd(text: string, max: number) {
  if (text.length <= max) return text
  const mark = '\n[…]'
  if (max <= mark.length) return text.slice(0, Math.max(0, max))
  return text.slice(0, max - mark.length) + mark
}

function clipMiddle(text: string, max: number) {
  if (text.length <= max) return text
  const mark = '\n[…]\n'
  if (max <= mark.length + 20) return text.slice(0, Math.max(0, max))
  const keep = max - mark.length
  const headRatio = text.includes('Merkprofiel:') ? 0.42 : 0.62
  const head = Math.ceil(keep * headRatio)
  return text.slice(0, head) + mark + text.slice(text.length - (keep - head))
}
