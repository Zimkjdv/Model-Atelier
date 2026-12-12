<script setup lang="ts">
import { modelKey, type ComponentChoice } from './modelMarks'
import NegativePrompt from './NegativePrompt.vue'
import CheckpointPicker from './CheckpointPicker.vue'
import SamplingDrawer from './SamplingDrawer.vue'
import UiIcon from './UiIcon.vue'
import StudioUtilityBar from './StudioUtilityBar.vue'
import { generationFieldProblems, vFieldError, type PreflightBlocker } from './generationPreflight'
import SizePresets from './SizePresets.vue'
import StudioPreview from './StudioPreview.vue'
import { provideResultStage } from './resultStage'
import type { Job as PreviewJob } from './jobEvents'
provideResultStage()
const display = useStudioPreferences()
const compact = computed(() => display.value.uiStyle === 'essential')
const quickFields = ref<HTMLElement>()
const sourceSettings = ref<HTMLElement>()
const previewJob = ref<PreviewJob | null>(null)
import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue'
import { apiJson as api } from './apiClient'
import { createRequestScope } from './requestScope'
import { useUnsavedChanges } from './unsavedChanges'
import UnsavedChangesNotice from './UnsavedChangesNotice.vue'
import AssetPicker from './AssetPicker.vue'
import { useStudioPreferences } from './studioPreferences'
import AssetChoices from './AssetChoices.vue'
import GenerationPanel from './GenerationPanel.vue'
import PromptConverter from './PromptConverter.vue'
import SpecializedSettings from './SpecializedSettings.vue'
import { specializedWorkflow, type SpecializedDocument } from './specializedSettings'
import type { ExperimentLoad } from './experimentSettings'
import ReferenceComponents from './ReferenceComponents.vue'
import ReferenceComponentsSnapshot from './ReferenceComponentsSnapshot.vue'
import ReferenceSnapshot from './ReferenceSnapshot.vue'
import RuntimeSnapshot from './RuntimeSnapshot.vue'
import TemplateSnapshot from './TemplateSnapshot.vue'
import type { SimpleTransfer } from './simpleCreation'
import { templateSelection, type TemplateSelection, type TemplateContext } from './templateContext'
import {
  copyReference,
  newReference,
  referenceProblem,
  registeredReferenceProblem,
  referenceRoles,
  type ReferenceCatalog,
  type ReferenceComponent,
  type ReferenceForm,
} from './adapterSettings'
import { validateProfile, type ModelProfile } from './modelProfiles'
import type { ReferenceAsset, ReferenceSnapshot as ReferenceMetadata } from './referenceSettings'
import type { RuntimeMetadata } from './runtimeMetadata'

const props = defineProps<{
  componentRequest?: ComponentChoice
  simpleRequest?: SimpleTransfer | null
  assetRequest?: { id: string; purpose: string; token: number } | null
  restoreRequest?: { artworkId: string; token: number } | null
}>()
const emit = defineEmits<{ models: []; assets: []; gallery: [jobId: string] }>()
type Catalog = {
  engine_url: string
  synced_at: string | null
  sync_error: string | null
  models: { name: string; listed: boolean; version?: string; architecture?: string }[]
}
type Capabilities = {
  engine_url: string
  engine_matches: boolean
  available: boolean
  stale: boolean
  sampler_names: string[]
  schedulers: string[]
}
type Restoration = {
  template_context?: TemplateContext | null
  settings: ReferenceForm
  warnings: string[]
  reference_metadata?: ReferenceMetadata[] | null
  component_metadata?: ReferenceComponent[] | null
  runtime_metadata?: RuntimeMetadata | null
  job_id?: string
  artwork_id?: string
}
const form = reactive(newReference()),
  catalog = ref<Catalog | null>(null),
  components = ref<ReferenceCatalog | null>(null),
  capabilities = ref<Capabilities | null>(null),
  profile = ref<ModelProfile | null>(null),
  assets = ref<ReferenceAsset[]>([])
