<script setup lang="ts">
import { applyComponent, type ComponentChoice } from './modelMarks'
import { studioNavigation, type Architecture } from './studioNavigation'
import { openResultArtwork } from './resultStage'
import { useStudioPreferences } from './studioPreferences'
import { apiJson as api } from './apiClient'
import { createRequestScope } from './requestScope'
import { computed, nextTick, onMounted, onUnmounted, provide, reactive, ref, watch } from 'vue'
import { pages, useNavigation, type Mode } from './navigation'
import { lazyWorkspace } from './lazyWorkspace'
import ArtworkLibrary from './ArtworkLibrary.vue'
import { referenceWorkflowId } from './adapterSettings'
import { isControlWorkflow } from './controlSettings'
import { isInpaintWorkflow } from './inpaintSettings'
import { fluxWorkflowId } from './fluxSettings'
import { krea2WorkflowId } from './krea2Settings'
import { isFluxExtension } from './fluxExtensions'
import type { EngineReport } from './environmentTypes'
import SystemWorkspace from './SystemWorkspace.vue'
import PageTabs from './PageTabs.vue'
import UiIcon from './UiIcon.vue'
import UiStyleSwitch from './UiStyleSwitch.vue'
import TaskDrawer from './TaskDrawer.vue'
import { generationFamily, generationNavigation } from './generationNavigation'
import type { Job } from './jobEvents'
import type { SimpleTransfer } from './simpleCreation'
import type { TemplateSelection } from './templateContext'
import type { HostSystem as System } from './systemTypes'

const SimpleCreation = lazyWorkspace(() => import('./SimpleCreation.vue'))
const CreationStudio = lazyWorkspace(() => import('./CreationStudio.vue'))
const FluxStudio = lazyWorkspace(() => import('./FluxStudio.vue'))
const Krea2Studio = lazyWorkspace(() => import('./Krea2Studio.vue'))
const InpaintStudio = lazyWorkspace(() => import('./InpaintStudio.vue'))
const ControlStudio = lazyWorkspace(() => import('./ControlStudio.vue'))
const ReferenceStudio = lazyWorkspace(() => import('./ReferenceStudio.vue'))
const ModelLibrary = lazyWorkspace(() => import('./ModelLibrary.vue'))
const AssetLibrary = lazyWorkspace(() => import('./AssetLibrary.vue'))
const TrainingWorkspace = lazyWorkspace(() => import('./TrainingWorkspace.vue'))
const LocalModelPaths = lazyWorkspace(() => import('./LocalModelPaths.vue'))
const DiagnosticsPanel = lazyWorkspace(() => import('./DiagnosticsPanel.vue'))

const system = ref<System | null>(null),
  engine = ref<EngineReport | null>(null)
const engineDevice = computed(() => {
  if (!engine.value?.connected) return ''
  const device = engine.value.diagnostics?.devices?.[0]
  const name = device?.name || engine.value.stats?.devices[0]?.name
  const memory = device?.vram.total || engine.value.stats?.devices[0]?.vram_total
  return name ? `${name}${memory ? ' ' + Math.round(memory / 1024 ** 3) + ' GB' : ''}` : ''
})
const artworkNotesDirty = ref(false)
const trainingDirty = ref(false)
const assetDirty = ref(false)
const {
  page,
  studioMode,
  galleryJob,
  galleryComparison,
  notice: routeNotice,
  navigate,
  focusMain,
} = useNavigation(
  () =>
    (page.value !== '訓練工作區' ||
      !trainingDirty.value ||
      window.confirm('訓練標註尚未保存或正在處理，確定離開訓練工作區？')) &&
    (page.value !== '參考素材' ||
      !assetDirty.value ||
      window.confirm('素材資料尚未保存或正在處理，確定離開？')) &&
    (page.value !== '作品庫' ||
      !artworkNotesDirty.value ||
      window.confirm('作品筆記或評分尚未保存，或批次操作正在處理，確定離開目前畫面？')),
)
const drawerOpen = ref(false)
const taskDrawer = ref<InstanceType<typeof TaskDrawer>>()
const generationTarget = ref<{ job: Job } | null>(null)
provide(generationNavigation, {
  drawerOpen,
  target: generationTarget,
  refreshOverview: () => {
    void taskDrawer.value?.refresh()
  },
})
function locateJob(job: Job) {
  const family = generationFamily(job)
  if (!navigate('創作工作台', family === 'flux-addon' ? 'flux' : family)) return
  taskDrawer.value?.close(false)
  generationTarget.value = { job }
}
const artworkTarget = ref<string>()
provide(openResultArtwork, (jobId, artworkId) => {
  if (navigate('作品庫', studioMode.value, jobId)) artworkTarget.value = artworkId
})
watch(page, (value) => {
  if (value !== '作品庫') artworkTarget.value = undefined
})
function openJobGallery(id: string) {
  if (navigate('作品庫', studioMode.value, id)) taskDrawer.value?.close(false)
}
const systemStale = ref(false),
  savedUrl = ref('')
