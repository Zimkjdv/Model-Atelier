<script setup lang="ts">
import { modelKey, type ComponentChoice } from './modelMarks'
import NegativePrompt from './NegativePrompt.vue'
import CheckpointPicker from './CheckpointPicker.vue'
import SamplingDrawer from './SamplingDrawer.vue'
import UiIcon from './UiIcon.vue'
import { presetEvidence } from './presetEvidence'
import DraftShortcuts from './DraftShortcuts.vue'
import StudioUtilityBar from './StudioUtilityBar.vue'
import { generationFieldProblems, randomSeedText, vFieldError } from './generationPreflight'
import SizePresets from './SizePresets.vue'
import StudioPreview from './StudioPreview.vue'
import { provideResultStage } from './resultStage'
import type { Job as PreviewJob } from './jobEvents'
provideResultStage()
const previewJob = ref<PreviewJob | null>(null)
import { api } from './apiClient'
import { createRequestScope } from './requestScope'
import { useUnsavedChanges } from './unsavedChanges'
import UnsavedChangesNotice from './UnsavedChangesNotice.vue'
import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch,
} from 'vue'
import GenerationPanel from './GenerationPanel.vue'
import PromptConverter from './PromptConverter.vue'
import AssetChoices from './AssetChoices.vue'
import LoraControls from './LoraControls.vue'
import LoraSnapshot from './LoraSnapshot.vue'
import ModelValidation from './ModelValidation.vue'
import LoraValidation from './LoraValidation.vue'
import StackValidation from './StackValidation.vue'
import GenerationAdvice from './GenerationAdvice.vue'
import AssetPicker from './AssetPicker.vue'
import RepaintSettings from './RepaintSettings.vue'
import ImageInput from './ImageInput.vue'
import ReferenceSnapshot from './ReferenceSnapshot.vue'
import RuntimeSnapshot from './RuntimeSnapshot.vue'
import SettingsTransfer from './SettingsTransfer.vue'
import ExperimentPlanner from './ExperimentPlanner.vue'
import { matchesExperiment, type ExperimentLoad, type SavedExperiment } from './experimentSettings'
import { copySettings, type ImportPreview } from './settingsTransfer'
import {
  imageWorkflowId,
  referenceDefaults,
  purposeLabel,
  type ReferenceAsset,
  type ReferenceWorkflow,
} from './referenceSettings'
import { useStudioPreferences } from './studioPreferences'
import { generationDefaults, newCreation } from './creationSettings'
import type {
  ArtworkSettings,
  CreationForm,
  FailedJobSettings,
  GenerationFields,
} from './creationSettings'
import { architectureLabel } from './modelMetadata'
import { applyPreset, comparePreset, profileIdentity, validateProfile } from './modelProfiles'
import type { ModelProfile } from './modelProfiles'
import type { SimpleTransfer } from './simpleCreation'
import { templateSelection, type TemplateSelection } from './templateContext'
type Asset = ReferenceAsset
type Draft = Omit<CreationForm, keyof GenerationFields> &
  Partial<GenerationFields> & {
    template_selection?: TemplateSelection | null
    id: string
    revision: number
    model_version: string
    updated_at: string
  }
type Model = { name: string; listed: boolean; version?: string; architecture?: string }
type Catalog = { engine_url: string; models: Model[]; selected: string | null }
type Range = { min: number; max: number }
type Capabilities = {
  engine_url: string
  current_engine_url: string
  engine_matches: boolean
  available: boolean
  stale: boolean
  sampler_names: string[]
  schedulers: string[]
  bounds: Partial<Record<'steps' | 'cfg' | 'denoise', Range>>
  synced_at: string | null
  sync_error: string | null
}
const emit = defineEmits<{
  models: []
  assets: []
  gallery: [jobId: string]
  studio: []
  purpose: [image: boolean]
}>()
const props = defineProps<{
  componentRequest?: ComponentChoice
  simpleRequest?: SimpleTransfer | null
  transferRequest?: number
  modelRequest?: { name: string; engineUrl: string; token: number } | null
  assetRequest?: { id: string; purpose: string; token: number } | null
  workspace?: 'studio' | 'experiments'
  purposeRequest?: { image: boolean; token: number } | null
  restoreRequest?: { artworkId: string; token: number } | null
}>()
const form = reactive(newCreation())
const sourceTemplate = ref<TemplateSelection | null>(null)
watch(
  () => form.workflow_mode,
  (value) => emit('purpose', value === 'image2image'),
)
const experimentLoad = ref<ExperimentLoad | null>(null),
  generationBusy = ref(false),
  generationPending = ref(false)
watch(experimentLoad, (value) => {
  if (value && props.workspace === 'experiments') emit('studio')
})
const experimentChanged = computed(
  () => !!experimentLoad.value && !matchesExperiment(experimentLoad.value, form),
)
const activeLora = computed(() => form.loras.find((item) => item.enabled))
const activeLoraCount = computed(() => form.loras.filter((item) => item.enabled).length)
const loraParameters = computed(() => ({
  width: form.width,
  height: form.height,
  steps: form.steps,
  cfg: form.cfg,
  sampler_name: form.sampler_name,
  scheduler: form.scheduler,
  denoise: form.denoise,
  batch_size: 1,
}))
const display = useStudioPreferences()
const editorCollapsed = ref(false)
const id = ref<string | null>(null),
  revision = ref<number | null>(null),
  records = ref<Draft[]>([]),
  models = ref<Catalog | null>(null)
type Restoration =
  { kind: 'artwork'; value: ArtworkSettings } | { kind: 'job'; value: FailedJobSettings }
type SettingsOrigin =
  (ArtworkSettings & { kind: 'artwork' }) | (FailedJobSettings & { kind: 'job' })
const busy = ref(false),
  restoring = ref(false),
  error = ref(''),
  message = ref(''),
  saved = ref(JSON.stringify(form)),
  pending = ref<Draft | 'new' | Restoration | null>(null)
const origin = ref<SettingsOrigin | null>(null)
const restoration = createRequestScope(),
  profiles = createRequestScope(),
  capabilityReads = createRequestScope(),
  lists = createRequestScope()
let active = true,
  reading = false
const savedTemplate = ref('null')
const dirty = computed(
  () =>
    JSON.stringify(form) !== saved.value ||
    JSON.stringify(sourceTemplate.value) !== savedTemplate.value,
)
const savingDraft = ref(false)
// The two Checkpoint editors share lists, history and submission recovery, not draft identity.
function captureEditor() {
  return {
    form: {
      ...form,
      reference_ids: [...form.reference_ids],
      loras: form.loras.map((item) => ({ ...item })),
    },
    id: id.value,
    revision: revision.value,
    version: draftVersion.value,
    template: sourceTemplate.value,
    savedTemplate: savedTemplate.value,
    saved: saved.value,
    origin: origin.value,
    experiment: experimentLoad.value,
    dirty: dirty.value,
  }
}
const otherEditor = shallowRef<ReturnType<typeof captureEditor>>()
useUnsavedChanges(
  computed(() => dirty.value || !!otherEditor.value?.dirty),
  savingDraft,
)
const selected = computed(() =>
  models.value?.engine_url === form.engine_url
    ? models.value.models.find((m) => m.name === form.checkpoint)
    : undefined,
)
const draftVersion = ref('')
const references = ref<Asset[]>([])
const referenceWorkflows = ref<ReferenceWorkflow[]>([])
const isImage = computed(() => form.workflow_mode === 'image2image')
const selectedImage = computed(() =>
  references.value.find((item) => item.id === form.image_asset_id),
)
const imageWorkflow = computed(() =>
  referenceWorkflows.value.find((item) => item.id === imageWorkflowId),
)
const loraBlock = ref('')
const modelVersion = computed(() => draftVersion.value || selected.value?.version || '未知')
const available = computed(() =>
  models.value?.engine_url === form.engine_url ? models.value.models.filter((m) => m.listed) : [],
)
const capabilities = ref<Capabilities | null>(null),
  capabilityBusy = ref(false),
  capabilityError = ref('')
const profile = ref<ModelProfile | null>(null),
  profileBusy = ref(false),
  profileError = ref('')
const presetChoice = ref<string | null>(null)

