import { computed, reactive, readonly, ref } from 'vue'

const key = 'atelier-display-preferences-v2'
const legacyKey = 'atelier-studio-display-v1'
const creationKey = 'atelier-creation-mode-v1'
const modes = ['simple', 'checkpoint', 'flux', 'krea2', 'inpaint', 'control', 'reference'] as const
export type Mode = (typeof modes)[number]
export function isMode(value: string | null): value is Mode {
  return modes.some((mode) => mode === value)
}

type DisplayPreferences = {
  uiStyle: 'essential' | 'advanced'
  theme: 'dark' | 'light'
  advanced: boolean
  references: boolean
  models: 'list' | 'cards'
  artworks: 'fixed' | 'masonry' | 'list'
  assets: 'fixed' | 'masonry' | 'list'
}

const defaults: DisplayPreferences = {
  uiStyle: 'essential',
  theme: 'dark',
  advanced: false,
  references: false,
  models: 'list',
  artworks: 'fixed',
  assets: 'fixed',
}
const value = reactive({ ...defaults })
const preferredMode = ref<Mode | null>(null)
const creationMode = computed(() => preferredMode.value ?? 'simple')
const modeError = ref('')
const error = ref('')
const preferenceError = computed(() => error.value || modeError.value)
let loaded = false
let firstVisit = false
let displayReadable = true
let modeReadable = true

function readPreferences() {
  try {
    const saved = localStorage.getItem(creationKey)
    if (isMode(saved)) preferredMode.value = saved
    else if (saved !== null) modeError.value = '無法辨識上次的創作方式，已預設為簡易創作。'
  } catch {
    modeReadable = false
    modeError.value = '無法讀取上次的創作方式，本次開啟期間仍可切換。'
  }

  let raw: string | null
  let legacy = false
  try {
    raw = localStorage.getItem(key)
    if (raw === null) {
      legacy = true
      raw = localStorage.getItem(legacyKey)
    }
  } catch {
    // A denied read must not let a subsequent change overwrite unseen preferences.
    displayReadable = false
    error.value = '無法讀取顯示偏好，本次開啟期間仍可調整。'
    return
  }
  if (raw === null) {
    if (preferredMode.value) value.uiStyle = 'advanced'
    else firstVisit = true
    return
  }
  try {
    const saved = JSON.parse(raw)
    if (legacy) {
      if (typeof saved?.advanced !== 'boolean' && typeof saved?.references !== 'boolean')
        throw new Error('Invalid legacy display preferences')
      value.uiStyle = 'advanced'
      if (typeof saved.advanced === 'boolean') value.advanced = saved.advanced
      if (typeof saved.references === 'boolean') value.references = saved.references
      return
    }

    if (
      saved?.version !== 2 ||
      typeof saved.advanced !== 'boolean' ||
      typeof saved.references !== 'boolean' ||
      !['list', 'cards'].includes(saved.models) ||
      !['fixed', 'masonry', 'list'].includes(saved.artworks)
    )
      throw new Error('Invalid display preferences')
    if (saved.uiStyle === undefined) value.uiStyle = 'advanced'
    else if (saved.uiStyle === 'essential' || saved.uiStyle === 'advanced')
      value.uiStyle = saved.uiStyle
    else error.value = '無法辨識介面風格，已使用簡潔模式。'
    Object.assign(value, {
      theme: saved.theme === 'light' ? 'light' : 'dark',
      advanced: saved.advanced,
      references: saved.references,
      models: saved.models,
      artworks: saved.artworks,
      assets: ['fixed', 'masonry', 'list'].includes(saved.assets) ? saved.assets : defaults.assets,
    })
  } catch {
    error.value = '無法讀取顯示偏好，已使用預設排版。'
  }
}

function persist() {
  try {
    if (!displayReadable) throw new Error('Storage unavailable')
    localStorage.setItem(key, JSON.stringify({ version: 2, ...value }))
    firstVisit = false
    error.value = ''
    return true
  } catch {
    error.value = '瀏覽器暫時無法保存顯示偏好，本次開啟期間仍可調整。'
    return false
  }
}

function rememberMode(mode: Mode) {
  preferredMode.value = mode
  if (!modeReadable) return
  // Record the new default before the first workflow looks like a pre-UX04 preference.
  if (firstVisit) persist()
  try {
    localStorage.setItem(creationKey, mode)
    modeError.value = ''
  } catch {
    modeError.value = '無法保存創作方式，本次開啟期間仍可切換。'
  }
}

export function useStudioPreferences() {
  if (!loaded) {
    loaded = true
    readPreferences()
  }
  function set<K extends keyof DisplayPreferences>(name: K, next: DisplayPreferences[K]) {
    if (value[name] === next && !error.value) return
    value[name] = next
    persist()
  }
  function toggle(name: 'advanced' | 'references', event: Event) {
    const details = (event.currentTarget as HTMLElement).closest('details')
    if (!details) return
    details.open = !details.open
    set(name, details.open)
  }
  function reset() {
    Object.assign(value, defaults)
    return persist()
  }
  return {
    value: readonly(value),
    error: preferenceError,
    preferredMode: creationMode,
    rememberMode,
    set,
    toggle,
    reset,
  }
}