const restoreRequest = ref<{ artworkId: string; token: number } | null>(null)
const fluxRestoreRequest = ref<{ artworkId: string; token: number } | null>(null)
const krea2RestoreRequest = ref<{ artworkId: string; token: number } | null>(null)
const inpaintRestoreRequest = ref<{ artworkId: string; token: number } | null>(null)
const controlRestoreRequest = ref<{ artworkId: string; token: number } | null>(null)
const referenceRestoreRequest = ref<{ artworkId: string; token: number } | null>(null)
const simpleTransfer = ref<SimpleTransfer | null>(null)
const simpleModelCategory = ref('checkpoint')
function openSimpleModels(category: 'checkpoint' | 'flux' | 'lora' | 'reference' = 'checkpoint') {
  simpleModelCategory.value = category
  navigate('模型庫')
}
const lastAdvancedMode = ref<Exclude<Mode, 'simple'>>(
  studioMode.value === 'simple' ? 'checkpoint' : studioMode.value,
)
watch(studioMode, (mode) => {
  if (mode !== 'simple') lastAdvancedMode.value = mode
})
function selectCreationMode(mode: string) {
  navigate('創作工作台', mode === 'simple' ? 'simple' : lastAdvancedMode.value)
}
const creationModeItems = [
  { id: 'simple', label: '簡易創作' },
  { id: 'advanced', label: '進階工作台' },
]
let simpleTransferToken = 0
function transferSimple(
  settings: SimpleTransfer['settings'],
  templateSelection?: TemplateSelection | null,
) {
  const family =
    'workflow_id' in settings && settings.workflow_id === krea2WorkflowId
      ? 'krea2'
      : 'diffusion_model' in settings
        ? 'flux'
        : 'ipadapter_name' in settings
          ? 'reference'
          : 'checkpoint'
  if (!navigate('創作工作台', family)) return
  if (family === 'krea2') krea2RestoreRequest.value = null
  simpleTransfer.value = { settings, templateSelection, token: ++simpleTransferToken }
}
let restoreToken = 0
function restoreArtwork(artworkId: string, workflowId?: string | null) {
  const mode =
    workflowId === krea2WorkflowId
      ? 'krea2'
      : workflowId === referenceWorkflowId
        ? 'reference'
        : workflowId === fluxWorkflowId || isFluxExtension(workflowId)
          ? 'flux'
          : isControlWorkflow(workflowId)
            ? 'control'
            : isInpaintWorkflow(workflowId)
              ? 'inpaint'
              : 'checkpoint'
  if (!navigate('創作工作台', mode)) return
  const value = { artworkId, token: ++restoreToken }
  if (mode === 'flux') fluxRestoreRequest.value = value
  else if (mode === 'krea2') krea2RestoreRequest.value = value
  else if (mode === 'reference') referenceRestoreRequest.value = value
  else if (mode === 'control') controlRestoreRequest.value = value
  else if (mode === 'inpaint') inpaintRestoreRequest.value = value
  else restoreRequest.value = value
}
const url = ref(''),
  error = ref(''),
  message = ref(''),
  busy = ref(false),
  connectionAction = ref<'testing' | 'saving' | null>(null)
let timer: ReturnType<typeof setInterval> | undefined
const refreshRequests = createRequestScope()
let alive = true,
  settingsEpoch = 0