const matchingProfile = computed(() =>
  profile.value?.engine_url === form.engine_url && profile.value.name === form.checkpoint
    ? profile.value
    : null,
)
const editableWorkflow = computed(() => !form.checkpoint || !!matchingProfile.value?.workflow)
const retainedParameters = computed(() => ({ ...form }))
const profileMessage = computed(() =>
  isImage.value
    ? ['sd1', 'sdxl'].includes(matchingProfile.value?.architecture ?? '')
      ? '已登記支援圖生圖的架構；提交前仍需確認模型與原生節點。'
      : '圖生圖需明確登記 SD 1.x 或 SDXL 架構。'
    : matchingProfile.value?.compatibility.status === 'supported'
      ? '適用目前文生圖流程；登記架構尚未驗證實際檔案。'
      : (matchingProfile.value?.compatibility.message ?? ''),
)
const presetValidation = computed(() => presetEvidence(matchingProfile.value?.preset, form))
const presetReferenceUrl = computed(() =>
  matchingProfile.value?.preset?.reference === 'docs/validation/pony-v6-xl-rtx3060.md'
    ? 'https://github.com/Zimkjdv/Model-Atelier/blob/main/docs/validation/pony-v6-xl-rtx3060.md'
    : matchingProfile.value?.preset?.reference === 'docs/models/animagine-xl-4.0-opt.md'
      ? 'https://github.com/Zimkjdv/Model-Atelier/blob/main/docs/models/animagine-xl-4.0-opt.md'
      : '',
)
const presetRows = computed(() => comparePreset(form, matchingProfile.value?.preset))

