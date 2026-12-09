export const themeIds = ['motivait', 'cyprus', 'plum', 'alabaster', 'mint', 'persia', 'kiwi', 'caramel'] as const

export type ThemeId = typeof themeIds[number]

export const colorModes = ['light', 'dark'] as const

export type ColorMode = (typeof colorModes)[number]

export const themes: Record<ThemeId, {
  accent: string
  glowFrom: string
  glowTo: string
  glow2From: string
  glow2To: string
}> = {
  motivait: { accent: '#2a6670', glowFrom: '#e8f4f6', glowTo: '#79aeb6', glow2From: '#eeeff8', glow2To: '#8589b6' },
  cyprus: { accent: '#0d4f4b', glowFrom: '#e7ffe8', glowTo: '#1aa86a', glow2From: '#ffe8d2', glow2To: '#ff7a2f' },
  plum: { accent: '#5b2152', glowFrom: '#ffe4f3', glowTo: '#a33d8b', glow2From: '#fff0d2', glow2To: '#f59e0b' },
  alabaster: { accent: '#8b004a', glowFrom: '#ffe0ec', glowTo: '#d1006a', glow2From: '#fff6c8', glow2To: '#f5c400' },
  mint: { accent: '#007f7a', glowFrom: '#e5fff8', glowTo: '#00a19b', glow2From: '#f3ffc4', glow2To: '#9ad100' },
  persia: { accent: '#27187e', glowFrom: '#ecebff', glowTo: '#4338ca', glow2From: '#f4ffc8', glow2To: '#9bd400' },
  kiwi: { accent: '#4d7c0f', glowFrom: '#f2ffd0', glowTo: '#7ac800', glow2From: '#f3e8ff', glow2To: '#8b5cf6' },
  caramel: { accent: '#9a5418', glowFrom: '#fff0e4', glowTo: '#e07a32', glow2From: '#fff4cc', glow2To: '#e8a317' },
}