async function refresh(force = false) {
  if (!alive || (!force && (busy.value || connectionAction.value))) return
  const request = refreshRequests.begin()
  const expectedUrl = savedUrl.value
  busy.value = true
  error.value = ''
  const results = await Promise.allSettled([
    api<System>('system', { signal: request.signal }),
    api<EngineReport>('engine', { signal: request.signal }),
  ])
  if (!alive || !request.isCurrent()) return
  if (results[0].status === 'fulfilled') system.value = results[0].value
  systemStale.value = results[0].status !== 'fulfilled'
  if (systemStale.value) error.value = '平台硬體資訊更新失敗，下方保留的舊資料可能已過期。'
  if (results[1].status === 'fulfilled') {
    const incoming = results[1].value
    if (incoming.diagnostics?.matches_selected_engine === false) {
      const reason = '引擎設定已在其他視窗變更，請重新確認連線設定。'
      engine.value = { ...incoming, connected: false, error: reason }
      error.value += ' ' + reason
    } else if (expectedUrl && incoming.url !== expectedUrl) {
      engine.value = null
      error.value += ' 引擎回報位址與已保存設定不同，請重新確認連線設定。'
    } else {
      engine.value = incoming
      if (!savedUrl.value) {
        savedUrl.value = incoming.url
        if (!url.value) url.value = incoming.url
      }
    }
  } else {
    engine.value = null
    error.value += ' 引擎狀態無法更新。'
  }
  busy.value = false
}
async function save() {
  if (connectionAction.value || !alive) return
  const address = url.value
  ++settingsEpoch
  refreshRequests.cancel()
  engine.value = null
  busy.value = false
  connectionAction.value = 'saving'
  message.value = `正在保存並套用 ${address}…`
  try {
    const value = await api<{ comfy_url: string }>('settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comfy_url: address }),
    })
    if (!alive) return
    savedUrl.value = value.comfy_url
    url.value = value.comfy_url
    await refresh(true)
    if (alive) message.value = `設定已保存，已套用 ${value.comfy_url}。`
  } catch (e) {
    if (alive) {
      message.value = e instanceof Error ? e.message : '保存失敗'
      await refresh(true)
    }
  } finally {
    if (alive) connectionAction.value = null
  }
}
let composing = false
function trackComposition(event: CompositionEvent) {
  composing = event.type === 'compositionstart'
}
function generateShortcut(event: KeyboardEvent) {
  if (
    page.value !== '創作工作台' ||
    event.defaultPrevented ||
    event.key !== 'Enter' ||
    !event.ctrlKey ||
    event.altKey ||
    event.shiftKey ||
    event.metaKey
  )
    return
  event.preventDefault()
  if (
    event.repeat ||
    composing ||
    event.isComposing ||
    event.keyCode === 229 ||
    drawerOpen.value ||
    document.querySelector('dialog[open], [aria-modal="true"], .preset-confirm')
  )
    return
  // Only the foreground editor can submit. FLUX keeps its other editor mounted.
  const actions = Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      '.studio-content button[aria-keyshortcuts="Control+Enter"]',
    ),
  ).filter((button) => button.getClientRects().length && !button.matches(':disabled'))
  if (actions.length === 1) actions[0]!.click()
}
onMounted(async () => {
  window.addEventListener('keydown', generateShortcut)
  window.addEventListener('compositionstart', trackComposition)
  window.addEventListener('compositionend', trackComposition)
  const epoch = settingsEpoch
  try {
    const value = await api<{ comfy_url: string }>('settings')
    if (alive && epoch === settingsEpoch) {
      savedUrl.value = value.comfy_url
      if (!url.value) url.value = value.comfy_url
    }
  } catch {
    if (alive && epoch === settingsEpoch && !message.value)
      message.value = '無法載入設定，請確認後端已啟動。'
  }
  if (!alive) return
  await refresh()
  if (!alive) return
  timer = setInterval(() => {
    if (document.visibilityState === 'visible') void refresh()
  }, 15000)
})
onUnmounted(() => {
  window.removeEventListener('keydown', generateShortcut)
  window.removeEventListener('compositionstart', trackComposition)
  window.removeEventListener('compositionend', trackComposition)
  alive = false
  ++settingsEpoch
  refreshRequests.dispose()
  clearInterval(timer)
})