const matchingCapabilities = computed(() =>
  capabilities.value?.engine_url === form.engine_url ? capabilities.value : null,
)
const samplers = computed(() => matchingCapabilities.value?.sampler_names ?? [])
const schedulers = computed(() => matchingCapabilities.value?.schedulers ?? [])
const fieldProblems = computed(() => {
  const c = matchingCapabilities.value
  const reliable = c?.available && c.engine_matches && !c.stale
  const errors = generationFieldProblems(
    form,
    reliable ? { bounds: c.bounds, samplers: c.sampler_names, schedulers: c.schedulers } : {},
  )
  if (isImage.value && (!selectedImage.value || selectedImage.value.archived))
    errors.image_asset_id = '請選擇一張未封存且存在的輸入素材。'
  else if (isImage.value && selectedImage.value?.image_available === false)
    errors.image_asset_id = '找不到素材原圖，請重新選擇輸入圖片。'
  if (isImage.value && Number(form.width) * Number(form.height) > 16_000_000)
    errors.width = '圖生圖輸出不可超過 1600 萬像素；請調整寬高。'
  return errors
})
const preflightBlockers = computed(() => {
  const issues: import('./generationPreflight').PreflightBlocker[] = []
  if (experimentLoad.value?.archived)
    issues.push({ message: '比較方案已封存，請先還原並重新載入該組，或解除關聯再生成。' })
  if (experimentChanged.value)
    issues.push({ message: '設定已與原比較組不同；請重新載入原組或解除比較關聯再生成。' })
  if (available.value.filter((item) => item.name === form.checkpoint).length > 1)
    issues.push({ message: '同名模型無法辨識，請確認引擎來源。', action: 'models' })
  if (loraBlock.value) issues.push({ message: loraBlock.value, action: 'models' })
  if (models.value && models.value.engine_url !== form.engine_url)
    issues.push({ message: '此草稿引擎與目前設定不同，請連接原引擎。', action: 'settings' })
  if (form.checkpoint && profileBusy.value)
    issues.push({ message: '正在確認模型工作流程資料，請稍候。' })
  else if (form.checkpoint && !matchingProfile.value)
    issues.push({
      message: profileError.value || '尚未取得此模型的工作流程資料。',
      action: 'models',
    })
  else if (matchingProfile.value && !matchingProfile.value.compatibility.allows_submission)
    issues.push({ message: matchingProfile.value.compatibility.message, action: 'models' })
  if (isImage.value) {
    if (!imageWorkflow.value?.implemented)
      issues.push({ message: '此平台尚未提供圖生圖流程，請更新平台。' })
    if (matchingProfile.value && !['sd1', 'sdxl'].includes(matchingProfile.value.architecture))
      issues.push({ message: '圖生圖需明確登記 SD 1.x 或 SDXL 架構。', action: 'models' })
    if (
      selectedImage.value &&
      (form.reference_ids.length !== 1 || form.reference_ids[0] !== form.image_asset_id)
    )
      issues.push({ message: '素材關聯與圖生圖輸入不同，請重新選擇輸入圖片。' })
  }
  const c = matchingCapabilities.value
  if (capabilityBusy.value) issues.push({ message: '正在更新引擎取樣選項，請稍候。' })
  else if (!c?.available)
    issues.push({
      message: '尚無可用的原引擎取樣能力資料，請確認連線並更新選項。',
      action: 'refresh',
    })
  else if (!c.engine_matches)
    issues.push({ message: '引擎設定已變更，請確認原引擎。', action: 'settings' })
  else if (c.stale)
    issues.push({ message: '引擎選項已過期，無法確認目前支援情況。', action: 'refresh' })
  return issues
})
const submissionBlock = computed(() =>
  preflightBlockers.value.map((item) => item.message).join(' '),
)
const aspect = computed(() =>
  Number(form.width) > 0 && Number(form.height) > 0 ? `${form.width} / ${form.height}` : '1 / 1',
)
function apply(record: Draft | 'new' | Restoration) {
  if (record !== 'new')
    switchEditor(
      'kind' in record
        ? record.value.settings.workflow_mode
        : (record.workflow_mode ?? 'text2image'),
    )
  editorCollapsed.value = false
  sourceTemplate.value =
    record === 'new'
      ? null
      : 'kind' in record
        ? templateSelection(record.value.template_context)
        : record.template_selection || null
  experimentLoad.value = null
  restoration.cancel()
  restoring.value = false
  presetChoice.value = null
  if (typeof record === 'object' && 'kind' in record) {
    Object.assign(form, newCreation(), record.value.settings, {
      reference_ids: [...record.value.settings.reference_ids],
      loras: (record.value.settings.loras ?? []).map((item) => ({ ...item })),
    })
    id.value = null
    revision.value = null
    draftVersion.value = record.value.model_version || '未知'
    origin.value =
      record.kind === 'artwork'
        ? { ...record.value, kind: 'artwork' }
        : { ...record.value, kind: 'job' }
    saved.value = ''
    pending.value = null
    error.value = ''
    message.value =
      record.kind === 'job'
        ? '任務原設定已載入為新草稿。請手動調整，再按「生成圖片」建立新任務。'
        : '作品設定已載入為新草稿，請保存或調整後按「生成圖片」。'
    return
  }
  origin.value = null
  if (record === 'new') {
    Object.assign(form, newCreation(), {
      workflow_mode: form.workflow_mode,
      engine_url: models.value?.engine_url ?? '',
      checkpoint:
        models.value?.models.find((m) => m.listed && m.name === models.value?.selected)?.name ?? '',
    })
    id.value = null
    revision.value = null
    draftVersion.value = ''
  } else {
    Object.assign(form, {
      ...generationDefaults,
      ...referenceDefaults,
      workflow_mode: record.workflow_mode ?? 'text2image',
      image_asset_id: record.image_asset_id ?? null,
      reference_resize: record.reference_resize ?? 'fit',
      title: record.title,
      prompt: record.prompt,
      engine_url: record.engine_url,
      checkpoint: record.checkpoint,
      width: record.width,
      height: record.height,
      seed: record.seed,
      reference_ids: [...(record.reference_ids ?? [])],
      loras: (record.loras ?? []).map((item) => ({ ...item })),
      negative_prompt: record.negative_prompt ?? '',
      steps: record.steps ?? 20,
      cfg: record.cfg ?? 7,
      sampler_name: record.sampler_name ?? 'euler',
      scheduler: record.scheduler ?? 'normal',
      denoise: record.denoise ?? 1,
    })
    id.value = record.id
    revision.value = record.revision
    draftVersion.value = record.model_version || '未知'
  }
  saved.value = JSON.stringify(form)
  savedTemplate.value = JSON.stringify(sourceTemplate.value)
  pending.value = null
  error.value = ''
  message.value = ''
}
function wouldReplaceChanges(mode: CreationForm['workflow_mode'] = form.workflow_mode) {
  return dirty.value || (mode !== form.workflow_mode && !!otherEditor.value?.dirty)
}
function choose(record: Draft | 'new') {
  restoration.cancel()
  restoring.value = false
  if (wouldReplaceChanges(record === 'new' ? form.workflow_mode : record.workflow_mode))
    pending.value = record
  else apply(record)
}
function switchEditor(mode: CreationForm['workflow_mode']) {
  if (form.workflow_mode === mode) return
  if (!form.engine_url && !otherEditor.value && !dirty.value) {
    form.workflow_mode = mode
    saved.value = JSON.stringify(form)
    return
  }
  const previous = otherEditor.value
  otherEditor.value = captureEditor()
  if (previous) {
    Object.assign(form, previous.form)
    id.value = previous.id
    revision.value = previous.revision
    draftVersion.value = previous.version
    saved.value = previous.saved
    sourceTemplate.value = previous.template
    savedTemplate.value = previous.savedTemplate
    origin.value = previous.origin
    experimentLoad.value = previous.experiment
  } else {
    // Start with the current model and parameters, but never overwrite its saved draft.
    form.workflow_mode = mode
    form.image_asset_id = null
    form.reference_ids = []
    id.value = revision.value = null
    origin.value = experimentLoad.value = sourceTemplate.value = null
    savedTemplate.value = 'null'
    saved.value = otherEditor.value.dirty ? '' : JSON.stringify(form)
  }
  error.value = message.value = ''
  presetChoice.value = null
}
function changeWorkflow(image: boolean) {
  if (!savingDraft.value && !pending.value && !restoring.value) {
    switchEditor(image ? 'image2image' : 'text2image')
  }
  emit('purpose', isImage.value)
}
watch(
  () => props.purposeRequest,
  (request) => {
    if (request) changeWorkflow(request.image)
  },
  { immediate: true },
)
function resetForm() {
  apply('new')
  message.value = '已還原目前流程的設定。'
}
function pickImage(asset: ReferenceAsset | null) {
  if (asset) references.value = [...references.value.filter((item) => item.id !== asset.id), asset]
  chooseImage(asset?.id ?? null)
}
function chooseImage(value: string | null) {
  form.image_asset_id = value
  form.reference_ids = value ? [value] : []
}
function experimentState(value: SavedExperiment) {
  if (experimentLoad.value?.selection.plan_id === value.id)
    experimentLoad.value.archived = value.archived
}
function importSettings(value: ImportPreview, experiment: ExperimentLoad | null = null) {
  if (
    busy.value ||
    restoring.value ||
    pending.value ||
    generationBusy.value ||
    generationPending.value ||
    !('checkpoint' in value.bundle.settings)
  )
    return
  loadSettings(value.bundle.settings, experiment)
}
function resetExperiment() {
  const original = experimentLoad.value
  if (
    !original ||
    original.archived ||
    !experimentChanged.value ||
    busy.value ||
    restoring.value ||
    pending.value ||
    generationBusy.value ||
    generationPending.value
  )
    return
  if (window.confirm('還原此比較組的原始設定？目前未保存的修改將會被取代。'))
    loadSettings(original.settings, original)
}
function loadSettings(settings: CreationForm, experiment: ExperimentLoad | null) {
  restoration.cancel()
  if (
    experiment &&
    !dirty.value &&
    wouldReplaceChanges(settings.workflow_mode) &&
    !window.confirm('載入會取代另一個流程的未保存設定，確定繼續？')
  )
    return
  switchEditor(settings.workflow_mode)
  Object.assign(form, copySettings(settings))
  sourceTemplate.value = null
  experimentLoad.value = experiment ? JSON.parse(JSON.stringify(experiment)) : null
  id.value = null
  revision.value = null
  draftVersion.value = ''
  origin.value = null
  presetChoice.value = null
  saved.value = ''
  error.value = ''
  message.value = '設定已載入為未保存的新草稿；請確認模型與素材，再保存或明確生成。'
}
async function restoreArtwork(request: { artworkId: string; token: number }) {
  const read = restoration.begin()
  restoring.value = true
  error.value = ''
  message.value = ''
  try {
    const value = await api<ArtworkSettings>(
      `artworks/${request.artworkId}/creation-settings`,
      'GET',
      undefined,
      read.signal,
    )
    if (!read.isCurrent() || props.restoreRequest?.token !== request.token) return
    const record: Restoration = { kind: 'artwork', value }
    if (wouldReplaceChanges(value.settings.workflow_mode)) pending.value = record
    else apply(record)
  } catch (e) {
    if (read.isCurrent() && props.restoreRequest?.token === request.token)
      error.value = e instanceof Error ? e.message : '無法載入作品設定'
  } finally {
    if (read.isCurrent()) restoring.value = false
  }
}
async function restoreJob(jobId: string, result = false) {
  if (busy.value || restoring.value || pending.value) return
  const read = restoration.begin()
  restoring.value = true
  error.value = ''
  message.value = ''
  try {
    const value = await api<FailedJobSettings>(
      `jobs/${jobId}/creation-settings${result ? '?result=true' : ''}`,
      'GET',
      undefined,
      read.signal,
    )
    if (!read.isCurrent()) return
    if (value.job_id !== jobId) throw new Error('讀取的設定與指定任務不同，已保留目前草稿。')
    const record: Restoration = { kind: 'job', value }
    if (wouldReplaceChanges(value.settings.workflow_mode)) pending.value = record
    else apply(record)
  } catch (e) {
    if (read.isCurrent()) error.value = e instanceof Error ? e.message : '無法載入任務設定'
  } finally {
    if (read.isCurrent()) restoring.value = false
  }
}
watch(
  () => props.restoreRequest,
  (request) => {
    if (request) void restoreArtwork(request)
  },
  { immediate: true },
)
async function refreshProfile() {
  const read = profiles.begin()
  profile.value = null
  presetChoice.value = null
  profileError.value = ''
  const engineUrl = form.engine_url,
    name = form.checkpoint
  if (!active || !engineUrl || !name) {
    profileBusy.value = false
    return
  }
  profileBusy.value = true
  try {
    const query = new URLSearchParams({ engine_url: engineUrl, name })
    const value = validateProfile(
      await api<ModelProfile>('models/profile?' + query, 'GET', undefined, read.signal),
    )
    if (value.engine_url !== engineUrl || value.name !== name)
      throw new Error('模型工作流程資料與目前選擇不同，請重新更新。')
    if (read.isCurrent() && form.engine_url === engineUrl && form.checkpoint === name)
      profile.value = value
  } catch (e) {
    if (read.isCurrent())
      profileError.value = e instanceof Error ? e.message : '無法確認模型工作流程資料。'
  } finally {
    if (read.isCurrent()) profileBusy.value = false
  }
}
watch(
  () => [form.engine_url, form.checkpoint],
  () => {
    void refreshProfile()
  },
  { immediate: true, flush: 'sync' },
)
function choosePreset() {
  const value = matchingProfile.value
  if (
    isImage.value ||
    profileBusy.value ||
    !value?.preset ||
    !value.compatibility.allows_submission
  )
    return
  if (!presetRows.value.some((row) => row.changed)) {
    message.value = '目前參數已符合此模型預設。'
    return
  }
  presetChoice.value = profileIdentity(value)
}
function confirmPreset() {
  const value = matchingProfile.value
  if (
    profileBusy.value ||
    !value?.preset ||
    !value.compatibility.allows_submission ||
    presetChoice.value !== profileIdentity(value)
  ) {
    presetChoice.value = null
    message.value = '模型資料已變更，請重新確認預設參數。'
    return
  }
  applyPreset(form, value.preset.settings)
  presetChoice.value = null
  message.value = `已套用「${value.preset.name}」。請確認並保存草稿。`
}
async function refreshCapabilities(explicit = false) {
  const read = capabilityReads.begin(),
    engineUrl = form.engine_url
  capabilityBusy.value = true
  capabilityError.value = ''
  try {
    const value = await api<Capabilities>(
      explicit ? 'engine/capabilities/sync' : 'engine/capabilities',
      explicit ? 'POST' : 'GET',
      undefined,
      read.signal,
    )
    if (read.isCurrent() && form.engine_url === engineUrl) capabilities.value = value
  } catch (e) {
    if (read.isCurrent()) {
      capabilities.value = null
      capabilityError.value = e instanceof Error ? e.message : '無法更新引擎選項'
    }
  } finally {
    if (read.isCurrent()) capabilityBusy.value = false
  }
}
async function refresh() {
  if (busy.value || !active) return
  const read = lists.begin(),
    engineUrl = form.engine_url
  reading = true
  busy.value = true
  error.value = ''
  try {
    const [list, catalog, workflows] = await Promise.all([
      api<Draft[]>('drafts', 'GET', undefined, read.signal),
      api<Catalog>('models', 'GET', undefined, read.signal),
      api<ReferenceWorkflow[]>('reference-workflows', 'GET', undefined, read.signal),
      refreshCapabilities(),
    ])
    if (!read.isCurrent() || form.engine_url !== engineUrl) return
    records.value = list
    models.value = catalog
    referenceWorkflows.value = workflows
    if (!form.engine_url && !dirty.value) apply('new')
    await refreshProfile()
  } catch (e) {
    if (read.isCurrent()) error.value = e instanceof Error ? e.message : '無法讀取草稿'
  } finally {
    if (read.isCurrent()) {
      busy.value = false
      reading = false
    }
  }
}
async function save(copy = false) {
  if (busy.value) return
  savingDraft.value = true
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    const record = await api<Draft>(
      id.value && !copy ? 'drafts/' + id.value : 'drafts',
      id.value && !copy ? 'PUT' : 'POST',
      {
        ...form,
        revision: revision.value,
        ...(sourceTemplate.value ? { template_selection: sourceTemplate.value } : {}),
      },
    )
    apply(record)
    records.value = [record, ...records.value.filter((r) => r.id !== record.id)]
    message.value = '草稿已保存到本機。尚未提交生成任務。'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失敗'
  } finally {
    busy.value = false
    savingDraft.value = false
  }
}
onMounted(() => {
  void refresh()
})
function cancelReads() {
  lists.cancel()
  profiles.cancel()
  capabilityReads.cancel()
  restoration.cancel()
  profileBusy.value = false
  capabilityBusy.value = false
  restoring.value = false
  if (reading) {
    busy.value = false
    reading = false
  }
}
onDeactivated(() => {
  active = false
  cancelReads()
})
onBeforeUnmount(() => {
  active = false
  cancelReads()
  lists.dispose()
  profiles.dispose()
  capabilityReads.dispose()
  restoration.dispose()
})
onActivated(() => {
  active = true
  void refresh()
})