const sourceTemplate = ref<TemplateSelection | null>(null)
const active = ref(true)
const busy = ref(false),
  metadataBusy = ref(false),
  generationBusy = ref(false),
  generationPending = ref(false),
  error = ref(''),
  message = ref('')
const origin = ref<Restoration | null>(null),
  pendingRestore = ref<Restoration | null>(null)
const baseline = ref(JSON.stringify(form)),
  dirty = computed(() => JSON.stringify(form) !== baseline.value)
useUnsavedChanges(dirty)
const locked = computed(
  () =>
    busy.value ||
    metadataBusy.value ||
    generationBusy.value ||
    generationPending.value ||
    !!pendingRestore.value,
)
const source = computed(() => assets.value.find((a) => a.id === form.image_asset_id))
const experiment = ref<ExperimentLoad | null>(null)
const originalVersion = ref<string>()
const specializedId = computed(() => specializedWorkflow('reference', form, originalVersion.value))
function applySpecialized(value: SpecializedDocument, saved: boolean, selected?: ExperimentLoad) {
  const settings = { ...value.settings } as ReferenceForm
  if (
    locked.value ||
    specializedWorkflow('reference', settings, value.workflow_id) !== value.workflow_id
  )
    return false
  if (dirty.value && !window.confirm('要取代目前未保存的設定嗎？')) return false
  restores.cancel()
  sourceTemplate.value = null

  Object.assign(form, settings)
  originalVersion.value = value.workflow_id
  experiment.value = selected ?? null
  origin.value = null
  baseline.value = saved ? JSON.stringify(form) : ''
  void load()
  return true
}
const specialized = ref<InstanceType<typeof SpecializedSettings>>()
function resetForm() {
  if (locked.value || specialized.value?.busy) return
  restores.cancel()
  sourceTemplate.value = null
  Object.assign(form, newReference(), { engine_url: catalog.value?.engine_url || form.engine_url })
  originalVersion.value = undefined
  experiment.value = null
  origin.value = null
  specialized.value?.clearDraft()
  baseline.value = JSON.stringify(form)
  error.value = ''
  message.value = '已還原目前流程的設定。'
}
function createDraft() {
  if (!dirty.value || window.confirm('新建專用草稿會取代目前未保存的設定，確定繼續？')) resetForm()
}
function markSpecializedSaved() {
  baseline.value = JSON.stringify(form)
}
const loads = createRequestScope(),
  restores = createRequestScope()
let mounted = false,
  alive = true