const navIcons = [
  'studio',
  'gallery',
  'experiments',
  'assets',
  'models',
  'training',
  'system',
  'settings',
]
const navLabels = ['創作', '作品庫', '比較', '素材', '模型', '訓練', '系統', '設定']
const settingsTab = ref('connection')
async function appearanceShortcut(control: 'theme' | 'layout') {
  settingsTab.value = 'appearance'
  await nextTick()
  document.getElementById('appearance-' + control)?.focus()
}
const visitedSettingsTabs = reactive(new Set<string>())
watch(
  [page, settingsTab],
  ([currentPage, tab]) => {
    if (currentPage === '設定') visitedSettingsTabs.add(tab)
    else visitedSettingsTabs.clear()
  },
  { immediate: true },
)
const display = useStudioPreferences()
const theme = computed({
  get: () => display.value.theme,
  set: (value: 'dark' | 'light') => display.set('theme', value),
})
watch(
  [theme, () => display.value.uiStyle],
  ([nextTheme, uiStyle], [previousTheme]) => {
    const root = document.documentElement
    const switchingTheme = previousTheme && previousTheme !== nextTheme
    if (switchingTheme) root.classList.add('theme-change')
    root.dataset.theme = nextTheme
    root.dataset.ui = uiStyle
    if (switchingTheme) {
      // Apply text and surface colors together before restoring hover transitions.
      void root.offsetHeight
      root.classList.remove('theme-change')
    }
  },
  { immediate: true },
)
const themeAction = computed(() => (theme.value === 'dark' ? '切換至淺色' : '切換至深色'))
const displayReset = ref(false)
function resetDisplay() {
  displayReset.value = display.reset()
}
watch(
  () => ({ ...display.value }),
  () => {
    displayReset.value = false
  },
  { flush: 'sync' },
)
const transferRequest = ref<{ family: 'checkpoint' | 'flux'; token: number } | null>(null)
function openSettingsTransfer(family: 'checkpoint' | 'flux') {
  if (navigate('創作工作台', family)) transferRequest.value = { family, token: Date.now() }
}
const settingsItems = [
  { id: 'connection', icon: 'link', label: '引擎連線' },
  { id: 'paths', icon: 'assets', label: '模型路徑' },
  { id: 'appearance', icon: 'palette', label: '外觀與語言' },
  { id: 'privacy', icon: 'shield', label: '資料與隱私' },
  { id: 'diagnostics', icon: 'monitor', label: '診斷' },
]
type PurposeFamily = 'checkpoint' | 'flux'
const purposeRequests = reactive<Partial<Record<PurposeFamily, { image: boolean; token: number }>>>(
  {},
)
const imagePurposes = reactive({ checkpoint: false, flux: false })
let purposeToken = 0
function requestPurpose(family: PurposeFamily, image: boolean) {
  imagePurposes[family] = image
  purposeRequests[family] = { image, token: ++purposeToken }
}
const hasImagePurpose = computed(() => {
  const mode = studioMode.value
  return (mode === 'checkpoint' || mode === 'flux') && imagePurposes[mode]
})
const purposes = [
  { id: 'text', label: '文字創作', icon: 'text' },
  { id: 'image', label: '圖片重繪', icon: 'redraw' },
  { id: 'inpaint', label: '局部修補', icon: 'inpaint' },
  { id: 'control', label: '結構引導', icon: 'control' },
  { id: 'reference', label: '風格參考', icon: 'reference' },
] as const
type Purpose = (typeof purposes)[number]['id']
const currentPurpose = computed(() => {
  const mode = studioMode.value
  return mode === 'inpaint' || mode === 'control' || mode === 'reference'
    ? mode
    : hasImagePurpose.value
      ? 'image'
      : 'text'
})
function switchesFamily(id: Purpose) {
  return (
    id !== 'text' &&
    (studioMode.value === 'krea2' || (studioMode.value === 'flux' && id !== 'image'))
  )
}
const activePurpose = computed(() => purposes.find((item) => item.id === currentPurpose.value)!)
const activeArchitecture = computed<Architecture>(() =>
  studioMode.value === 'flux' || studioMode.value === 'krea2' ? studioMode.value : 'checkpoint',
)
provide(studioNavigation, {
  recipes: () => selectCreationMode('simple'),
  assets: () => navigate('參考素材'),
  architecture: activeArchitecture,
  destination: (family) => {
    if (family === 'krea2') return '文字創作'
    return imagePurposes[family] ? '圖片重繪' : '文字創作'
  },
  switchTo: (family) => navigate('創作工作台', family),
})
function chooseWorkflow(select: HTMLSelectElement) {
  const id = select.value as Purpose
  select.value = currentPurpose.value
  if (
    switchesFamily(id) &&
    !window.confirm(
      workflowHint.value +
        ' 要切換至 Checkpoint 的「' +
        purposes.find((p) => p.id === id)?.label +
        '」嗎？目前輸入會保留。',
    )
  )
    return
  switchWorkflow(id)
}
function switchWorkflow(id: Purpose) {
  if (id === 'text' || id === 'image') selectPurpose(id === 'image')
  else navigate('創作工作台', id)
}
const workflowHints = {
  inpaint: '只修改選定的區域。',
  control: '依照參考圖的結構創作。',
  reference: '參考一張圖的畫風或角色特徵。',
}
const workflowHint = computed(() => {
  const mode = studioMode.value
  if (mode === 'inpaint' || mode === 'control' || mode === 'reference') return workflowHints[mode]
  if (mode === 'krea2') return 'Krea 2 僅支援文字創作，其餘流程轉至 Checkpoint。'
  if (mode === 'flux') return 'FLUX 僅支援文字與重繪，其餘流程轉至 Checkpoint。'
  return hasImagePurpose.value ? '以一張圖片作為創作起點。' : ''
})
const componentRequest = ref<ComponentChoice>()
provide(applyComponent, (choice) => {
  if (navigate('創作工作台', choice.target === 'lora' ? 'checkpoint' : choice.target))
    componentRequest.value = choice
})
const modelRequest = ref<{ name: string; engineUrl: string; token: number } | null>(null)
function useModel(architecture: string, name?: string, engineUrl?: string) {
  if (!navigate('創作工作台', architecture === 'flux' ? 'flux' : 'checkpoint')) return
  if (architecture !== 'flux' && name && engineUrl)
    modelRequest.value = { name, engineUrl, token: Date.now() }
}
const assetRequest = ref<{ id: string; purpose: string; token: number } | null>(null)
function useAsset(id: string, purpose: string) {
  const mode =
    purpose === 'inpaint' || purpose === 'flux'
      ? purpose
      : purpose === 'composition'
        ? 'control'
        : purpose === 'style' || purpose === 'character'
          ? 'reference'
          : 'checkpoint'
  if (!navigate('創作工作台', mode)) return
  assetRequest.value = { id, purpose, token: Date.now() }
}
function selectPurpose(image: boolean) {
  if (studioMode.value === 'krea2' && !image) return
  const family = studioMode.value === 'flux' ? 'flux' : 'checkpoint'
  if (navigate('創作工作台', family)) requestPurpose(family, image)
}
function openFluxImage() {
  if (!navigate('創作工作台', 'flux')) return
  requestPurpose('flux', true)
}
function openConnection() {
  settingsTab.value = 'connection'
  navigate('設定')
}
async function openPathTab() {
  settingsTab.value = 'paths'
  await nextTick()
  document.getElementById('settings-tab-paths')?.focus()
}
function settingsPaths() {
  settingsTab.value = 'paths'
  navigate('設定')
}
async function testConnection() {
  const address = url.value.trim()
  if (!alive || connectionAction.value || !address) return
  connectionAction.value = 'testing'
  message.value = `正在測試 ${address} 的連線…`
  try {
    const result = await api<{ connected: boolean; error?: string }>('engine/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comfy_url: address }),
    })
    if (!alive) return
    message.value = result.connected
      ? `測試連線成功，${address} 可連線（尚未保存）。`
      : `測試 ${address} 的連線失敗。${result.error || '原設定未變更。'}`
  } catch (e) {
    if (alive)
      message.value = `測試 ${address} 的連線失敗。${e instanceof Error ? e.message : '原設定未變更。'}`
  } finally {
    if (alive) connectionAction.value = null
  }
}
</script>
<template>
  <div
    class="layout atelier-shell"
    :class="{ 'system-page': page === '系統資訊', 'studio-page': page === '創作工作台' }"
  >
    <a class="skip-link" href="#main-content" @click.prevent="focusMain">跳至主要內容</a>
    <header class="app-topbar"
      ><a
        class="brand"
        aria-label="Model Atelier · 系統資訊"
        title="Model Atelier · 系統資訊"
        href="#/system"
        @click.prevent="navigate('系統資訊')"
        ><svg class="brand-icon" viewBox="0 0 38 34" aria-hidden="true">
          <path fill="#8c74ef" d="M0 29 10 5q1.5-3.5 5-3h4L8 29q-1 2.5-4 2.5H2q-3 0-2-2.5" />
          <path fill="#cbbdff" d="m10.8 3.9 8.4 20.7 4.7-11.8L20 4q-.8-2-3-2h-3q-2.3 0-3.2 1.9" />
          <path fill="#aa91ff" d="M14 31.5 25.3 4Q26 2 29 2h3l-10.8 27Q20 31.5 18 31.5Z" />
          <path
            fill="#d4c9ff"
            d="M26.2 3q1-1 2.7-1H31q1.9 0 2.3 2L38 29q.4 2.5-2 2.5h-4q-2 0-2.5-2.6l-2.7-22Z"
          /></svg
        ><span>Model Atelier</span></a
      ><h1>{{ page === '作品庫' && galleryComparison ? '作品比較' : page }}</h1
      ><PageTabs
        v-if="page === '創作工作台'"
        id="creation-mode"
        label="創作模式"
        :items="creationModeItems"
        :model-value="studioMode === 'simple' ? 'simple' : 'advanced'"
        @update:model-value="selectCreationMode" /><div class="top-tools"
        ><span class="connection-status"
          ><span class="dot" :class="{ online: engine?.connected }"></span
          >{{
            engine?.connected
              ? '引擎已連線'
              : engine && engine.diagnostics?.matches_selected_engine !== false
                ? '引擎未連線'
                : '連線狀態未知'
          }}<span class="device-name" :title="engineDevice">{{ engineDevice }}</span></span
        ><button class="secondary connection-link" @click="openConnection">連線設定</button
        ><TaskDrawer
          ref="taskDrawer"
          v-model:open="drawerOpen"
          @locate="locateJob"
          @gallery="openJobGallery" />
        <UiStyleSwitch compact />
        <button
          type="button"
          class="icon-action"
          :title="themeAction"
          :aria-label="themeAction"
          @click="theme = theme === 'dark' ? 'light' : 'dark'"
          ><UiIcon :name="theme === 'dark' ? 'sun' : 'moon'" :size="18" /></button></div
    ></header>
    <aside class="rail"
      ><nav aria-label="主要導覽"
        ><button
          v-for="(item, i) in pages"
          :key="item"
          :class="{ active: page === item, 'nav-management': item === '系統資訊' }"
          :aria-label="item"
          :aria-current="page === item ? 'page' : undefined"
          :title="item"
          @click="navigate(item)"
          ><UiIcon :name="navIcons[i]!" :size="24" />{{ navLabels[i] }}</button
        ></nav
      ></aside
    >
    <main id="main-content" tabindex="-1"
      ><p v-if="display.error.value" class="notice warning preference-error" role="status">{{
        display.error.value
      }}</p>
      <section
        class="content"
        :class="{
          'studio-content': page === '創作工作台',
          'studio-image-purpose':
            page === '創作工作台' &&
            (hasImagePurpose || !['simple', 'checkpoint', 'krea2'].includes(studioMode)),
          'krea-content': page === '創作工作台' && studioMode === 'krea2',
          'simple-content': page === '創作工作台' && studioMode === 'simple',
          'system-content': page === '系統資訊',
        }"
        :id="
          page === '創作工作台'
            ? 'creation-mode-panel-' + (studioMode === 'simple' ? 'simple' : 'advanced')
            : undefined
        "
        :role="page === '創作工作台' ? 'tabpanel' : undefined"
        :aria-labelledby="
          page === '創作工作台'
            ? 'creation-mode-tab-' + (studioMode === 'simple' ? 'simple' : 'advanced')
            : undefined
        "
      >
        <p v-if="routeNotice" class="notice" role="status">{{ routeNotice }}</p>
        <template v-if="page === '創作工作台' && studioMode !== 'simple'"
          ><div class="studio-navigation"
            ><div v-if="display.value.uiStyle === 'essential'" class="workflow-menu">
              <div class="workflow-choice">
                <UiIcon :name="activePurpose.icon" :size="17" />
                <select
                  aria-label="創作工作流程"
                  :value="currentPurpose"
                  @change="chooseWorkflow($event.target as HTMLSelectElement)"
                >
                  <option v-for="item in purposes" :key="item.id" :value="item.id"
                    >{{ item.label
                    }}{{ switchesFamily(item.id) ? '（轉至 Checkpoint）' : '' }}</option
                  >
                </select>
              </div>
              <button
                class="secondary recipe-shortcut"
                aria-label="起始配方"
                title="起始配方"
                @click="selectCreationMode('simple')"
                ><UiIcon name="layers" :size="16" /><span>起始配方</span></button
              ><div id="workflow-tools"></div>
            </div>
            <div v-else class="workflow-switch" role="group" aria-label="創作工作流程">
              <button
                v-for="item in purposes"
                :key="item.id"
                :aria-pressed="currentPurpose === item.id"
                :title="switchesFamily(item.id) ? '此架構不支援，轉至 Checkpoint' : undefined"
                @click="switchWorkflow(item.id)"
              >
                <UiIcon :name="item.icon" />{{ item.label }}
              </button></div
            ><div
              v-if="
                display.value.uiStyle === 'advanced' &&
                (studioMode === 'checkpoint' || studioMode === 'flux' || studioMode === 'krea2')
              "
              class="architecture-switch"
              role="group"
              aria-label="模型執行架構"
              ><button
                class="secondary"
                :aria-pressed="studioMode === 'checkpoint'"
                @click="navigate('創作工作台', 'checkpoint')"
                >Checkpoint／SDXL</button
              ><button
                class="secondary"
                :aria-pressed="studioMode === 'flux'"
                @click="navigate('創作工作台', 'flux')"
                >FLUX.1 [schnell]</button
              ><button
                class="secondary"
                :aria-pressed="studioMode === 'krea2'"
                @click="navigate('創作工作台', 'krea2')"
                >Krea 2 Turbo</button
              ></div
            ><p v-if="workflowHint" class="workflow-hint">{{ workflowHint }}</p></div
          ></template
        >
        <KeepAlive
          include="SimpleCreation,CreationStudio,FluxStudio,Krea2Studio,InpaintStudio,ControlStudio,ReferenceStudio"
          ><SimpleCreation
            v-if="page === '創作工作台' && studioMode === 'simple'"
            @assets="navigate('參考素材')"
            @advanced="transferSimple"
            @models="openSimpleModels"
            @settings="openConnection"
            @gallery="navigate('作品庫', studioMode, $event)" /><CreationStudio
            :component-request="componentRequest?.target === 'lora' ? componentRequest : undefined"
            :simple-request="
              simpleTransfer &&
              'checkpoint' in simpleTransfer.settings &&
              !('ipadapter_name' in simpleTransfer.settings)
                ? simpleTransfer
                : null
            "
            :transfer-request="
              transferRequest?.family === 'checkpoint' ? transferRequest.token : undefined
            "
            v-else-if="
              (page === '創作工作台' && studioMode === 'checkpoint') || page === '實驗比較'
            "
            :workspace="page === '實驗比較' ? 'experiments' : 'studio'"
            :purpose-request="purposeRequests.checkpoint"
            @purpose="imagePurposes.checkpoint = $event"
            :asset-request="assetRequest?.purpose === 'unspecified' ? assetRequest : null"
            :model-request="modelRequest"
            :restore-request="restoreRequest"
            @models="navigate('模型庫')"
            @assets="navigate('參考素材')"
            @gallery="navigate('作品庫', studioMode, $event)"
            @studio="navigate('創作工作台', 'checkpoint')" /><FluxStudio
            :asset-request="assetRequest?.purpose === 'flux' ? assetRequest : null"
            :simple-request="
              simpleTransfer && 'diffusion_model' in simpleTransfer.settings ? simpleTransfer : null
            "
            :transfer-request="
              transferRequest?.family === 'flux' ? transferRequest.token : undefined
            "
            :purpose-request="purposeRequests.flux"
            @purpose="imagePurposes.flux = $event"
            v-else-if="page === '創作工作台' && studioMode === 'flux'"
            :restore-request="fluxRestoreRequest"
            @models="navigate('模型庫')"
            @assets="navigate('參考素材')"
            @gallery="navigate('作品庫', studioMode, $event)" /><Krea2Studio
            v-else-if="page === '創作工作台' && studioMode === 'krea2'"
            :simple-request="simpleTransfer"
            :restore-request="krea2RestoreRequest"
            @gallery="openJobGallery" /><InpaintStudio
            :asset-request="assetRequest?.purpose === 'inpaint' ? assetRequest : null"
            v-else-if="page === '創作工作台' && studioMode === 'inpaint'"
            :restore-request="inpaintRestoreRequest"
            @models="navigate('模型庫')"
            @assets="navigate('參考素材')"
            @gallery="navigate('作品庫', studioMode, $event)" /><ControlStudio
            :component-request="
              componentRequest?.target === 'control' ? componentRequest : undefined
            "
            :asset-request="assetRequest?.purpose === 'composition' ? assetRequest : null"
            v-else-if="page === '創作工作台' && studioMode === 'control'"
            :restore-request="controlRestoreRequest"
            @models="navigate('模型庫')"
            @assets="navigate('參考素材')"
            @gallery="navigate('作品庫', studioMode, $event)" /><ReferenceStudio
            :component-request="
              componentRequest?.target === 'reference' ? componentRequest : undefined
            "
            :asset-request="
              assetRequest?.purpose === 'style' || assetRequest?.purpose === 'character'
                ? assetRequest
                : null
            "
            v-else-if="page === '創作工作台' && studioMode === 'reference'"
            :simple-request="
              simpleTransfer && 'ipadapter_name' in simpleTransfer.settings ? simpleTransfer : null
            "
            :restore-request="referenceRestoreRequest"
            @models="navigate('模型庫')"
            @assets="navigate('參考素材')"
            @gallery="navigate('作品庫', studioMode, $event)"
        /></KeepAlive>
        <SystemWorkspace
          v-if="page === '系統資訊'"
          :system="system"
          :engine="engine"
          :selected-url="savedUrl"
          :stale="systemStale"
          :busy="busy"
          :error="error"
          @refresh="refresh()"
          @settings="openConnection"
          @paths="settingsPaths"
        />
        <template v-else-if="page === '設定'"
          ><div class="page-intro"
            ><div
              ><h2><UiIcon name="settings" :size="25" class="page-mark" />偏好設定</h2
              ><p>{{
                display.value.uiStyle === 'essential'
                  ? '先確認引擎連線，再調整常用設定。'
                  : '管理引擎、模型目錄、顯示偏好與診斷資料。'
              }}</p></div
            ></div
          ><div class="settings-workspace"
            ><PageTabs
              id="settings"
              v-model="settingsTab"
              label="設定分類"
              :items="settingsItems"
              vertical /><div
              ><section
                v-show="settingsTab === 'connection'"
                id="settings-panel-connection"
                role="tabpanel"
                aria-labelledby="settings-tab-connection"
                ><form class="panel settings" @submit.prevent="save"
                  ><h2><UiIcon name="link" :size="20" />引擎連線</h2
                  ><p v-if="display.value.uiStyle === 'advanced'"
                    >先啟動
                    ComfyUI，再填入服務位址。設定保存在平台資料庫，可使用本機或你管理的遠端執行主機。</p
                  ><label for="url">引擎位址</label
                  ><input
                    id="url"
                    v-model="url"
                    @input="message = ''"
                    :disabled="connectionAction !== null"
                    required
                    type="url"
                    spellcheck="false"
                    placeholder="http://127.0.0.1:8188" /><div class="actions"
                    ><button
                      type="button"
                      class="secondary"
                      :disabled="connectionAction !== null || !url.trim()"
                      @click="testConnection"
                      ><UiIcon name="monitor" :size="16" />{{
                        connectionAction === 'testing' ? '測試中…' : '測試（不保存）'
                      }}</button
                    ><button class="primary" :disabled="connectionAction !== null"
                      ><UiIcon name="save" :size="16" />{{
                        connectionAction === 'saving' ? '保存中…' : '保存並套用'
                      }}</button
                    ></div
                  ><p class="active-address"
                    >目前套用　<code>{{ savedUrl || '未知' }}</code>
                    <strong v-if="url !== savedUrl"> · 位址尚未保存</strong></p
                  >
                  <p role="status">{{ message }}</p
                  ><p
                    v-if="engine"
                    class="connection-result"
                    :class="{ connected: engine.connected }"
                    ><UiIcon :name="engine.connected ? 'verified' : 'warning'" :size="18" />{{
                      engine.connected
                        ? url !== savedUrl
                          ? '已套用的引擎連線正常'
                          : 'ComfyUI 連線成功'
                        : engine.error || '目前套用的引擎未連線'
                    }}</p
                  ><p class="footnote"
                    >測試不修改設定；保存後套用選定引擎，不會啟動或重新啟動
                    ComfyUI。連線成功後仍需確認模型與必要元件。</p
                  ><button type="button" class="secondary" @click="navigate('系統資訊')"
                    >查看引擎執行環境<UiIcon name="arrow" :size="16" /></button
                ></form>
                <section
                  v-if="display.value.uiStyle === 'essential'"
                  class="panel common-settings"
                  aria-label="常用設定"
                >
                  <h2>常用設定</h2>
                  <div>
                    <button type="button" class="secondary" @click="appearanceShortcut('theme')"
                      ><UiIcon name="palette" :size="16" />外觀 ·
                      {{ theme === 'dark' ? '深色' : '淺色' }}</button
                    >
                    <button type="button" class="secondary" @click="appearanceShortcut('layout')"
                      ><UiIcon name="gallery" :size="16" />作品排版 ·
                      {{
                        { fixed: '固定', masonry: '瀑布流', list: '清單' }[display.value.artworks]
                      }}</button
                    >
                    <button type="button" class="secondary" @click="openPathTab"
                      ><UiIcon name="assets" :size="16" />管理模型路徑</button
                    >
                  </div></section
                ></section
              ><section
                v-show="settingsTab === 'paths'"
                id="settings-panel-paths"
                role="tabpanel"
                aria-labelledby="settings-tab-paths"
                ><LocalModelPaths
                  v-if="visitedSettingsTabs.has('paths')"
                  :selected-engine-url="savedUrl"
                  :expanded="display.value.uiStyle === 'advanced'" /></section
              ><section
                v-show="settingsTab === 'appearance'"
                id="settings-panel-appearance"
                role="tabpanel"
                aria-labelledby="settings-tab-appearance"
                class="panel appearance-panel"
                ><div class="appearance-heading"
                  ><h2><UiIcon name="palette" :size="20" />外觀與語言</h2
                  ><span class="chip">此瀏覽器</span></div
                ><dl class="appearance-options"
                  ><div class="appearance-option"
                    ><dt>介面風格<small>調整全站資訊密度，保留目前的創作方式與主題。</small></dt>
                    <dd class="appearance-value"><UiStyleSwitch /></dd></div
                  ><div class="appearance-option"
                    ><dt
                      ><label for="appearance-theme">外觀</label
                      ><small id="appearance-theme-description">介面的背景與重點配色</small></dt
                    ><dd class="appearance-value appearance-theme"
                      ><UiIcon
                        :name="theme === 'dark' ? 'moon' : 'sun'"
                        :size="18"
                        class="theme-symbol"
                      /><select
                        v-model="theme"
                        id="appearance-theme"
                        aria-describedby="appearance-theme-description"
                        ><option value="dark">深色</option
                        ><option value="light">淺色</option></select
                      ></dd
                    ></div
                  ><div class="appearance-option"
                    ><dt
                      ><label for="appearance-layout">作品庫預設排版</label>
                      <small>與作品庫的排版選擇同步。</small></dt
                    >
                    <dd class="appearance-value"
                      ><select
                        id="appearance-layout"
                        :value="display.value.artworks"
                        @change="
                          display.set(
                            'artworks',
                            ($event.target as HTMLSelectElement)
                              .value as typeof display.value.artworks,
                          )
                        "
                      >
                        <option value="fixed">固定</option
                        ><option value="masonry">瀑布流</option
                        ><option value="list">清單</option>
                      </select></dd
                    ></div
                  ><div class="appearance-option"
                    ><dt
                      ><label for="appearance-language">介面語言</label
                      ><small id="appearance-language-description"
                        >平台選單與操作文字的顯示語言</small
                      ></dt
                    ><dd class="appearance-value"
                      ><select
                        id="appearance-language"
                        aria-describedby="appearance-language-description"
                        ><option value="zh-TW">繁體中文</option></select
                      ></dd
                    ></div
                  ></dl
                ><p class="appearance-note"
                  >重設後會套用簡潔模式與深色主題，恢復預設排版並收合設定區。草稿與待確認請求會保留。</p
                >
                <button type="button" class="secondary" @click="resetDisplay"
                  ><UiIcon name="refresh" :size="16" />重設顯示偏好</button
                >
                <p v-if="displayReset" role="status">已恢復預設排版與區塊展開狀態。</p> </section
              ><section
                v-show="settingsTab === 'privacy'"
                id="settings-panel-privacy"
                role="tabpanel"
                aria-labelledby="settings-tab-privacy"
                class="panel"
                ><h2><UiIcon name="shield" :size="20" />資料與隱私</h2
                ><p
                  >作品、素材與設定保存在平台的資料目錄。使用遠端引擎時，生成需要的提示詞與輸入圖會送往你選定的引擎。</p
                ><p
                  >封存可隨時還原，不會刪除圖片或釋放容量。完整備份沿用專案的停機備份流程；快取清除尚未開放。</p
                ><h3>創作設定匯出／匯入</h3
                ><p>前往工作台查看目前參數，再明確匯出 JSON；進入頁面不會保存、套用或生成。</p
                ><div class="settings-export-links"
                  ><button class="secondary" @click="openSettingsTransfer('checkpoint')"
                    >Checkpoint 設定匯出／匯入</button
                  ><button class="secondary" @click="openSettingsTransfer('flux')"
                    >FLUX 設定匯出／匯入</button
                  ></div
                ><p class="footnote"
                  >設定 JSON
                  會包含創作使用的引擎位址與參數，不包含平台整體設定、作品、素材圖片或模型權重。完整備份請使用專案既有的停機備份流程；附加與局部編輯流程的交換能力以工作台說明為準。</p
                ><button class="secondary" @click="navigate('系統資訊')"
                  >查看資料位置與磁碟容量</button
                ></section
              ><section
                v-show="settingsTab === 'diagnostics'"
                id="settings-panel-diagnostics"
                role="tabpanel"
                aria-labelledby="settings-tab-diagnostics"
                ><DiagnosticsPanel
                  v-if="visitedSettingsTabs.has('diagnostics')" /></section></div></div
        ></template>
        <ModelLibrary
          v-if="page === '模型庫'"
          :initial-category="simpleModelCategory"
          @entered="simpleModelCategory = 'checkpoint'"
          @create="useModel"
          @settings="openConnection"
        />
        <AssetLibrary
          v-else-if="page === '參考素材'"
          @use="useAsset"
          @open-flux-image="openFluxImage"
          @dirty="assetDirty = $event"
        />
        <TrainingWorkspace
          v-else-if="page === '訓練工作區'"
          @dirty="trainingDirty = $event"
          @experiments="navigate('實驗比較')"
        />
        <ArtworkLibrary
          v-else-if="page === '作品庫'"
          :job-id="galleryJob"
          :artwork-id="artworkTarget"
          :comparing="galleryComparison"
          @compare="navigate('作品庫', studioMode, galleryJob, $event)"
          @studio="navigate('創作工作台')"
          @restore="restoreArtwork"
          @dirty="artworkNotesDirty = $event"
        /> </section></main
  ></div>
</template>
