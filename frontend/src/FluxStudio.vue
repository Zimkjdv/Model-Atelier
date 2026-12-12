<script setup lang="ts">
import StudioArchitecture from './StudioArchitecture.vue'
import { useStudioPreferences } from './studioPreferences'
const display = useStudioPreferences()
import SamplingDrawer from './SamplingDrawer.vue'
import UiIcon from './UiIcon.vue'
import DraftShortcuts from './DraftShortcuts.vue'
import StudioUtilityBar from './StudioUtilityBar.vue'
import { generationFieldProblems, vFieldError, type PreflightBlocker } from './generationPreflight'
import SizePresets from './SizePresets.vue'
import StudioPreview from './StudioPreview.vue'
import { provideResultStage } from './resultStage'
import type { Job as PreviewJob } from './jobEvents'
provideResultStage()
const previewJob = ref<PreviewJob | null>(null)
import { apiJson as api } from './apiClient'
import { createRequestScope } from './requestScope'
import { useUnsavedChanges } from './unsavedChanges'
import UnsavedChangesNotice from './UnsavedChangesNotice.vue'
import {
  computed,
  inject,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue'
import GenerationPanel from './GenerationPanel.vue'
import { generationFamily, generationNavigation } from './generationNavigation'
import PromptConverter from './PromptConverter.vue'
import FluxExtensionStudio from './FluxExtensionStudio.vue'
import { isFluxExtension, type FluxExtensionRestoration } from './fluxExtensions'
import ComponentSnapshot from './ComponentSnapshot.vue'
import RuntimeSnapshot from './RuntimeSnapshot.vue'
import SettingsTransfer from './SettingsTransfer.vue'
import { copySettings, type ImportPreview } from './settingsTransfer'
import type { RuntimeMetadata } from './runtimeMetadata'
import type { SimpleTransfer } from './simpleCreation'
import { templateSelection, type TemplateSelection, type TemplateContext } from './templateContext'
import {
  fluxProblem,
  fluxRoles,
  fluxWorkflowId,
  newFlux,
  type FluxCatalog,
  type FluxForm,
  type ComponentSnapshot as ComponentMetadata,
} from './fluxSettings'

type Draft = FluxForm & {
  id: string
  revision: number
  updated_at: string
  template_selection?: TemplateSelection | null
}
type Restoration = {
  template_context?: TemplateContext | null
  settings: FluxForm
  component_metadata: ComponentMetadata[] | null
  runtime_metadata?: RuntimeMetadata | null
  engine_matches: boolean
  warnings: string[]
}
const props = defineProps<{
  assetRequest?: { id: string; token: number } | null

  simpleRequest?: SimpleTransfer | null
  transferRequest?: number
  purposeRequest?: { image: boolean; token: number } | null
  restoreRequest?: { artworkId: string; token: number } | null
}>()
const emit = defineEmits<{
  models: []
  assets: []
  gallery: [id: string]
  purpose: [image: boolean]
}>()
watch(
  () => props.transferRequest,
  (value) => {
    if (value) showExtensions.value = false
  },
)
const showExtensions = ref(false),
  extensionsOpened = ref(false)
const extensionImage = ref(false)
watch(
  () => showExtensions.value && extensionImage.value,
  (image) => emit('purpose', image),
)
const extensionRestoration = ref<FluxExtensionRestoration | null>(null)
watch(
  () => props.assetRequest,
  (request) => {
    if (request) openExtensions()
  },
  { immediate: true },
)
function openExtensions() {
  extensionsOpened.value = true
  showExtensions.value = true
}
const taskNavigation = inject(generationNavigation, null)
watch(
  () => taskNavigation?.target.value,
  (target) => {
    if (!target) return
    const family = generationFamily(target.job)
    if (family === 'flux-addon') openExtensions()
    else if (family === 'flux') showExtensions.value = false
  },
  { immediate: true },
)
const form = reactive(newFlux()),
  records = ref<Draft[]>([]),
  catalog = ref<FluxCatalog | null>(null)
const sourceTemplate = ref<TemplateSelection | null>(null)
const currentEngine = ref(''),
  id = ref<string | null>(null),
  revision = ref<number | null>(null)
const busy = ref(false),
  loading = ref(false),
  error = ref(''),
  message = ref('')
const generationBusy = ref(false),
  generationPending = ref(false)
const saved = ref(JSON.stringify(form)),
  origin = ref<Restoration | null>(null)
const previewJson = ref('')
const pending = ref<Draft | Restoration | 'new' | null>(null)
const savedTemplate = ref('null')
const dirty = computed(
  () =>
    saved.value !== JSON.stringify(form) ||
    JSON.stringify(sourceTemplate.value) !== savedTemplate.value,
)
const savingDraft = ref(false)
useUnsavedChanges(dirty, savingDraft)
const problem = computed(() => fluxProblem(form))
const block = computed(
  () =>
    problem.value ||
    (currentEngine.value !== form.engine_url
      ? '原引擎與目前設定不同；請確認設定或建立目前引擎的新草稿。'
      : ''),
)
const loads = createRequestScope(),
  restores = createRequestScope()
let mounted = false,
  restoredToken = 0,
  restoring = false

function model(role: (typeof fluxRoles)[number]) {
  return catalog.value?.engine_url === form.engine_url
    ? catalog.value.groups[role.category]?.find((item) => item.name === form[role.key])
    : undefined
}
function choices(category: string) {
  return catalog.value?.engine_url === form.engine_url
    ? catalog.value.groups[category]?.filter((item) => item.listed) || []
    : []
}
async function load(sync = false) {
  const request = loads.begin()
  loading.value = true
  error.value = ''
  try {
    const settings = await api('settings', { signal: request.signal })
    const [inventory, drafts, description] = await Promise.all([
      api(
        'flux/components' + (sync ? '/sync' : ''),
        sync
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ engine_url: settings.comfy_url }),
              signal: request.signal,
            }
          : { signal: request.signal },
      ),
      api('flux/drafts', { signal: request.signal }),
      api('flux/workflow', { signal: request.signal }),
    ])
    const latest = await api('settings', { signal: request.signal })
    if (!request.isCurrent()) return
    currentEngine.value = latest.comfy_url
    if (
      description.id !== fluxWorkflowId ||
      description.cfg !== 1 ||
      description.gpu_verified !== false
    )
      throw new Error('FLUX 流程描述不相容；請更新平台。')
    records.value = drafts
    if (latest.comfy_url !== settings.comfy_url || inventory.engine_url !== latest.comfy_url) {
      catalog.value = null
      throw new Error('查詢期間引擎設定已變更，請重新整理。')
    }
    catalog.value = inventory
    if (!form.engine_url) {
      form.engine_url = currentEngine.value
      saved.value = JSON.stringify({ ...JSON.parse(saved.value), engine_url: currentEngine.value })
    }
    if (inventory.sync_error) error.value = inventory.sync_error
  } catch (e) {
    if (request.isCurrent() && !(e instanceof DOMException && e.name === 'AbortError'))
      error.value = e instanceof Error ? e.message : '讀取失敗'
  } finally {
    if (request.isCurrent()) loading.value = false
  }
}
function apply(value: Draft | Restoration | 'new') {
  sourceTemplate.value =
    value === 'new'
      ? null
      : 'settings' in value
        ? templateSelection(value.template_context)
        : value.template_selection || null
  if (value === 'new') {
    Object.assign(form, newFlux(currentEngine.value))
    id.value = null
    revision.value = null
    origin.value = null
  } else if ('settings' in value) {
    Object.assign(form, value.settings)
    id.value = null
    revision.value = null
    origin.value = value
  } else {
    const settings = Object.fromEntries(
      Object.keys(newFlux()).map((key) => [key, value[key as keyof FluxForm]]),
    )
    Object.assign(form, settings)
    id.value = value.id
    revision.value = value.revision
    origin.value = null
  }
  saved.value = typeof value === 'object' && 'settings' in value ? '' : JSON.stringify(form)
  savedTemplate.value = JSON.stringify(sourceTemplate.value)
  pending.value = null
  message.value = '已載入設定；尚未提交生成。'
}
function choose(value: Draft | Restoration | 'new') {
  if (dirty.value) pending.value = value
  else apply(value)
}
function importSettings(value: ImportPreview) {
  if (busy.value || loading.value || pending.value || !('diffusion_model' in value.bundle.settings))
    return
  Object.assign(form, copySettings(value.bundle.settings))
  sourceTemplate.value = null
  id.value = null
  revision.value = null
  origin.value = null
  saved.value = ''
  error.value = ''
  message.value = 'FLUX 設定已載入為未保存的新草稿；請確認元件，尚未提交生成。'
}
async function save(asNew = false) {
  if (busy.value || problem.value) return
  savingDraft.value = true
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    const existing = !asNew && id.value
    const value = (await api('flux/drafts' + (existing ? '/' + id.value : ''), {
      method: existing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        ...(sourceTemplate.value ? { template_selection: sourceTemplate.value } : {}),
        ...(existing ? { revision: revision.value } : {}),
      }),
    })) as Draft
    id.value = value.id
    revision.value = value.revision
    saved.value = JSON.stringify(form)
    savedTemplate.value = JSON.stringify(sourceTemplate.value)
    records.value = [value, ...records.value.filter((item) => item.id !== value.id)]
    message.value = 'FLUX 草稿已保存；未啟動 GPU 任務。'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失敗'
  } finally {
    busy.value = false
    savingDraft.value = false
  }
}
async function restore(path: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  const request = restores.begin()
  restoring = true
  try {
    const value = await api<Restoration | FluxExtensionRestoration>(path, {
      signal: request.signal,
    })
    if (request.isCurrent()) {
      if (isFluxExtension(value.settings.workflow_id)) {
        extensionRestoration.value = value as FluxExtensionRestoration
        openExtensions()
      } else {
        showExtensions.value = false
        choose(value as Restoration)
      }
    }
  } catch (e) {
    if (request.isCurrent()) error.value = e instanceof Error ? e.message : '載入失敗'
  } finally {
    if (request.isCurrent()) {
      busy.value = false
      restoring = false
    }
  }
}
async function downloadPreview() {
  if (busy.value || problem.value) return
  busy.value = true
  error.value = ''
  try {
    const value = await api('flux/workflow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (typeof value.workflow_json !== 'string')
      throw new Error('JSON 匯出格式不相容；未使用瀏覽器轉換數值。')
    previewJson.value = value.workflow_json
    const url = URL.createObjectURL(new Blob([value.workflow_json], { type: 'application/json' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'model-atelier-flux-workflow.json'
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    message.value = '完整 JSON 已匯出；未建立任務。'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '匯出失敗'
  } finally {
    busy.value = false
  }
}
watch(
  () => props.restoreRequest,
  (value) => {
    if (!value || value.token === restoredToken) return
    restoredToken = value.token
    void restore('flux/artworks/' + value.artworkId + '/creation-settings')
  },
  { immediate: true },
)
onMounted(async () => {
  await load()
  mounted = true
})
onActivated(() => {
  if (mounted) void load()
})
function cancelLoad() {
  loads.cancel()
  restores.cancel()
  loading.value = false
  if (restoring) {
    busy.value = false
    restoring = false
  }
}
onDeactivated(cancelLoad)
onBeforeUnmount(() => {
  cancelLoad()
  loads.dispose()
  restores.dispose()
})
watch(
  () => props.purposeRequest,
  (request) => {
    if (!request) return
    if (request.image) openExtensions()
    else showExtensions.value = false
  },
)
onMounted(() => {
  if (props.purposeRequest?.image) openExtensions()
})
const fieldProblems = computed(() => generationFieldProblems(form))
let appliedSimpleToken = 0
watch(
  [() => props.simpleRequest, () => busy.value, () => loading.value],
  ([request]) => {
    if (!request || request.token === appliedSimpleToken || busy.value || loading.value) return
    appliedSimpleToken = request.token
    if (!('diffusion_model' in request.settings)) return
    if (
      pending.value ||
      (dirty.value && !window.confirm('帶入簡易配方會取代目前 FLUX 工作台的未保存設定，確定載入？'))
    )
      return
    showExtensions.value = false
    Object.assign(form, copySettings(request.settings))
    sourceTemplate.value = request.templateSelection ? { ...request.templateSelection } : null
    id.value = null
    revision.value = null
    origin.value = null
    saved.value = ''
    error.value = ''
    message.value = '簡易配方已帶入為新 FLUX 草稿；完整參數已保留，尚未生成。'
  },
  { immediate: true, flush: 'post' },
)
const preflightBlockers = computed(() => {
  const issues: PreflightBlocker[] = []
  if (currentEngine.value !== form.engine_url || !form.engine_url)
    issues.push({ message: '原引擎與目前設定不同，請確認原引擎。', action: 'settings' })
  if (problem.value) issues.push({ message: problem.value })
  return issues
})
function openComponents(event: MouseEvent) {
  const button = event.currentTarget as HTMLElement
  button.closest('dialog')?.close()
  const details = button.closest('form')?.querySelector<HTMLDetailsElement>('.studio-advanced')
  if (details) {
    details.open = true
    details.querySelector<HTMLElement>('#flux-diffusion_model')?.focus()
  }
}
</script>

<template>
  <section aria-label="FLUX 創作工作台">
    <div class="flux-toolbar flux-mode-switch" role="group" aria-label="FLUX 工作流程"
      ><button class="secondary" :aria-pressed="!showExtensions" @click="showExtensions = false"
        >FLUX 純文生圖</button
      ><button class="secondary" :aria-pressed="showExtensions" @click="openExtensions"
        >FLUX LoRA／圖生圖</button
      ></div
    >
    <FluxExtensionStudio
      v-if="extensionsOpened"
      v-show="showExtensions"
      :restoration="extensionRestoration"
      :track-tasks="showExtensions"
      @purpose="extensionImage = $event"
      :asset-request="assetRequest"
      :image-request="purposeRequest?.image ? purposeRequest.token : undefined"
      @models="emit('models')"
      @assets="emit('assets')"
      @gallery="emit('gallery', $event)"
    />
    <div v-show="!showExtensions">
      <div class="studio-workbench"
        ><div class="studio-settings"
          ><div class="studio-fields-scroll text-settings-scroll">
            <p v-if="error" class="notice warning" role="alert">{{ error }}</p>
            <p v-if="message" class="notice" role="status">{{ message }}</p>
            <div v-if="pending" class="notice warning" role="alert"
              ><p>載入會取代目前未保存的 FLUX 內容。</p
              ><button class="secondary" @click="pending = null">繼續編輯</button>
              <button class="secondary" @click="apply(pending)">捨棄變更並載入 FLUX</button></div
            ><form class="panel flux-editor" aria-label="FLUX 創作設定" @submit.prevent="save()"
              ><fieldset :disabled="busy">
                <StudioArchitecture
                  :model="form.diffusion_model || 'FLUX.1 [schnell]'"
                  detail="FLUX · 純文生圖 · 四元件"
                >
                  <button type="button" class="secondary" @click="openComponents">元件設定</button>
                </StudioArchitecture>
                <PromptConverter
                  editor-id="flux-prompt"
                  :current-prompt="form.prompt"
                  :context-key="
                    JSON.stringify([
                      form.engine_url,
                      form.diffusion_model,
                      form.clip_l,
                      form.t5xxl,
                      form.vae,
                    ])
                  "
                  profile="flux"
                  :disabled="busy || loading || !!pending || generationBusy || generationPending"
                  @apply="form.prompt = $event"
                >
                  <textarea
                    v-field-error:prompt="fieldProblems.prompt"
                    id="flux-prompt"
                    v-model="form.prompt"
                    maxlength="20000"
                    rows="5"
                    aria-describedby="flux-prompt-hint"
                    placeholder="例如：A peaceful mountain lake, soft morning light"
                  />
                </PromptConverter>
                <template v-if="display.value.uiStyle === 'advanced'"
                  ><p class="size-presets-label">模型</p>
                  <div class="studio-model-summary"
                    ><span>FLUX.1 [schnell] · 四元件</span
                    ><button type="button" class="text-button" @click="openComponents"
                      >元件設定</button
                    ></div
                  > </template
                ><SizePresets
                  family="flux"
                  :width="form.width"
                  :height="form.height"
                  :disabled="busy"
                  @select="
                    (w, h) => {
                      form.width = w
                      form.height = h
                    }
                  "
                />
                <SamplingDrawer
                  :settings="form"
                  v-model:seed="form.seed"
                  @apply="Object.assign(form, $event)"
                />
                <details class="studio-advanced"
                  ><summary>進階設定</summary><label for="flux-title">FLUX 草稿名稱</label
                  ><input
                    v-field-error:title="fieldProblems.title"
                    id="flux-title"
                    v-model="form.title"
                    required
                    maxlength="100"
                  />
                  <div v-for="role in fluxRoles" :key="role.key" class="flux-role"
                    ><label :for="'flux-' + role.key">{{ role.label }}</label
                    ><input
                      v-field-error:[role.key]="fieldProblems[role.key]"
                      :id="'flux-' + role.key"
                      v-model="form[role.key]"
                      :list="'flux-options-' + role.key"
                      required
                      maxlength="2048"
                      autocomplete="off"
                    /><datalist :id="'flux-options-' + role.key"
                      ><option
                        v-for="item in choices(role.category)"
                        :key="item.name"
                        :value="item.name" /></datalist
                    ><p class="footnote"
                      >版本 {{ model(role)?.version || '未知' }} ·
                      {{
                        model(role)?.listed
                          ? '上次清單已列出，提交前仍會驗證'
                          : '清單未確認；可手動填名稱保存草稿'
                      }}</p
                    ></div
                  >

                  <div class="flux-size"
                    ><label for="flux-width"
                      >FLUX 寬度<input
                        v-field-error:width="fieldProblems.width"
                        id="flux-width"
                        v-model.number="form.width"
                        type="number"
                        min="64"
                        max="8192"
                        step="16"
                        required /></label
                    ><label for="flux-height"
                      >FLUX 高度<input
                        v-field-error:height="fieldProblems.height"
                        id="flux-height"
                        v-model.number="form.height"
                        type="number"
                        min="64"
                        max="8192"
                        step="16"
                        required /></label
                    ><label for="flux-steps"
                      >FLUX Steps<input
                        v-field-error:steps="fieldProblems.steps"
                        id="flux-steps"
                        v-model.number="form.steps"
                        type="number"
                        min="1"
                        max="4"
                        step="1"
                        required /></label
                  ></div>
                  <label for="flux-seed">FLUX Seed</label
                  ><input
                    v-field-error:seed="fieldProblems.seed"
                    id="flux-seed"
                    v-model="form.seed"
                    inputmode="numeric"
                    pattern="[0-9]{1,20}"
                    maxlength="20"
                    required
                  />
                  <details
                    ><summary>精度與裝置設定</summary><label for="flux-dtype">主模型載入精度</label
                    ><select
                      v-field-error:weight_dtype="fieldProblems.weight_dtype"
                      id="flux-dtype"
                      v-model="form.weight_dtype"
                      ><option value="default">引擎預設（不指定轉換精度）</option
                      ><option value="fp8_e4m3fn">FP8 e4m3fn（固定 512 配置已有實測）</option
                      ><option value="fp8_e5m2">FP8 e5m2（未驗證）</option></select
                    ><label for="flux-device">文字編碼器裝置</label
                    ><select
                      v-field-error:encoder_device="fieldProblems.encoder_device"
                      id="flux-device"
                      v-model="form.encoder_device"
                      ><option value="default">引擎預設</option
                      ><option value="cpu">CPU（固定 512 配置已有實測）</option></select
                    ><p class="footnote"
                      >這些值會寫入原始 JSON；精度選擇不改寫模型檔案。VRAM／RAM
                      需求未知，尺寸有效不保證 GPU 可執行。</p
                    ></details
                  >
                  <p class="footnote"
                    >Euler / simple · CFG 1 · denoise 1 · batch 1 · 16 通道 latent。</p
                  >
                  <p v-if="problem" class="footnote" role="status">{{ problem }}</p>
                  <div class="flux-actions"
                    ><button class="primary" type="submit" :disabled="!!problem || busy"
                      >保存 FLUX 草稿</button
                    ><button
                      class="secondary"
                      type="button"
                      :disabled="!!problem || busy"
                      @click="save(true)"
                      >另存新 FLUX 草稿</button
                    ><button
                      class="secondary"
                      type="button"
                      :disabled="!!problem || busy"
                      @click="downloadPreview"
                      >匯出 FLUX JSON</button
                    ></div
                  >
                  <details v-if="previewJson"
                    ><summary>上次匯出 JSON（可能不是目前設定）</summary
                    ><pre class="flux-json">{{ previewJson }}</pre>
                  </details></details
                >
              </fieldset></form
            ><StudioUtilityBar
              :inactive="showExtensions"
              scope="FLUX 文字創作的模型元件、精度、編碼器、提示詞、尺寸、步數、Seed、名稱與來源關聯"
              :locked="busy || loading || !!pending || generationBusy || generationPending"
              @reset="apply('new')" /><UnsavedChangesNotice
              :dirty="dirty"
              :saving="savingDraft"
              :saved="!!id" /><details class="studio-tools"
              ><summary>草稿、來源與設定交換</summary>
              <details class="studio-validation"
                ><summary>相容性與實測範圍</summary
                ><p class="footnote"
                  >已有 RTX 3060／64 GiB RAM、固定四元件、512×512／4 步／主模型 FP8 e4m3fn／CPU
                  編碼器的生成保存與失敗復原實測。LoRA／VAE
                  圖生圖請使用上方獨立流程；其他配置及目前引擎未自動驗證，負面提示詞保持停用。</p
                ></details
              >
              <DraftShortcuts
                v-if="display.value.uiStyle === 'essential'"
                :records="records"
                :locked="busy || loading || !!pending"
                :can-save="!problem"
                @save="save"
                @load="choose" />
              <div class="flux-toolbar"
                ><strong>FLUX.1 [schnell]</strong
                ><span class="muted">{{
                  dirty ? '有未保存變更' : id ? '草稿已保存' : '設定僅保留於本頁'
                }}</span
                ><button class="secondary" :disabled="busy || loading" @click="choose('new')"
                  >新增 FLUX 草稿</button
                ><button class="secondary" :disabled="busy || loading" @click="load(true)">{{
                  loading ? '讀取中…' : '同步 FLUX 元件'
                }}</button
                ><button class="secondary" @click="emit('models')">元件版本與來源 →</button></div
              >
              <p class="footnote"
                >原引擎：{{ form.engine_url || '讀取中' }} · 元件同步：{{
                  catalog?.synced_at ? new Date(catalog.synced_at).toLocaleString() : '尚未同步'
                }}。清單與版本來自原引擎／使用者登記，未驗證實際檔案。</p
              >
              <template v-if="origin"
                ><p v-for="warning in origin.warnings" :key="warning" class="footnote">{{
                  warning
                }}</p
                ><ComponentSnapshot :items="origin.component_metadata" /><RuntimeSnapshot
                  :item="origin.runtime_metadata"
              /></template>
              <SettingsTransfer
                :open-request="props.transferRequest"
                :settings="form"
                family="flux"
                :dirty="dirty"
                :disabled="busy || loading || !!pending"
                @apply="importSettings" /></details></div
          ><div class="studio-submit" id="studio-submit-flux"></div></div
        ><div class="studio-stage"
          ><StudioPreview
            :job="previewJob"
            :inactive="showExtensions"
            text-workbench
            @reuse="restore('flux/jobs/' + $event + '/creation-settings')"
            @gallery="emit('gallery', $event)"
            title="文字創作"
            :width="form.width"
            :height="form.height"
          /><div
            ><GenerationPanel
              :template-selection="sourceTemplate"
              preview-stage
              text-workbench
              @preview="previewJob = $event"
              submit-target="#studio-submit-flux"
              :form="form"
              workflow="flux"
              :track-tasks="!showExtensions"
              :blockers="preflightBlockers"
              :field-problems="fieldProblems"
              :blocked-reason="block"
              :disabled="busy || loading || !!pending"
              @busy="generationBusy = $event"
              @pending="generationPending = $event"
              @gallery="emit('gallery', $event)"
              @restore-job="restore('flux/jobs/' + $event + '/creation-settings')"
            />
            <article class="panel"
              ><h2>已保存 FLUX 草稿</h2
              ><p v-if="!records.length" class="footnote"
                >草稿與 SDXL 設定分開保存；保存不會生成圖片。</p
              ><button
                v-for="record in records"
                :key="record.id"
                class="flux-draft"
                :disabled="busy"
                @click="choose(record)"
                ><strong>{{ record.title }}</strong
                ><span
                  >{{ record.diffusion_model }} · {{ record.width }} × {{ record.height }} ·
                  {{ record.steps }} steps</span
                ></button
              ></article
            >
          </div></div
        ></div
      >
    </div>
  </section>
</template>
<style scoped>
.flux-json {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 320px;
  overflow: auto;
  font-size: 11px;
  line-height: 1.7;
}
.flux-toolbar,
.flux-actions {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 18px;
}
.flux-toolbar {
  font-size: 12px;
}
.flux-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 22px;
}
.flux-grid > div {
  min-width: 0;
}
.flux-editor fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.flux-editor label {
  display: block;
  font-size: 12px;
  margin: 20px 0 10px;
}
.flux-editor label:first-child {
  margin-top: 0;
}
.flux-editor input,
.flux-editor select,
.flux-editor textarea {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.flux-editor select,
.flux-editor textarea {
  font: inherit;
  font-size: 13px;
  border: 1px solid var(--border-control);
  border-radius: 7px;
  padding: 12px;
  background: var(--surface-input);
  color: var(--text-primary);
}
.flux-editor textarea {
  line-height: 1.8;
  resize: vertical;
}
.flux-editor select:focus-visible,
.flux-editor textarea:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
}
.flux-size {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.flux-size input {
  margin-top: 10px;
}
.flux-editor details {
  margin-top: 22px;
  border-top: 1px solid var(--border-control);
  padding-top: 18px;
}
.flux-editor summary {
  cursor: pointer;
  font-size: 12px;
}
.flux-editor .flux-actions {
  margin-top: 24px;
  margin-bottom: 0;
}
.flux-draft {
  display: block;
  text-align: left;
  width: 100%;
  background: var(--surface-input);
  border: 1px solid var(--border-control);
  border-radius: 8px;
  padding: 14px;
  margin-top: 12px;
  color: var(--text-primary);
  overflow-wrap: anywhere;
}
.flux-draft span {
  display: block;
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 9px;
}
.flux-role p {
  overflow-wrap: anywhere;
}
@media (max-width: 1100px) {
  .flux-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 650px) {
  .flux-size {
    grid-template-columns: 1fr;
  }
}
</style>