async function load(sync = false) {
  const request = loads.begin(),
    originalEngine = form.engine_url,
    name = form.checkpoint
  busy.value = true
  error.value = ''
  catalog.value = null
  components.value = null
  profile.value = null
  capabilities.value = null
  try {
    const values = await Promise.all([
      api<Catalog>('models', { signal: request.signal }),
      api<ReferenceCatalog>('reference-components', { signal: request.signal }),
      api<Capabilities>('engine/capabilities' + (sync ? '/sync' : ''), {
        method: sync ? 'POST' : 'GET',
        signal: request.signal,
      }),
    ])
    if (!alive || !request.isCurrent()) return
    catalog.value = values[0]
    components.value = values[1]
    capabilities.value = values[2]
    if (!form.engine_url) {
      form.engine_url = values[0].engine_url
      baseline.value = JSON.stringify(form)
    }
    if (originalEngine && form.engine_url !== originalEngine) return
    if (name && form.checkpoint === name) {
      const value = validateProfile(
        await api<ModelProfile>(
          'models/profile?' + new URLSearchParams({ engine_url: form.engine_url, name }),
          { signal: request.signal },
        ),
      )
      if (
        request.isCurrent() &&
        alive &&
        form.engine_url === value.engine_url &&
        form.checkpoint === value.name
      )
        profile.value = value
    }
  } catch (cause) {
    if (request.isCurrent() && !request.signal.aborted)
      error.value = cause instanceof Error ? cause.message : '讀取失敗'
  } finally {
    if (request.isCurrent()) busy.value = false
  }
}
watch(
  () => [form.engine_url, form.checkpoint],
  () => {
    profile.value = null
    if (mounted) void load()
  },
  { flush: 'sync' },
)
const block = computed(() => {
  if (source.value?.image_available === false) return '原圖無法讀取，請重新選擇素材。'
  if (busy.value || metadataBusy.value) return '正在更新原引擎或元件登記。'
  const input = referenceProblem(form, source.value)
  if (input) return input
  if (
    !form.checkpoint ||
    catalog.value?.engine_url !== form.engine_url ||
    !catalog.value.synced_at ||
    catalog.value.sync_error ||
    !catalog.value.models.some((m) => m.name === form.checkpoint && m.listed)
  )
    return '請在原引擎模型庫成功同步並選擇 SDXL checkpoint。'
  if (
    profile.value?.engine_url !== form.engine_url ||
    profile.value.name !== form.checkpoint ||
    profile.value.architecture !== 'sdxl'
  )
    return '需明確登記 SDXL 架構，請確認模型庫。'
  const component = registeredReferenceProblem(components.value, form)
  if (component) return component
  const c = capabilities.value
  if (c?.engine_url !== form.engine_url || !c.engine_matches || !c.available || c.stale)
    return '請更新原引擎取樣選項；歷史資料不能代替即時確認。'
  if (!c.sampler_names.includes(form.sampler_name) || !c.schedulers.includes(form.scheduler))
    return '取樣器或 scheduler 不在原引擎清單，請手動調整。'
  return ''
})
function chooseSource(id: string | null) {
  if (locked.value) return
  form.image_asset_id = id
  form.reference_ids = id ? [id] : []
  origin.value = null
}
function apply(value: Restoration) {
  if (generationBusy.value || generationPending.value || metadataBusy.value) return
  const copied = copyReference(value.settings)
  restores.cancel()
  originalVersion.value = undefined
  experiment.value = null
  Object.assign(form, copied)
  sourceTemplate.value = templateSelection(value.template_context)
  origin.value = value
  pendingRestore.value = null
  baseline.value = ''
  message.value = '已載入完整原參考圖、模式、元件與參數；請確認後手動建立新任務。'
  void load()
}
async function restore(kind: 'jobs' | 'artworks', id: string, token?: number) {
  if (!alive || generationBusy.value || generationPending.value || metadataBusy.value) {
    error.value = '請先完成或恢復目前提交／登記，再載入設定。'
    return
  }
  const request = restores.begin()
  error.value = ''
  try {
    const value = await api<Restoration>(kind + '/' + id + '/creation-settings', {
      signal: request.signal,
    })
    if (
      !alive ||
      !request.isCurrent() ||
      (token !== undefined && props.restoreRequest?.token !== token)
    )
      return
    if ((kind === 'jobs' ? value.job_id : value.artwork_id) !== id)
      throw new Error('回傳的來源 ID 不同，未載入。')
    copyReference(value.settings)
    if (dirty.value) pendingRestore.value = value
    else apply(value)
  } catch (cause) {
    if (request.isCurrent() && !request.signal.aborted)
      error.value = cause instanceof Error ? cause.message : '載入失敗'
  }
}
watch(
  () => props.restoreRequest,
  (value) => {
    if (value) void restore('artworks', value.artworkId, value.token)
  },
  { immediate: true },
)
onMounted(async () => {
  await load()
  mounted = true
})
onActivated(() => {
  active.value = true
  if (mounted) void load()
})
onDeactivated(() => {
  active.value = false
  loads.cancel()
  restores.cancel()
  busy.value = false
})
onBeforeUnmount(() => {
  alive = false
  loads.dispose()
  restores.dispose()
})