let appliedSimpleToken = 0
watch(
  [
    () => props.simpleRequest,
    () => busy.value,
    () => restoring.value,
    () => generationBusy.value,
    () => generationPending.value,
  ],
  ([request]) => {
    if (
      !active ||
      !request ||
      request.token === appliedSimpleToken ||
      busy.value ||
      restoring.value ||
      generationBusy.value ||
      generationPending.value
    )
      return
    appliedSimpleToken = request.token
    if (!('checkpoint' in request.settings)) return
    if (
      pending.value ||
      (wouldReplaceChanges(request.settings.workflow_mode) &&
        !window.confirm('帶入簡易配方會取代目前進階工作台的未保存設定，確定載入？'))
    )
      return
    restoration.cancel()
    switchEditor(request.settings.workflow_mode)
    Object.assign(form, copySettings(request.settings))
    sourceTemplate.value = request.templateSelection ? { ...request.templateSelection } : null
    id.value = null
    revision.value = null
    draftVersion.value = ''
    origin.value = null
    experimentLoad.value = null
    presetChoice.value = null
    saved.value = ''
    error.value = ''
    message.value = '簡易配方已帶入為新草稿；完整參數已保留，尚未生成。'
  },
  { immediate: true, flush: 'post' },
)

let appliedModelToken = 0
watch(
  [
    () => props.modelRequest,
    () => models.value,
    () => busy.value,
    () => restoring.value,
    () => generationBusy.value,
    () => generationPending.value,
  ],
  ([request]) => {
    if (
      !request ||
      busy.value ||
      restoring.value ||
      generationBusy.value ||
      generationPending.value ||
      request.token === appliedModelToken ||
      !models.value
    )
      return
    appliedModelToken = request.token
    if (form.engine_url !== request.engineUrl || models.value.engine_url !== request.engineUrl) {
      error.value = '模型來源與目前草稿引擎不同，請先確認引擎設定；原設定已保留。'
      return
    }
    if (!models.value.models.some((item) => item.name === request.name && item.listed)) {
      error.value = '模型已不在目前引擎清單，請重新同步；原設定已保留。'
      return
    }
    if (
      form.checkpoint !== request.name &&
      dirty.value &&
      !window.confirm('只更換目前模型，提示詞、Seed 與其他參數保留，確定套用？')
    )
      return
    form.checkpoint = request.name
    draftVersion.value = ''
    message.value = '已帶入模型。其他參數保留，尚未生成。'
  },
  { flush: 'post' },
)

let appliedAssetToken = 0
watch(
  [
    () => props.assetRequest,
    () => references.value,
    () => busy.value,
    () => restoring.value,
    () => generationBusy.value,
    () => generationPending.value,
  ],
  ([request]) => {
    if (
      !request ||
      busy.value ||
      restoring.value ||
      generationBusy.value ||
      generationPending.value ||
      request.token === appliedAssetToken ||
      !references.value.some((item) => item.id === request.id && !item.archived)
    )
      return
    appliedAssetToken = request.token
    if (
      wouldReplaceChanges('image2image') &&
      !window.confirm('帶入素材會更換重繪表單的來源圖片，其他參數保留，確定套用？')
    )
      return
    switchEditor('image2image')
    chooseImage(request.id)
  },
  { flush: 'post' },
)
const advancedSettings = ref<HTMLDetailsElement>()
const samplingSettings = ref<HTMLDetailsElement>()
function showSampling(field: 'sampler' | 'seed') {
  if (!advancedSettings.value || !samplingSettings.value) return
  advancedSettings.value.open = true
  samplingSettings.value.open = true
  const control = samplingSettings.value.querySelector<HTMLElement>('#' + field)
  control?.focus({ preventScroll: true })
  control?.scrollIntoView({ block: 'center' })
}
let handledChoice: ComponentChoice | undefined
let loraTicket = 0
watch(
  [
    () => props.componentRequest,
    () => models.value,
    () => busy.value,
    () => restoring.value,
    () => generationBusy.value,
    () => generationPending.value,
  ],
  async ([choice]) => {
    if (
      !choice ||
      !models.value ||
      busy.value ||
      restoring.value ||
      generationBusy.value ||
      generationPending.value ||
      handledChoice === choice
    )
      return
    handledChoice = choice
    const ticket = ++loraTicket
    try {
      const result = await api<{
        engine_url: string
        loras: { name: string; listed: boolean; sha256?: string; source_url?: string }[]
      }>('loras')
      if (ticket !== loraTicket || props.componentRequest !== choice) return
      if (
        form.engine_url !== choice.engine ||
        !result.loras.some(
          (item) => item.listed && modelKey(result.engine_url, 'lora', item) === choice.identity,
        )
      )
        throw new Error('LoRA 來源或清單已變更，請重新選取。')
      if (busy.value || restoring.value || generationBusy.value || generationPending.value)
        throw new Error('請先完成目前操作再帶入 LoRA。')
      const existing = form.loras.find((item) => item.name === choice.name)
      if (!existing && form.loras.length >= 4) throw new Error('最多四個 LoRA，請先移除其中一個。')
      if (dirty.value && !window.confirm('要在目前草稿啟用選取的 LoRA 嗎？其他設定保留。')) return
      if (existing) existing.enabled = true
      else
        form.loras.push({ name: choice.name, enabled: true, strength_model: 1, strength_clip: 1 })
      message.value = '已啟用 ' + choice.name + '，尚未生成。'
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'LoRA 讀取失敗'
    }
  },
  { flush: 'post', immediate: true },
)
onDeactivated(() => {
  loraTicket++
})
</script>

