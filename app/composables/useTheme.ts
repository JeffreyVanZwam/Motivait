import { themeIds, themes, type ColorMode, type ThemeId } from '~~/shared/themes'

export function useTheme() {
  const stored = useCookie<string>('motivait-theme', {
    default: () => 'motivait',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 400,
  })
  const modeStored = useCookie<string>('motivait-mode', {
    default: () => '',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 400,
  })

  const id = computed<ThemeId>({
    get() {
      return themeIds.includes(stored.value as ThemeId) ? stored.value as ThemeId : 'motivait'
    },
    set(value) {
      stored.value = value
    },
  })

  const mode = computed<ColorMode>({
    get() {
      if (modeStored.value === 'dark' || modeStored.value === 'light') return modeStored.value
      return id.value === 'kiwi' || id.value === 'caramel' ? 'dark' : 'light'
    },
    set(value) {
      modeStored.value = value
    },
  })

  const current = computed(() => themes[id.value])

  function set(value: ThemeId) {
    id.value = value
  }

  function setMode(value: ColorMode) {
    mode.value = value
  }

  function toggleMode() {
    mode.value = mode.value === 'dark' ? 'light' : 'dark'
  }

  return { id, current, set, mode, setMode, toggleMode }
}