let appliedAssetToken = 0
let appliedSimpleToken = 0
watch(
  [() => props.simpleRequest, () => locked.value, () => active.value],
  ([request]) => {
    if (
      !request ||
      !active.value ||
      locked.value ||
      request.token === appliedSimpleToken ||
      !('ipadapter_name' in request.settings)
    )
      return
    appliedSimpleToken = request.token
    if (dirty.value && !window.confirm('帶入簡易配方會取代目前進階工作台的未保存設定，確定載入？'))
      return
    restores.cancel()
    Object.assign(form, copyReference(request.settings))
    sourceTemplate.value = request.templateSelection ? { ...request.templateSelection } : null
    origin.value = null
    baseline.value = ''
    error.value = ''
    message.value = '簡易配方已帶入；參考圖、程度與完整設定已保留，尚未生成。'
    void load()
  },
  { immediate: true, flush: 'post' },
)
watch(
  [() => props.assetRequest, () => assets.value, () => locked.value],
  ([request]) => {
    if (
      !request ||
      locked.value ||
      request.token === appliedAssetToken ||
      !assets.value.some((item) => item.id === request.id && !item.archived)
    )
      return
    appliedAssetToken = request.token
    if (dirty.value && !window.confirm('帶入素材會更換目前來源圖片，其他參數保留，確定套用？'))
      return
    chooseSource(request.id)
    if (request.purpose === 'style' || request.purpose === 'character')
      form.reference_mode = request.purpose
  },
  { flush: 'post' },
)
const fieldProblems = computed(() => generationFieldProblems(form))
const preflightBlockers = computed(() => {
  const issues: PreflightBlocker[] = [],
    c = capabilities.value
  if (!busy.value && catalog.value?.engine_url !== form.engine_url)
    issues.push({ message: '原設定的引擎與目前設定不同，請連接原引擎再更新。', action: 'settings' })
  if (
    form.checkpoint &&
    catalog.value &&
    !catalog.value.models.some((model) => model.listed && model.name === form.checkpoint)
  )
    issues.push({ message: '模型清單未確認此 checkpoint，請到模型庫同步。', action: 'models' })
  if (
    !busy.value &&
    (c?.engine_url !== form.engine_url || !c.available || !c.engine_matches || c.stale)
  )
    issues.push({ message: '需更新原引擎的取樣選項；歷史快照不能用於生成。', action: 'settings' })
  if (block.value && !issues.some((item) => item.message === block.value))
    issues.push({ message: block.value })
  return issues
})
let handledChoice: ComponentChoice | undefined
watch(
  [() => props.componentRequest, () => components.value, locked],
  ([choice, list]) => {
    if (!choice || !list || locked.value || handledChoice === choice) return
    handledChoice = choice
    const item = list.components.find(
      (item) =>
        item.listed &&
        modelKey(list.engine_url, 'reference' + ':' + item.role, item) === choice.identity,
    )
    if (!item || choice.engine !== form.engine_url) {
      error.value = '元件來源或清單已變更，請重新選取。'
      return
    }
    if (dirty.value && !window.confirm('要更換草稿中的元件嗎？其他設定保留。')) return
    const spec = referenceRoles.find((option) => option.role === item.role)
    if (!spec) return
    form[spec.key] = item.name
    message.value = '已帶入 ' + item.name + '，尚未生成。'
  },
  { flush: 'post', immediate: true },
)
function pickSource(asset: ReferenceAsset | null) {
  if (locked.value) return
  chooseSource(asset?.id ?? null)
  if (asset) assets.value = [asset, ...assets.value.filter((item) => item.id !== asset.id)]
}
</script>
<template>
  <section aria-label="畫風角色參考工作台">
    <div class="studio-workbench"
      ><div class="studio-settings"
        ><div class="studio-fields-scroll">
          <p v-if="error" role="alert" class="notice warning">{{ error }}</p>
          <p v-if="message" role="status" class="notice">{{ message }}</p>
          <div v-if="pendingRestore" class="notice warning"
            ><p>載入將取代目前未提交表單。</p
            ><button class="secondary" @click="pendingRestore = null">繼續編輯</button
            ><button
              class="secondary"
              :disabled="generationBusy || generationPending || metadataBusy"
              @click="apply(pendingRestore)"
              >捨棄變更並載入</button
            ></div
          ><form class="panel editor" @submit.prevent
            ><fieldset :disabled="locked">
              <AssetPicker
                v-if="compact"
                input-id="reference-source"
                label="選擇參考圖片"
                :current="form.image_asset_id"
                :selected="source"
                :field-error="fieldProblems.image_asset_id"
                @select="pickSource"
                @manage="emit('assets')"
              />
              <div v-else
                ><label for="reference-source" class="studio-field-label"
                  ><UiIcon name="assets" :size="15" />參考圖片</label
                ><select
                  v-field-error:image_asset_id="fieldProblems.image_asset_id"
                  id="reference-source"
                  :value="form.image_asset_id || ''"
                  @change="chooseSource(($event.target as HTMLSelectElement).value || null)"
                  ><option value="">選擇一張參考圖</option
                  ><option v-if="form.image_asset_id && !source" :value="form.image_asset_id"
                    >原素材不存在（{{ form.image_asset_id }}）</option
                  ><option
                    v-for="a in assets.filter((a) => !a.archived || a.id === form.image_asset_id)"
                    :key="a.id"
                    :value="a.id"
                    :disabled="a.archived"
                    >{{ a.title }} · {{ a.width }} × {{ a.height
                    }}{{ a.archived ? '（已封存）' : '' }}</option
                  ></select
                ></div
              >
              <div ref="quickFields" v-show="compact" class="source-fields reference-fields"></div>
              <input
                v-if="compact"
                class="source-slider"
                type="range"
                aria-label="參考權重滑桿"
                min="0"
                max="2"
                step="0.01"
                v-model.number="form.reference_weight"
              />

              <p v-if="compact" class="footnote"
                >{{
                  form.reference_mode === 'character'
                    ? '角色外觀可能連帶改變服裝與姿勢，無法保證身分一致。'
                    : '畫風參考可能帶入原圖的構圖與姿勢。'
                }}權重 0–2。</p
              >
              <details v-show="compact" class="source-settings">
                <summary
                  ><UiIcon name="sliders" :size="16" />風格參考設定<small>{{
                    !form.ipadapter_name && !form.clip_vision_name
                      ? '選擇兩項元件'
                      : !form.ipadapter_name
                        ? '選擇 IP-Adapter'
                        : !form.clip_vision_name
                          ? '選擇影像編碼器'
                          : form.ipadapter_name + ' · ' + form.clip_vision_name
                  }}</small></summary
                >
                <div ref="sourceSettings"></div>
              </details>
              <PromptConverter
                editor-id="reference-prompt"
                :current-prompt="form.prompt"
                :context-key="
                  JSON.stringify([
                    form.engine_url,
                    form.checkpoint,
                    form.image_asset_id,
                    form.reference_mode,
                    form.ipadapter_name,
                    form.clip_vision_name,
                  ])
                "
                :profile="
                  profile?.preset?.id.startsWith('pony-')
                    ? 'pony'
                    : profile?.preset?.id.startsWith('animagine-')
                      ? 'animagine'
                      : 'general'
                "
                :disabled="locked"
                @apply="form.prompt = $event"
              >
                <textarea
                  v-field-error:prompt="fieldProblems.prompt"
                  id="reference-prompt"
                  v-model="form.prompt"
                  rows="5"
                  maxlength="20000"
                />
              </PromptConverter>
              <CheckpointPicker
                :field-error="fieldProblems.checkpoint"
                input-id="reference-checkpoint"
                :current="form.checkpoint"
                :engine-url="form.engine_url"
                :models="catalog?.engine_url === form.engine_url ? catalog.models : []"
                require-registered
                @select="form.checkpoint = $event"
                sdxl-only
                ><select
                  v-field-error:checkpoint="fieldProblems.checkpoint"
                  id="reference-checkpoint"
                  v-model="form.checkpoint"
                  ><option value="">選擇模型</option
                  ><option
                    v-if="
                      form.checkpoint && !catalog?.models.some((m) => m.name === form.checkpoint)
                    "
                    :value="form.checkpoint"
                    >{{ form.checkpoint }}（清單未確認）</option
                  ><option
                    v-for="m in catalog?.models"
                    :key="m.name"
                    :value="m.name"
                    :disabled="!m.listed"
                    >{{ m.name }}{{ m.listed ? '' : '（已不在清單）' }}</option
                  ></select
                ></CheckpointPicker
              >
              <NegativePrompt
                input-id="reference-negative"
                v-model="form.negative_prompt"
                :error="fieldProblems.negative_prompt"
              />
              <SizePresets
                :family="profile?.architecture"
                :width="form.width"
                :height="form.height"
                @select="
                  (w, h) => {
                    form.width = w
                    form.height = h
                  }
                "
              /><Teleport v-if="quickFields" :to="quickFields" :disabled="!compact"
                ><div class="source-field"
                  ><label for="reference-mode" class="studio-field-label"
                    ><UiIcon name="reference" :size="15" />參考目的</label
                  ><select
                    v-field-error:reference_mode="fieldProblems.reference_mode"
                    id="reference-mode"
                    v-model="form.reference_mode"
                    ><option value="style">畫風參考</option
                    ><option value="character">角色外觀參考</option></select
                  ></div
                ></Teleport
              >
              <SamplingDrawer
                :settings="form"
                :capabilities="capabilities"
                :refreshing="busy"
                @refresh="load(true)"
                v-model:seed="form.seed"
                @apply="Object.assign(form, $event)"
              />
              <details class="studio-advanced"
                ><summary>進階設定</summary><h2>參考圖與生成設定</h2>
                <label for="reference-title">名稱</label
                ><input
                  v-field-error:title="fieldProblems.title"
                  id="reference-title"
                  v-model="form.title"
                  maxlength="100"
                  required
                />

                <figure v-if="source" class="source-preview"
                  ><img
                    :src="'/api/assets/' + source.id + '/image'"
                    :alt="'參考素材：' + source.title"
                  /><figcaption
                    >原素材預覽；生成時會等比縮放並補白至 224
                    方圖。素材用途標籤不會切換模式。</figcaption
                  ></figure
                >
                <Teleport v-if="quickFields" :to="quickFields" :disabled="!compact"
                  ><div class="source-field"
                    ><label for="reference-weight">參考權重</label
                    ><input
                      v-field-error:reference_weight="fieldProblems.reference_weight"
                      id="reference-weight"
                      v-model.number="form.reference_weight"
                      type="number"
                      min="0"
                      max="2"
                      step="any" /></div
                ></Teleport>
                <Teleport v-if="sourceSettings" :to="sourceSettings" :disabled="!compact">
                  <template v-for="spec in referenceRoles" :key="spec.role"
                    ><label :for="'reference-' + spec.role">{{ spec.label }}</label
                    ><select
                      v-field-error:[spec.key]="fieldProblems[spec.key]"
                      :id="'reference-' + spec.role"
                      v-model="form[spec.key]"
                      ><option value="">選擇元件</option
                      ><option
                        v-if="
                          form[spec.key] &&
                          !components?.components.some(
                            (r) => r.role === spec.role && r.name === form[spec.key],
                          )
                        "
                        :value="form[spec.key]"
                        >{{ form[spec.key] }}（清單未確認）</option
                      ><option
                        v-for="r in components?.components.filter((r) => r.role === spec.role)"
                        :key="r.name"
                        :value="r.name"
                        :disabled="!r.listed"
                        >{{ r.name }} · {{ r.version || '未知版本' }} · {{ r.family
                        }}{{ r.listed ? '' : '（已不在清單）' }}</option
                      ></select
                    ></template
                  >

                  <p class="footnote"
                    >0
                    為同流程無參考對照；權重增加可能帶入姿勢、服裝並降低提示詞遵循，沒有通用品質預設。</p
                  >
                  <div class="fields"
                    ><label for="reference-start"
                      >作用起始<input
                        v-field-error:reference_start="fieldProblems.reference_start"
                        id="reference-start"
                        v-model.number="form.reference_start"
                        type="number"
                        min="0"
                        max="1"
                        step="any" /></label
                    ><label for="reference-end"
                      >作用結束<input
                        v-field-error:reference_end="fieldProblems.reference_end"
                        id="reference-end"
                        v-model.number="form.reference_end"
                        type="number"
                        min="0"
                        max="1"
                        step="any" /></label
                  ></div>
                </Teleport>
                <details class="custom-size"
                  ><summary>自訂像素尺寸</summary
                  ><div class="fields"
                    ><label for="reference-width"
                      >寬度<input
                        v-field-error:width="fieldProblems.width"
                        id="reference-width"
                        v-model.number="form.width"
                        type="number"
                        min="64"
                        max="8192"
                        step="8" /></label
                    ><label for="reference-height"
                      >高度<input
                        v-field-error:height="fieldProblems.height"
                        id="reference-height"
                        v-model.number="form.height"
                        type="number"
                        min="64"
                        max="8192"
                        step="8" /></label></div
                ></details>
                <label for="reference-seed">Seed（精確整數）</label
                ><input
                  v-field-error:seed="fieldProblems.seed"
                  id="reference-seed"
                  v-model="form.seed"
                  inputmode="numeric"
                  pattern="[0-9]{1,20}"
                  maxlength="20"
                />
                <div class="fields"
                  ><label for="reference-steps"
                    >Steps<input
                      v-field-error:steps="fieldProblems.steps"
                      id="reference-steps"
                      v-model.number="form.steps"
                      type="number"
                      min="1"
                      max="150"
                      step="1" /></label
                  ><label for="reference-cfg"
                    >CFG<input
                      v-field-error:cfg="fieldProblems.cfg"
                      id="reference-cfg"
                      v-model.number="form.cfg"
                      type="number"
                      min="0"
                      max="30"
                      step="any" /></label
                ></div>
                <label for="reference-sampler">取樣器</label
                ><select
                  v-field-error:sampler_name="fieldProblems.sampler_name"
                  id="reference-sampler"
                  v-model="form.sampler_name"
                  ><option
                    v-if="!capabilities?.sampler_names.includes(form.sampler_name)"
                    :value="form.sampler_name"
                    >{{ form.sampler_name }}（未確認）</option
                  ><option v-for="name in capabilities?.sampler_names" :key="name" :value="name">{{
                    name
                  }}</option></select
                >
                <label for="reference-scheduler">Scheduler</label
                ><select
                  v-field-error:scheduler="fieldProblems.scheduler"
                  id="reference-scheduler"
                  v-model="form.scheduler"
                  ><option
                    v-if="!capabilities?.schedulers.includes(form.scheduler)"
                    :value="form.scheduler"
                    >{{ form.scheduler }}（未確認）</option
                  ><option v-for="name in capabilities?.schedulers" :key="name" :value="name">{{
                    name
                  }}</option></select
                >
                <p class="footnote"
                  >原引擎：{{
                    form.engine_url || '讀取中'
                  }}。需要參考模式、前處理及元件的專用格式，目前一般草稿、設定交換與比較方案均未開放。</p
                ></details
              >
            </fieldset></form
          ><StudioUtilityBar
            scope="風格參考的圖片、參考模式、元件、權重與起訖、模型、正負提示詞、尺寸、取樣、Seed、名稱與來源關聯"
            :locked="locked || !!specialized?.busy"
            @reset="resetForm" /><UnsavedChangesNotice :dirty="dirty" page-only /><details
            class="studio-tools"
            ><summary>草稿、來源與設定交換</summary>
            <SpecializedSettings
              ref="specialized"
              @create="createDraft"
              family="reference"
              :workflow-id="specializedId"
              :form="form"
              :disabled="locked"
              :experiment="experiment"
              :apply="applySpecialized"
              :saved="markSpecializedSaved"
              @detach="experiment = null"
              @gallery="emit('gallery', $event)" />
            <div class="toolbar"
              ><strong>SDXL 畫風／角色外觀參考</strong
              ><button class="secondary" :disabled="locked" @click="load(true)"
                >更新清單與引擎選項</button
              ><button class="secondary" @click="emit('assets')">管理參考素材 →</button
              ><button class="secondary" @click="emit('models')"
                >Checkpoint 版本與來源 →</button
              ></div
            >
            <details class="studio-validation"
              ><summary>相容性與流程限制</summary
              ><p class="footnote"
                >單張參考圖，兩種模式分開驗收。畫風模式使用 style transfer；角色外觀模式使用
                linear。相似外觀不代表身份鎖定，構圖與服裝也可能被帶入。首版不組合 LoRA。</p
              >
              <p class="footnote"
                >參考圖等比補白至 224 × 224，再由原引擎編碼；輸出尺寸獨立。單次一張、空
                latent、denoise
                1。表單僅在本次工作台切換時保留，提交後可從任務／作品載入完整原設定。</p
              ></details
            >
            <template v-if="origin"
              ><p v-for="warning in origin.warnings" :key="warning" class="footnote">{{
                warning
              }}</p
              ><ReferenceComponentsSnapshot :items="origin.component_metadata" /><ReferenceSnapshot
                :items="origin.reference_metadata" /><RuntimeSnapshot
                :item="origin.runtime_metadata" /><TemplateSnapshot :item="origin.template_context"
            /></template>
            <ReferenceComponents
              :library="components"
              :engine-url="form.engine_url"
              :disabled="locked"
              @busy="metadataBusy = $event"
              @updated="load()" />
            <AssetChoices
              :selected-ids="[form.image_asset_id || '', assetRequest?.id || '']"
              @items="assets = $event" /></details></div
        ><div class="studio-submit" id="studio-submit-reference"></div></div
      ><div class="studio-stage"
        ><StudioPreview
          :job="previewJob"
          @gallery="emit('gallery', $event)"
          title="風格參考"
          :width="form.width"
          :height="form.height" /><GenerationPanel
          preview-stage
          @preview="previewJob = $event"
          submit-target="#studio-submit-reference"
          :form="form"
          :experiment="experiment"
          :specialized-workflow-id="specializedId"
          :template-selection="sourceTemplate"
          workflow="reference"
          :blockers="preflightBlockers"
          :field-problems="fieldProblems"
          :blocked-reason="block"
          :disabled="busy || metadataBusy || !!pendingRestore"
          @busy="generationBusy = $event"
          @pending="generationPending = $event"
          @gallery="emit('gallery', $event)"
          @restore-job="restore('jobs', $event)" /></div
    ></div>
  </section>
</template>
<style scoped>
.toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 18px;
  font-size: 12px;
}
.reference-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 22px;
  align-items: start;
}
.editor fieldset {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.editor label {
  display: block;
  font-size: 12px;
  margin: 18px 0 8px;
}
.editor input,
.editor select,
.editor textarea {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.editor select,
.editor textarea {
  font: inherit;
  font-size: 13px;
  border: 1px solid var(--border-control);
  border-radius: 7px;
  padding: 12px;
  background: var(--surface-input);
  color: var(--text-primary);
}
.editor textarea {
  line-height: 1.8;
  resize: vertical;
}
.fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.fields input {
  margin-top: 8px;
}
.footnote {
  overflow-wrap: anywhere;
  line-height: 1.8;
}
.source-preview {
  margin: 18px 0;
}
.source-preview img {
  max-width: 100%;
  max-height: 260px;
  object-fit: contain;
}
.source-preview figcaption {
  font-size: 12px;
  line-height: 1.8;
}
@media (max-width: 1100px) {
  .reference-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 500px) {
  .fields {
    grid-template-columns: 1fr;
  }
}
</style>