<template>
  <div class="studio">
    <div v-show="workspace === 'experiments'" class="experiments-workspace"
      ><ExperimentPlanner
        :active="workspace === 'experiments'"
        :settings="form"
        :dirty="dirty"
        :disabled="busy || restoring || !!pending || generationBusy || generationPending"
        @apply="importSettings"
        @gallery="emit('gallery', $event)"
        @state="experimentState" /></div
    ><div class="studio-workbench" v-show="workspace !== 'experiments'"
      ><div class="studio-settings"
        ><div class="studio-fields-scroll" :class="{ 'text-settings-scroll': !isImage }">
          <p v-if="error" class="notice warning" role="alert">{{ error }}</p>
          <p v-if="message" class="notice" role="status">{{ message }}</p>
          <p v-if="restoring" class="notice" role="status">正在讀取原始創作設定…</p>
          <div v-if="pending" class="notice warning" role="alert"
            ><p>載入其他草稿、作品或任務設定會取代目前未保存的內容。</p
            ><button class="secondary" :disabled="busy || restoring" @click="pending = null"
              >繼續編輯</button
            >
            <button class="secondary" :disabled="busy || restoring" @click="apply(pending)"
              >捨棄變更並載入</button
            ></div
          >
          <details
            class="editor-disclosure"
            :open="!editorCollapsed"
            @toggle.self="editorCollapsed = !($event.currentTarget as HTMLDetailsElement).open"
            ><summary hidden>創作設定</summary
            ><form
              id="studio-editor"
              class="panel editor"
              aria-label="創作設定"
              @submit.prevent="save()"
              ><h2 class="sr-only">創作設定</h2
              ><fieldset :disabled="busy || restoring">
                <ImageInput
                  part="source"
                  :errors="fieldProblems"
                  v-if="isImage && display.value.uiStyle === 'advanced'"
                  :model-value="form.image_asset_id"
                  v-model:resize="form.reference_resize"
                  v-model:denoise="form.denoise"
                  :assets="references"
                  :width="form.width"
                  :height="form.height"
                  @update:model-value="chooseImage"
                />
                <CheckpointPicker
                  :field-error="fieldProblems.checkpoint"
                  input-id="draft-model"
                  :current="form.checkpoint"
                  :engine-url="form.engine_url"
                  :models="models?.engine_url === form.engine_url ? models.models : []"
                  :parameters="isImage ? undefined : form"
                  :require-registered="isImage"
                  @select="
                    (name, preset) => {
                      if (form.checkpoint !== name) draftVersion = ''
                      form.checkpoint = name
                      if (preset) applyPreset(form, preset)
                    }
                  "
                  ><select
                    v-field-error:checkpoint="fieldProblems.checkpoint"
                    id="draft-model"
                    v-model="form.checkpoint"
                    @change="draftVersion = ''"
                    ><option value="">尚未選擇模型</option
                    ><option
                      v-if="form.checkpoint && !available.some((m) => m.name === form.checkpoint)"
                      :value="form.checkpoint"
                      >{{ form.checkpoint }}（目前清單未列出）</option
                    ><option
                      v-for="model in available"
                      :key="model.name"
                      :value="model.name"
                      :disabled="['flux', 'sd3', 'other'].includes(model.architecture || '')"
                      >{{ model.name
                      }}{{
                        ['flux', 'sd3', 'other'].includes(model.architecture || '')
                          ? '（此流程不支援）'
                          : ''
                      }}</option
                    ></select
                  ></CheckpointPicker
                >

                <AssetPicker
                  v-if="isImage && display.value.uiStyle === 'essential'"
                  input-id="image-asset"
                  :field-error="fieldProblems.image_asset_id"
                  :current="form.image_asset_id"
                  :selected="selectedImage"
                  @select="pickImage"
                  @manage="emit('assets')"
                />
                <RepaintSettings
                  v-if="isImage && display.value.uiStyle === 'essential'"
                  :source="selectedImage"
                  :width="form.width"
                  :height="form.height"
                  :bounds="
                    matchingCapabilities?.available &&
                    matchingCapabilities.engine_matches &&
                    !matchingCapabilities.stale
                      ? matchingCapabilities.bounds.denoise
                      : undefined
                  "
                  :error="fieldProblems.denoise"
                  v-model:denoise="form.denoise"
                  v-model:resize="form.reference_resize"
                />
                <template v-if="editableWorkflow">
                  <PromptConverter
                    editor-id="draft-prompt"
                    :current-prompt="form.prompt"
                    :context-key="
                      JSON.stringify([
                        form.engine_url,
                        form.checkpoint,
                        form.workflow_mode,
                        form.loras,
                      ])
                    "
                    :profile="
                      matchingProfile?.preset?.id.startsWith('pony-')
                        ? 'pony'
                        : matchingProfile?.preset?.id.startsWith('animagine-')
                          ? 'animagine'
                          : 'general'
                    "
                    :disabled="
                      busy || restoring || generationBusy || generationPending || !!pending
                    "
                    @apply="form.prompt = $event"
                  >
                    <textarea
                      v-field-error:prompt="fieldProblems.prompt"
                      id="draft-prompt"
                      v-model="form.prompt"
                      maxlength="20000"
                      rows="5"
                      aria-describedby="draft-prompt-hint"
                      placeholder="直接輸入英文，或用「中文轉英文」構思畫面…"
                    />
                  </PromptConverter>
                </template>
                <NegativePrompt
                  v-show="editableWorkflow"
                  input-id="draft-negative"
                  v-model="form.negative_prompt"
                  :error="fieldProblems.negative_prompt"
                />
                <SizePresets
                  :family="matchingProfile?.architecture"
                  :width="form.width"
                  :height="form.height"
                  @select="
                    (w, h) => {
                      form.width = w
                      form.height = h
                    }
                  "
                /><LoraControls
                  v-model="form.loras"
                  :engine-url="form.engine_url"
                  :checkpoint="form.checkpoint"
                  @blocked="loraBlock = $event"
                />
                <SamplingDrawer
                  v-if="editableWorkflow"
                  :settings="form"
                  :capabilities="matchingCapabilities"
                  v-model:seed="form.seed"
                  @apply="Object.assign(form, $event)"
                  @refresh="refreshCapabilities(true)"
                  :refreshing="capabilityBusy"
                />
                <div
                  v-if="editableWorkflow && display.value.uiStyle === 'advanced'"
                  class="sampling-links"
                  ><button type="button" @click="showSampling('sampler')"
                    ><UiIcon name="sliders" :size="16" />取樣設定
                    <small>{{ form.steps }} 步 · CFG {{ form.cfg }}</small></button
                  ><button type="button" @click="showSampling('seed')"
                    ><UiIcon name="dice" :size="16" />Seed <small>{{ form.seed }}</small></button
                  ></div
                >
                <details class="studio-advanced" ref="advancedSettings"
                  ><summary>進階設定</summary><label for="draft-title">草稿名稱</label
                  ><input
                    v-field-error:title="fieldProblems.title"
                    id="draft-title"
                    v-model="form.title"
                    required
                    maxlength="100"
                  />
                  <details v-if="isImage" class="image-input-settings"
                    ><summary>重繪設定與輸入預覽</summary
                    ><ImageInput
                      part="settings"
                      :errors="fieldProblems"
                      v-if="isImage"
                      :model-value="form.image_asset_id"
                      v-model:resize="form.reference_resize"
                      v-model:denoise="form.denoise"
                      :assets="references"
                      :width="form.width"
                      :height="form.height"
                      @update:model-value="chooseImage"
                  /></details>
                  <label for="checkpoint-workflow">Checkpoint 工作流程</label
                  ><select
                    v-field-error:workflow_mode="fieldProblems.workflow_mode"
                    id="checkpoint-workflow"
                    :value="form.workflow_mode"
                    :disabled="!!pending"
                    @change="
                      changeWorkflow(($event.target as HTMLSelectElement).value === 'image2image')
                    "
                    ><option value="text2image">文生圖</option
                    ><option value="image2image">圖生圖 · 單張輸入</option></select
                  >
                  <p v-if="isImage" class="footnote"
                    >{{ imageWorkflow?.input_requirement }} {{ imageWorkflow?.control }}</p
                  >

                  <p class="footnote"
                    >模型版本：{{ modelVersion }} · {{ form.engine_url || '等待讀取引擎設定' }}</p
                  >
                  <p v-if="!available.length" class="inline-note"
                    >目前沒有可選的 checkpoint。仍可先保存創作草稿。
                    <button type="button" class="text-button" @click="emit('models')"
                      >前往模型庫 →</button
                    ></p
                  >
                  <p v-else-if="form.checkpoint && !selected?.listed" class="inline-note"
                    >這份草稿的模型未在目前清單中，保留原設定供整理。</p
                  >
                  <section
                    v-if="form.checkpoint"
                    class="model-profile"
                    aria-label="模型工作流程與預設"
                    ><details
                      ><summary>模型能力、預設與差異確認</summary>
                      <div class="profile-heading"
                        ><h2>模型工作流程</h2
                        ><button
                          type="button"
                          class="secondary"
                          :disabled="profileBusy"
                          @click="refreshProfile"
                          >{{ profileBusy ? '更新中…' : '更新模型資料' }}</button
                        ></div
                      >
                      <p v-if="profileBusy" role="status">正在確認此模型的登記架構與工作流程…</p>
                      <p
                        v-else-if="profileError || !matchingProfile"
                        role="alert"
                        class="profile-warning"
                        >{{ profileError || '尚無此模型的工作流程資料。' }}</p
                      >
                      <template v-else
                        ><p class="footnote"
                          >登記架構：{{ architectureLabel(matchingProfile.architecture) }}</p
                        >
                        <p
                          :class="{
                            'profile-warning': matchingProfile.compatibility.status !== 'supported',
                          }"
                          role="status"
                          >{{ profileMessage }}</p
                        >
                        <template v-if="matchingProfile.preset && !isImage"
                          ><h3>{{ matchingProfile.preset.name }}</h3>
                          <p class="footnote preset-evidence-summary">{{
                            presetValidation.summary
                          }}</p>
                          <ul class="footnote preset-evidence-changes"
                            ><li v-for="note in presetValidation.changes" :key="note">{{
                              note
                            }}</li></ul
                          >
                          <details class="preset-reference"
                            ><summary>預設來源與提示詞參考</summary>
                            <p>{{ matchingProfile.preset.description }}</p
                            ><p class="footnote preset-evidence-detail">{{
                              presetValidation.summary
                            }}</p>
                            <p class="footnote">{{ presetValidation.changes.join(' ') }}</p>
                            <p v-if="presetReferenceUrl"
                              ><a
                                :href="presetReferenceUrl"
                                target="_blank"
                                rel="noopener noreferrer"
                                >查看預設來源與驗證狀態 ↗</a
                              ></p
                            >
                            <p v-if="matchingProfile.preset.prompt_hint" class="profile-hint"
                              >提示詞參考：{{ matchingProfile.preset.prompt_hint }}</p
                            >
                          </details>
                          <details v-if="!presetChoice" class="preset-differences"
                            ><summary>預設參數與目前設定</summary
                            ><table
                              ><thead
                                ><tr
                                  ><th scope="col">參數</th><th scope="col">目前</th
                                  ><th scope="col">預設</th></tr
                                ></thead
                              ><tbody
                                ><tr
                                  v-for="row in presetRows"
                                  :key="row.key"
                                  :class="{ changed: row.changed }"
                                  ><th scope="row">{{ row.label }}</th
                                  ><td>{{ row.current }}</td
                                  ><td>{{ row.next }}</td></tr
                                ></tbody
                              ></table
                            ></details
                          >
                          <button
                            v-if="!presetChoice"
                            type="button"
                            class="secondary apply-preset"
                            :disabled="
                              profileBusy || !matchingProfile.compatibility.allows_submission
                            "
                            @click="choosePreset"
                            >套用模型預設</button
                          >
                          <div v-else class="preset-confirm" role="alert"
                            ><p>套用預設將取代下方參數，請確認差異。</p
                            ><table
                              ><thead
                                ><tr
                                  ><th scope="col">參數</th><th scope="col">目前</th
                                  ><th scope="col">套用後</th></tr
                                ></thead
                              ><tbody
                                ><tr
                                  v-for="row in presetRows"
                                  :key="row.key"
                                  :class="{ changed: row.changed }"
                                  ><th scope="row">{{ row.label }}</th
                                  ><td>{{ row.current }}</td
                                  ><td>{{ row.next }}</td></tr
                                ></tbody
                              ></table
                            ><div class="preset-actions"
                              ><button
                                type="button"
                                class="primary"
                                :disabled="profileBusy"
                                @click="confirmPreset"
                                >套用並取代上述參數</button
                              ><button type="button" class="secondary" @click="presetChoice = null"
                                >保留目前設定</button
                              ></div
                            ></div
                          > </template
                        ><p v-else class="footnote">{{
                          isImage
                            ? '圖生圖保留目前取樣參數；文生圖預設未自動套用。'
                            : '此模型尚無可套用的參數預設。'
                        }}</p>
                      </template>
                      <p v-if="matchingProfile?.preset && !isImage" class="footnote"
                        >預設僅在確認後套用。</p
                      >
                    </details></section
                  >
                  <ModelValidation
                    v-if="!isImage && form.checkpoint && !form.loras.some((item) => item.enabled)"
                    :engine-url="form.engine_url"
                    :name="form.checkpoint"
                    :refresh-key="matchingProfile?.metadata_updated_at || ''"
                  />
                  <LoraValidation
                    v-else-if="!isImage && form.checkpoint && activeLora && activeLoraCount === 1"
                    :engine-url="form.engine_url"
                    :checkpoint="form.checkpoint"
                    :lora="activeLora"
                    :settings="loraParameters"
                    :has-references="form.reference_ids.length > 0"
                    :refresh-key="matchingProfile?.metadata_updated_at || ''"
                  />
                  <StackValidation
                    v-else-if="!isImage && form.checkpoint && activeLoraCount > 1"
                    :engine-url="form.engine_url"
                    :checkpoint="form.checkpoint"
                    :loras="form.loras"
                    :settings="loraParameters"
                    :refresh-key="matchingProfile?.metadata_updated_at || ''"
                  />
                  <p v-if="matchingProfile?.workflow" class="footnote" role="status"
                    >{{ isImage ? 'Checkpoint 單張圖生圖' : matchingProfile.workflow.name }} · 每次
                    1 張；最多 {{ matchingProfile.workflow.max_loras }} 個 LoRA。</p
                  >
                  <div v-show="editableWorkflow">
                    <div class="size-presets">
                      <!-- prettier-ignore -->
                      <button
                v-for="preset in [
                  { label: '正方形', w: 1024, h: 1024 },
                  { label: '直式', w: 832, h: 1216 },
                  { label: '橫式', w: 1216, h: 832 },
                ]"
                :key="preset.label"
                type="button"
                class="secondary"
                @click="form.width = preset.w; form.height = preset.h"
                >{{ preset.label }}</button
              ></div
                    >
                    <details class="custom-size"
                      ><summary>自訂像素尺寸</summary
                      ><div class="size-fields"
                        ><label for="width"
                          >寬度<input
                            v-field-error:width="fieldProblems.width"
                            id="width"
                            v-model.number="form.width"
                            type="number"
                            min="64"
                            max="8192"
                            step="8"
                            required /></label
                        ><label for="height"
                          >高度<input
                            v-field-error:height="fieldProblems.height"
                            id="height"
                            v-model.number="form.height"
                            type="number"
                            min="64"
                            max="8192"
                            step="8"
                            required /></label></div
                    ></details>
                    <div class="size-fields"
                      ><label for="steps"
                        >Steps<input
                          v-field-error:steps="fieldProblems.steps"
                          id="steps"
                          v-model.number="form.steps"
                          type="number"
                          min="1"
                          max="150"
                          step="1"
                          required /></label
                      ><label for="cfg"
                        >CFG<input
                          v-field-error:cfg="fieldProblems.cfg"
                          id="cfg"
                          v-model.number="form.cfg"
                          type="number"
                          min="0"
                          max="30"
                          step="any"
                          required /></label
                    ></div>

                    <button
                      v-if="isImage"
                      class="secondary manage-reference"
                      type="button"
                      @click="emit('assets')"
                      >管理／上傳參考圖 →</button
                    >
                    <details v-else :open="display.value.references"
                      ><summary @click.prevent="display.toggle('references', $event)"
                        >參考素材（{{ form.reference_ids.length }} / 8）</summary
                      ><p class="footnote"
                        >文生圖的素材關聯僅為草稿記錄；生成前需取消選取。要使用圖片請選擇圖生圖流程。</p
                      ><button class="secondary" type="button" @click="emit('assets')"
                        >管理／上傳參考圖 →</button
                      ><div class="reference-list"
                        ><label
                          v-for="asset in references.filter(
                            (a) => !a.archived || form.reference_ids.includes(a.id),
                          )"
                          :key="asset.id"
                          ><input
                            v-field-error:reference_ids="fieldProblems.reference_ids"
                            v-model="form.reference_ids"
                            type="checkbox"
                            :value="asset.id"
                            :disabled="
                              !form.reference_ids.includes(asset.id) &&
                              form.reference_ids.length >= 8
                            "
                          /><img :src="'/api/assets/' + asset.id + '/image'" :alt="asset.title" />{{
                            asset.title
                          }}
                          · {{ purposeLabel(asset.purpose)
                          }}{{ asset.archived ? '（已封存）' : '' }}</label
                        ></div
                      ><p v-if="!references.length" class="footnote"
                        >尚無素材，可先到參考素材頁上傳圖片。</p
                      ></details
                    >
                    <details ref="samplingSettings" :open="display.value.advanced"
                      ><summary @click.prevent="display.toggle('advanced', $event)"
                        >進階設定</summary
                      ><label for="seed">Seed</label
                      ><div class="seed-field"
                        ><input
                          v-field-error:seed="fieldProblems.seed"
                          id="seed"
                          v-model="form.seed"
                          inputmode="numeric"
                          pattern="[0-9]{1,20}"
                          required
                        /><button
                          type="button"
                          class="secondary"
                          @click="form.seed = randomSeedText()"
                          >隨機</button
                        ></div
                      ><p class="footnote"
                        >以文字精確保存 64 位元整數，避免瀏覽器數字精度造成變更。</p
                      >
                      <div class="inline-note" role="status"
                        ><p>{{
                          capabilityBusy
                            ? '正在讀取 ComfyUI 取樣選項…'
                            : matchingCapabilities?.available
                              ? matchingCapabilities.stale
                                ? '顯示上次引擎選項快照；尚未確認目前支援情況。'
                                : '選項來自目前 ComfyUI 的 KSampler。'
                              : '尚無此引擎的取樣選項資料。'
                        }}</p
                        ><p v-if="matchingCapabilities?.synced_at" class="footnote"
                          >{{ matchingCapabilities.engine_url }} · 同步於
                          {{ new Date(matchingCapabilities.synced_at).toLocaleString() }}</p
                        ><p v-if="capabilityError || matchingCapabilities?.sync_error">{{
                          capabilityError || matchingCapabilities?.sync_error
                        }}</p
                        ><button
                          type="button"
                          class="secondary"
                          :disabled="capabilityBusy"
                          @click="refreshCapabilities(true)"
                          >{{ capabilityBusy ? '更新中…' : '更新引擎選項' }}</button
                        ></div
                      >

                      <label for="sampler">Sampler</label
                      ><select
                        v-field-error:sampler_name="fieldProblems.sampler_name"
                        id="sampler"
                        v-model="form.sampler_name"
                        ><option
                          v-if="!samplers.includes(form.sampler_name)"
                          :value="form.sampler_name"
                          >{{ form.sampler_name }}（原設定，{{
                            matchingCapabilities?.available && !matchingCapabilities.stale
                              ? '目前引擎未列出'
                              : '尚未確認支援'
                          }}）</option
                        ><option v-for="sampler in samplers" :key="sampler" :value="sampler">{{
                          sampler
                        }}</option></select
                      >
                      <label for="scheduler">Scheduler</label
                      ><select
                        v-field-error:scheduler="fieldProblems.scheduler"
                        id="scheduler"
                        v-model="form.scheduler"
                        ><option v-if="!schedulers.includes(form.scheduler)" :value="form.scheduler"
                          >{{ form.scheduler }}（原設定，{{
                            matchingCapabilities?.available && !matchingCapabilities.stale
                              ? '目前引擎未列出'
                              : '尚未確認支援'
                          }}）</option
                        ><option
                          v-for="scheduler in schedulers"
                          :key="scheduler"
                          :value="scheduler"
                          >{{ scheduler }}</option
                        ></select
                      >
                      <template v-if="!isImage"
                        ><label for="denoise">Denoise</label
                        ><input
                          v-field-error:denoise="fieldProblems.denoise"
                          id="denoise"
                          v-model.number="form.denoise"
                          type="number"
                          min="0"
                          max="1"
                          step="any"
                          required /></template
                      ><p class="footnote">草稿可保存原設定，生成前會重新確認引擎選項與參數範圍。</p
                      ><p v-if="matchingCapabilities?.available" class="footnote"
                        >{{ matchingCapabilities.stale ? '上次記錄的' : '目前' }}可用範圍：<template
                          v-for="field in ['steps', 'cfg', 'denoise'] as const"
                          :key="field"
                          ><span v-if="matchingCapabilities.bounds[field]">
                            {{ field }} {{ matchingCapabilities.bounds[field]!.min }}–{{
                              matchingCapabilities.bounds[field]!.max
                            }}；</span
                          ></template
                        >平台上限不因引擎範圍變大而提高。</p
                      >
                    </details>
                  </div>
                  <section v-if="!editableWorkflow" class="notice" aria-label="保留的創作參數"
                    ><p
                      >此模型尚未取得可用的表單流程；原參數未修改，仍可保存草稿。切換回支援模型後可繼續編輯。</p
                    ><details
                      ><summary>查看保留的原始參數</summary
                      ><pre class="retained-parameters">{{
                        JSON.stringify(retainedParameters, null, 2)
                      }}</pre>
                    </details></section
                  >
                  <div class="save-actions"
                    ><button class="primary" :disabled="!form.engine_url">{{
                      busy ? '處理中…' : '保存草稿'
                    }}</button
                    ><button v-if="id" type="button" class="secondary" @click="save(true)"
                      >另存新草稿</button
                    ></div
                  ></details
                >
              </fieldset></form
            ></details
          ><div class="studio-layout-controls"
            ><button
              type="button"
              class="secondary"
              :aria-expanded="!editorCollapsed"
              aria-controls="studio-editor"
              @click="editorCollapsed = !editorCollapsed"
              >{{ editorCollapsed ? '展開創作設定' : '收合創作設定' }}</button
            ><p v-if="editorCollapsed" class="footnote"
              >{{ form.checkpoint || '尚未選擇模型' }} · {{ form.width }} × {{ form.height }} ·
              {{ form.steps }} steps · CFG {{ form.cfg }}。設定與未保存內容仍保留。</p
            ></div
          ><StudioUtilityBar
            :inactive="workspace === 'experiments'"
            :locked="busy || restoring || !!pending || generationBusy || generationPending"
            :scope="
              (isImage ? '圖片重繪的輸入圖、縮放、重繪強度、' : '文字創作的素材關聯、') +
              '模型、正負提示詞、尺寸、LoRA、取樣、Seed、草稿名稱與來源關聯'
            "
            @reset="resetForm" /><UnsavedChangesNotice
            :dirty="dirty"
            :saving="savingDraft"
            :saved="!!id" /><section
            v-if="experimentLoad"
            class="notice"
            aria-label="目前比較組關聯"
            ><strong
              >{{ experimentLoad.plan_title }} · {{ experimentLoad.selection.variant_id }}</strong
            ><p>{{
              experimentChanged
                ? '設定已改動，生成前需解除關聯或重新載入原組。'
                : '目前完整設定符合原比較組；另按生成才建立任務及結果關聯。'
            }}</p
            ><p class="footnote"
              >比較關聯跟隨目前載入的組別；保存草稿不保存關聯，重載草稿、作品或一般設定會解除。</p
            ><button
              type="button"
              class="secondary"
              :disabled="generationBusy || generationPending"
              @click="experimentLoad = null"
              >解除比較關聯，保留目前設定</button
            >
            <button
              v-if="experimentChanged"
              type="button"
              class="secondary"
              :disabled="
                busy ||
                restoring ||
                !!pending ||
                generationBusy ||
                generationPending ||
                experimentLoad.archived
              "
              @click="resetExperiment"
              >還原原組設定</button
            ></section
          ><details class="studio-tools"
            ><summary>草稿、來源與設定交換</summary
            ><details class="studio-validation"
              ><summary>相容性與實測範圍</summary><GenerationAdvice v-if="!isImage" :form="form" />
              <article v-else class="panel"
                ><h3>圖生圖流程驗證範圍</h3
                ><p class="footnote"
                  >Pony V6 XL／RTX 3060 的單張一般風景流程已驗證；其他 checkpoint、參考圖加
                  LoRA、畫風品質與 RTX 4080 仍待實測。文生圖的驗證紀錄不代表圖生圖結果。</p
                ><a
                  href="https://github.com/Zimkjdv/Model-Atelier/blob/main/docs/validation/checkpoint-image2image-rtx3060.md"
                  target="_blank"
                  rel="noopener"
                  >查看圖生圖驗收紀錄 ↗</a
                ></article
              > </details
            ><div class="studio-toolbar"
              ><span class="chip">創作草稿</span
              ><span class="muted">{{
                dirty ? '尚有未保存變更' : id ? '已保存 · 修訂 ' + revision : '新草稿'
              }}</span
              ><button class="secondary" :disabled="busy || restoring" @click="choose('new')"
                >＋ 新草稿</button
              ><button class="secondary" :disabled="busy || restoring" @click="refresh"
                >重新整理清單</button
              ></div
            >
            <DraftShortcuts
              v-if="display.value.uiStyle === 'essential'"
              :records="records"
              :locked="busy || restoring || !!pending"
              :can-save="!!form.engine_url"
              :workflow="(row) => (row.workflow_mode === 'image2image' ? '重繪' : '文字')"
              @save="save"
              @load="choose"
            />
            <div v-if="origin" class="notice" role="status"
              ><p
                >{{
                  origin.kind === 'job'
                    ? '來源任務 ' + origin.job_id.slice(0, 8) + ' · 提交時版本：'
                    : '來源作品版本：'
                }}{{ origin.model_version }} · 已保留原引擎與生成設定。</p
              ><p v-if="selected?.version && selected.version !== origin.model_version"
                >模型庫目前登記版本：{{
                  selected.version
                }}。再次生成使用目前安裝的模型，請確認版本。</p
              ><p v-for="warning in origin.warnings" :key="warning">{{ warning }}</p></div
            >
            <LoraSnapshot v-if="origin" :items="origin.lora_metadata" />
            <ReferenceSnapshot v-if="origin" :items="origin.reference_metadata" />
            <RuntimeSnapshot v-if="origin" :item="origin.runtime_metadata" />
            <AssetChoices
              :selected-ids="[
                ...form.reference_ids,
                ...(assetRequest?.id ? [assetRequest.id] : []),
                ...(form.image_asset_id ? [form.image_asset_id] : []),
              ]"
              @items="references = $event"
            />
            <SettingsTransfer
              :open-request="props.transferRequest"
              :settings="form"
              family="checkpoint"
              :dirty="dirty"
              :other-dirty="otherEditor?.dirty"
              :disabled="busy || restoring || !!pending || generationBusy || generationPending"
              @apply="importSettings"
            /> </details></div
        ><div class="studio-submit" id="studio-submit-checkpoint"></div></div
      ><div class="studio-stage"
        ><StudioPreview
          :job="previewJob"
          :text-workbench="!isImage"
          @reuse="restoreJob($event, true)"
          @gallery="emit('gallery', $event)"
          :title="isImage ? '圖片重繪' : '文字創作'"
          :family="matchingProfile?.architecture?.toUpperCase()"
          :width="form.width"
          :height="form.height"
        /><div
          ><GenerationPanel
            :template-selection="sourceTemplate"
            preview-stage
            :text-workbench="!isImage"
            @preview="previewJob = $event"
            submit-target="#studio-submit-checkpoint"
            :experiment="experimentLoad"
            @busy="generationBusy = $event"
            @pending="generationPending = $event"
            :form="form"
            :field-problems="fieldProblems"
            :blockers="preflightBlockers"
            @refresh-options="refreshCapabilities(true)"
            :blocked-reason="submissionBlock"
            :disabled="busy || restoring || !!pending"
            @gallery="emit('gallery', $event)"
            @restore-job="restoreJob"
          /><details class="panel canvas-panel"
            ><summary class="panel-heading"
              ><h2>畫布比例預覽</h2
              ><span class="badge">{{ form.width }} × {{ form.height }}</span></summary
            ><div class="canvas-area"
              ><div
                class="canvas"
                :style="{
                  aspectRatio: aspect,
                  width: `min(100%, ${Math.min(300, (320 * Number(form.width)) / Number(form.height))}px)`,
                }"
                ><span>◈</span><p>為下一張作品留下構想</p
                ><small>此處僅預覽比例，不是生成結果</small></div
              ></div
            ><p>使用「生成圖片」提交目前表單。保存草稿不會啟動 GPU 任務。</p></details
          >
          <details class="panel saved-drafts"
            ><summary>已保存草稿 · {{ records.length }}</summary
            ><article
              ><h2
                >已保存草稿 <span class="muted">{{ records.length }}</span></h2
              ><p v-if="!records.length" class="muted">保存第一份草稿後，可以在這裡接續編輯。</p
              ><button
                v-for="record in records"
                :key="record.id"
                class="draft-row"
                :class="{ chosen: id === record.id }"
                :disabled="busy || restoring"
                @click="choose(record)"
                ><strong>{{ record.title }}</strong
                ><span
                  >{{ record.workflow_mode === 'image2image' ? '圖生圖' : '文生圖' }} ·
                  {{ record.width }} × {{ record.height }} ·
                  {{ new Date(record.updated_at).toLocaleString() }}</span
                ><small
                  >{{ record.checkpoint || '未選擇模型' }} · 版本
                  {{ record.model_version || '未知' }}</small
                ></button
              ></article
            ></details
          ></div
        ></div
      ></div
    >
  </div>
