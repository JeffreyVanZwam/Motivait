export const mailBlockTypes = ['heading', 'text', 'button', 'image'] as const

export type MailBlock =
  | { type: 'heading', text: string }
  | { type: 'text', text: string }
  | { type: 'button', label: string, url: string }
  | { type: 'image', mediaId: string }

export type FlowEmail = {
  key: string
  subject: string
  preheader: string
  blocks: MailBlock[]
  remoteId?: number
}

export type FlowStep =
  | { type: 'email', emailKey: string, waitDays?: number }
  | { type: 'split', emailKey: string, yesEmailKey: string, noEmailKey: string, waitDays?: number }

export type FlowSpec = {
  segment: {
    id?: number
    name: string
    filter?: { type: 'tag' | 'domain', value: string }
  }
  emails: FlowEmail[]
  steps: FlowStep[]
}

export type FlowRemote = {
  campaignId?: number
  segmentId?: number
  emailIds?: Record<string, number>
}

export const studioTemplates = ['square', 'story', 'landscape', 'card'] as const
export type StudioTemplate = (typeof studioTemplates)[number]

export const studioSizes: Record<StudioTemplate, { width: number, height: number, label: string }> = {
  square: { width: 1080, height: 1080, label: 'Instagram vierkant' },
  story: { width: 1080, height: 1920, label: 'Verhaal' },
  landscape: { width: 1200, height: 628, label: 'LinkedIn en Facebook' },
  card: { width: 1200, height: 675, label: 'X-kaart' },
}