</template>

<style scoped>
.retained-parameters {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 12px;
  max-height: 320px;
  overflow: auto;
}
.studio-layout-controls {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.studio-layout-controls p {
  overflow-wrap: anywhere;
}
.studio-grid.editor-collapsed {
  grid-template-columns: minmax(0, 1fr);
}
.studio-grid > div {
  min-width: 0;
}
.studio-grid .panel {
  overflow-wrap: anywhere;
}

.reference-list label {
  display: flex;
  align-items: center;
  gap: 10px;
  overflow-wrap: anywhere;
}
.reference-list input {
  width: 16px;
  flex-shrink: 0;
}
.reference-list img {
  width: 48px;
  height: 48px;
  object-fit: contain;
  flex-shrink: 0;
}
.model-profile {
  border: 1px solid var(--line2);
  background: var(--panel);
  padding: 16px;
  border-radius: 9px;
  margin: 18px 0;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.profile-heading h2 {
  font-size: 13px;
  margin: 0;
}
.profile-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.profile-heading button {
  font-size: 11px;
  padding: 8px 10px;
}
.profile-warning {
  color: var(--warm);
}
.profile-hint {
  font-family: monospace;
  white-space: pre-wrap;
  line-height: 1.7;
}
.model-profile table {
  width: 100%;
  border-collapse: collapse;
  margin: 12px 0;
  font-size: 11px;
}
.model-profile th,
.model-profile td {
  text-align: left;
  border-bottom: 1px solid var(--line);
  padding: 9px 6px;
  overflow-wrap: anywhere;
}
.model-profile tbody th {
  font-weight: normal;
  color: var(--ink3);
}
.model-profile tr.changed td:last-child {
  color: var(--accent);
  font-weight: bold;
}
.preset-confirm {
  background: var(--asoft);
  border: 1px solid var(--line2);
  border-radius: 7px;
  padding: 12px;
  margin-top: 14px;
}
.preset-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.apply-preset {
  margin-top: 14px;
}
.model-profile .preset-differences {
  margin-top: 14px;
}
.studio-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 22px;
  font-size: 12px;
}
.studio-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 22px;
}
.editor fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.editor label {
  display: block;
  font-size: 12px;
  margin: 22px 0 10px;
}
.editor label:first-child {
  margin-top: 0;
}
.editor label small {
  float: right;
  color: var(--ink3);
}
.editor select,
.editor textarea {
  width: 100%;
  padding: 12px;
  background: var(--surface-input);
  color: var(--text-primary);
  border: 1px solid var(--border-control);
  border-radius: 7px;
  font: inherit;
  font-size: 13px;
}
.editor textarea {
  resize: vertical;
  line-height: 1.8;
}
.editor select:focus-visible,
.editor textarea:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
}
.size-fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15px;
}
.size-fields label {
  margin: 14px 0;
}
.size-fields input {
  margin-top: 10px;
}
.size-presets,
.seed-field,
.save-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.size-presets {
  margin-top: 18px;
}
.seed-field {
  flex-wrap: nowrap;
}
.seed-field input {
  min-width: 0;
}
.seed-field button {
  flex-shrink: 0;
}
.save-actions {
  margin-top: 24px;
}
.inline-note {
  background: var(--raised);
  border-radius: 7px;
  padding: 12px;
  font-size: 12px;
}
.text-button {
  padding: 0;
  background: none;
  color: var(--accent);
  font-size: 12px;
}
.editor details {
  border-top: 1px solid var(--line);
  padding-top: 18px;
  margin-top: 10px;
}
.editor summary {
  font-size: 12px;
  cursor: pointer;
}
.canvas-area {
  min-height: 310px;
  display: grid;
  place-items: center;
  padding: 25px 0;
}
.canvas {
  width: min(100%, 300px);
  min-height: 0;
  background: linear-gradient(150deg, var(--asoft), var(--stage));
  border: 1px dashed var(--line2);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 12px;
  overflow: hidden;
}
.canvas > span {
  font-size: 35px;
  color: var(--accent);
}
.canvas p {
  font-size: 12px;
}
.canvas small {
  font-size: 10px;
  color: var(--text-muted);
}
.canvas-panel > p {
  font-size: 11px;
}
.draft-row {
  display: block;
  width: 100%;
  text-align: left;
  background: var(--stage);
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--ink);
  margin-top: 12px;
  padding: 14px;
  overflow-wrap: anywhere;
}
.draft-row.chosen {
  border-color: var(--accent);
}
.draft-row span,
.draft-row small {
  display: block;
  font-size: 10px;
  color: var(--ink3);
  margin-top: 8px;
}
.draft-row strong {
  font-size: 13px;
}
@media (max-width: 1100px) {
  .studio-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 700px) {
  .canvas-panel .panel-heading {
    align-items: start;
    flex-direction: column;
  }
  .studio-toolbar .muted {
    flex-basis: 60%;
  }
}
</style>
