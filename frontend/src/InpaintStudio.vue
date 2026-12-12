<script setup lang="ts">
import NegativePrompt from './NegativePrompt.vue'
import CheckpointPicker from './CheckpointPicker.vue'
import SamplingDrawer from './SamplingDrawer.vue'
import UiIcon from './UiIcon.vue'
import StudioUtilityBar from './StudioUtilityBar.vue'
import {
  revealField,
  generationFieldProblems,
  vFieldError,
  type PreflightBlocker,
} from './generationPreflight'
import StudioPreview from './StudioPreview.vue'
import { provideResultStage } from './resultStage'
import type { Job as PreviewJob } from './jobEvents'
const display = useStudioPreferences()
const compact = computed(() => display.value.uiStyle === 'essential')
const quickFields = ref<HTMLElement>()
const sourceSettings = ref<HTMLElement>()
const previewJob = ref<PreviewJob | null>(null)
const stageView = ref('source')
provideResultStage(() => {
  stageView.value = 'result'
})
import { apiJson as api } from './apiClient'
import { createRequestScope } from './requestScope'
import { useUnsavedChanges } from './unsavedChanges'
import UnsavedChangesNotice from './UnsavedChangesNotice.vue'
import {
  nextTick,
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue'
import GenerationPanel from './GenerationPanel.vue'
import PromptConverter from './PromptConverter.vue'
import SpecializedSettings from './SpecializedSettings.vue'
import { specializedWorkflow, type SpecializedDocument } from './specializedSettings'
import type { ExperimentLoad } from './experimentSettings'
import AssetPicker from './AssetPicker.vue'
import { useStudioPreferences } from './studioPreferences'
import AssetChoices from './AssetChoices.vue'
import MaskEditor from './MaskEditor.vue'
import InpaintBlendPreview from './InpaintBlendPreview.vue'
import LoraControls from './LoraControls.vue'
import ReferenceSnapshot from './ReferenceSnapshot.vue'
import RuntimeSnapshot from './RuntimeSnapshot.vue'
import {
  type ReferenceAsset,
  type ReferenceSnapshot as ReferenceMetadata,
} from './referenceSettings'
import type { RuntimeMetadata } from './runtimeMetadata'
import {
  chooseMask,
  chooseSource,
  copyFeatherInpaint,
  featherProblem,
  inpaintProblem,
  newFeatherInpaint,
  type InpaintForm,
  type FeatherForm,
} from './inpaintSettings'
import { type ModelProfile, validateProfile } from './modelProfiles'
const props = defineProps<{
  assetRequest?: { id: string; token: number } | null
  restoreRequest?: { artworkId: string; token: number } | null
}>()
const emit = defineEmits<{ models: []; assets: []; gallery: [jobId: string] }>()
type Catalog = {
  engine_url: string
  models: { name: string; listed: boolean; version?: string; architecture?: string }[]
}
type Capabilities = {
  engine_url: string
  engine_matches: boolean
  available: boolean
  stale: boolean
  sampler_names: string[]
  schedulers: string[]
  sync_error: string | null
}
type Restoration = {
  settings: InpaintForm
  warnings: string[]
  reference_metadata?: ReferenceMetadata[] | null
  runtime_metadata?: RuntimeMetadata | null
  job_id?: string
  artwork_id?: string
}
const form = reactive(newFeatherInpaint()),
  catalog = ref<Catalog | null>(null),
  assets = ref<ReferenceAsset[]>([]),
  capabilities = ref<Capabilities | null>(null),
  profile = ref<ModelProfile | null>(null)
const busy = ref(false),
  error = ref(''),
  message = ref(''),
  loraBlock = ref(''),
  maskDirty = ref(false),
  maskBusy = ref(false),
  generationBusy = ref(false),
  generationPending = ref(false)
const maskEditorRevision = ref(0)
const origin = ref<Restoration | null>(null),
  pendingRestore = ref<Restoration | null>(null)
const baseline = ref(JSON.stringify(form)),
  dirty = computed(() => JSON.stringify(form) !== baseline.value || maskDirty.value)
useUnsavedChanges(dirty, maskBusy)
const source = computed(() => assets.value.find((a) => a.id === form.image_asset_id)),
  mask = computed(() => assets.value.find((a) => a.id === form.mask_asset_id))
const masks = computed(() =>
  assets.value.filter(
    (a) =>
      !a.archived &&
      a.image_available !== false &&
      a.id !== form.image_asset_id &&
      a.width === source.value?.width &&
      a.height === source.value?.height,
  ),
)
const locked = computed(
  () =>
    busy.value ||
    maskBusy.value ||
    generationBusy.value ||
    generationPending.value ||
    !!pendingRestore.value,
)
const experiment = ref<ExperimentLoad | null>(null)
const originalVersion = ref<string>()
const specializedId = computed(() => specializedWorkflow('inpaint', form, originalVersion.value))
function applySpecialized(value: SpecializedDocument, saved: boolean, selected?: ExperimentLoad) {
  const settings = {
    ...value.settings,
    feather_radius: 'feather_radius' in value.settings ? value.settings.feather_radius : 0,
  } as FeatherForm
  if (
    locked.value ||
    specializedWorkflow('inpaint', settings, value.workflow_id) !== value.workflow_id
  )
    return false
  if (dirty.value && !window.confirm('要取代目前未保存的設定嗎？')) return false
  restores.cancel()
  delete form.inpaint_model
  maskDirty.value = false
  ++maskEditorRevision.value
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
  delete form.inpaint_model
  maskDirty.value = false
  ++maskEditorRevision.value
  Object.assign(form, newFeatherInpaint(), {
    engine_url: catalog.value?.engine_url || form.engine_url,
  })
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
    url = form.engine_url,
    name = form.checkpoint
  busy.value = true
  error.value = ''
  catalog.value = null
  capabilities.value = null
  profile.value = null
  try {
    const results = await Promise.all([
      api<Catalog>('models', { signal: request.signal }),
      api<Capabilities>('engine/capabilities' + (sync ? '/sync' : ''), {
        method: sync ? 'POST' : 'GET',
        signal: request.signal,
      }),
    ])
    if (!request.isCurrent() || !alive) return
    catalog.value = results[0]
    capabilities.value = results[1]
    if (!form.engine_url) {
      form.engine_url = results[0].engine_url
      baseline.value = JSON.stringify(form)
    }
    if (form.engine_url !== url && url) return
    if (name && form.checkpoint === name) {
      const value = validateProfile(
        await api<ModelProfile>(
          'models/profile?' + new URLSearchParams({ engine_url: form.engine_url, name }),
          { signal: request.signal },
        ),
      )
      if (
        request.isCurrent() &&
        form.checkpoint === name &&
        form.engine_url === value.engine_url &&
        value.name === name
      )
        profile.value = value
    }
  } catch (e) {
    if (request.isCurrent() && !request.signal.aborted)
      error.value = e instanceof Error ? e.message : '讀取失敗'
  } finally {
    if (request.isCurrent()) {
      busy.value = false
    }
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
function selectInpaintModel(value: string) {
  if (locked.value) return
  if (value === 'fooocus-v2.6') {
    form.inpaint_model = value
    form.denoise = 1
  } else delete form.inpaint_model
  origin.value = null
}
const block = computed(() => {
  if (source.value?.image_available === false) return '原圖無法讀取，請重新選擇素材。'
  if (mask.value?.image_available === false) return '遮罩無法讀取，請重新選擇。'
  if (maskDirty.value) return '新遮罩尚未保存；請先保存或重新選擇已保存遮罩。'
  if (maskBusy.value || busy.value) return '正在更新輸入與引擎資料。'
  if (
    form.inpaint_model &&
    (form.checkpoint !== 'animagine-xl-4.0-opt.safetensors' ||
      form.denoise !== 1 ||
      form.loras.length)
  )
    return 'Fooocus 首版需固定 Animagine 4.0 Opt、denoise 1、不組合 LoRA。'
  if (loraBlock.value) return loraBlock.value
  const input = inpaintProblem(form, source.value, mask.value) || featherProblem(form)
  if (input) return input
  if (!form.checkpoint) return '請選擇 checkpoint。'
  if (catalog.value?.engine_url !== form.engine_url)
    return '原設定的引擎與目前設定不同，請連接原引擎再更新。'
  if (!catalog.value.models.some((m) => m.listed && m.name === form.checkpoint))
    return '模型清單未確認此 checkpoint，請到模型庫同步。'
  if (
    profile.value?.engine_url !== form.engine_url ||
    profile.value.name !== form.checkpoint ||
    !['sd1', 'sdxl'].includes(profile.value.architecture)
  )
    return '需明確登記 SD 1.x 或 SDXL 架構，請確認模型庫。'
  const c = capabilities.value
  if (c?.engine_url !== form.engine_url || !c.available || !c.engine_matches || c.stale)
    return '需更新原引擎的取樣選項；历史快照不能用於生成。'
  if (!c.sampler_names.includes(form.sampler_name) || !c.schedulers.includes(form.scheduler))
    return '目前取樣器或 scheduler 未在原引擎選項內，請手動調整。'
  return ''
})
let appliedAssetToken = 0
watch(
  [() => props.assetRequest, assets, locked],
  ([request, items, blocked]) => {
    if (
      !request ||
      blocked ||
      appliedAssetToken === request.token ||
      !items.some((item) => item.id === request.id && !item.archived)
    )
      return
    appliedAssetToken = request.token
    if (form.image_asset_id !== request.id) {
      if (dirty.value && !window.confirm('更換原圖會清除目前遮罩，其他設定保留，確定套用？')) return
      chooseSource(form, request.id)
      origin.value = null
    }
    stageView.value = 'source'
  },
  { flush: 'post' },
)
function selectSource(event: Event) {
  const input = event.target as HTMLSelectElement
  const id = input.value || null
  input.value = form.image_asset_id ?? ''
  changeSource(id)
}
function changeSource(id: string | null) {
  if (locked.value || form.image_asset_id === id) return false
  if (maskDirty.value && !window.confirm('更換原圖會清除尚未保存的遮罩，確定更換？')) return
  chooseSource(form, id)
  origin.value = null
  return true
}
const blend = ref<HTMLDetailsElement>()
async function openMask(preview: boolean) {
  stageView.value = 'source'
  await nextTick()
  if (preview) revealField(blend.value?.querySelector('summary'))
  else revealField(document.getElementById('mask-brush'))
}
function selectMask(event: Event) {
  const input = event.target as HTMLSelectElement
  const id = input.value || null
  input.value = form.mask_asset_id ?? ''
  if (locked.value) return
  if (maskDirty.value && !window.confirm('載入已保存遮罩會取代目前繪製內容，確定載入？')) return
  chooseMask(form, id)
}
function savedMask(value: ReferenceAsset) {
  assets.value = [value, ...assets.value.filter((a) => a.id !== value.id)]
  chooseMask(form, value.id)
}
function apply(value: Restoration) {
  if (generationBusy.value || generationPending.value || maskBusy.value) return
  const copied = copyFeatherInpaint(value.settings)
  restores.cancel()
  originalVersion.value = undefined
  experiment.value = null
  delete form.inpaint_model
  Object.assign(form, copied)
  origin.value = value
  pendingRestore.value = null
  maskDirty.value = false
  baseline.value = ''
  message.value = '完整原圖、遮罩與設定已載入。請手動確認，再生成新任務。'
  void load()
}
async function restore(kind: 'jobs' | 'artworks', id: string, token?: number) {
  if (generationBusy.value || generationPending.value || maskBusy.value || !alive) {
    error.value = '請先完成或恢復目前提交，再載入設定。'
    return
  }
  const request = restores.begin()
  error.value = ''
  try {
    const value = await api<Restoration>(kind + '/' + id + '/creation-settings', {
      signal: request.signal,
    })
    if (
      !request.isCurrent() ||
      (token !== undefined && props.restoreRequest?.token !== token) ||
      !alive
    )
      return
    if ((kind === 'jobs' ? value.job_id : value.artwork_id) !== id)
      throw new Error('回傳的來源 ID 不同，未載入。')
    copyFeatherInpaint(value.settings)
    if (dirty.value) pendingRestore.value = value
    else apply(value)
  } catch (e) {
    if (request.isCurrent() && !request.signal.aborted)
      error.value = e instanceof Error ? e.message : '還原失敗'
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
  if (mounted) void load()
})
onDeactivated(() => {
  loads.cancel()
  restores.cancel()
  busy.value = false
})
onBeforeUnmount(() => {
  alive = false
  loads.dispose()
  restores.dispose()
})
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
function pickSource(asset: ReferenceAsset | null) {
  if (locked.value) return
  if (!changeSource(asset?.id ?? null)) return
  stageView.value = 'source'
  if (asset) assets.value = [asset, ...assets.value.filter((item) => item.id !== asset.id)]
}
</script>
<template>
  <section aria-label="局部編輯工作台">
    <div class="studio-workbench"
      ><div class="studio-settings"
        ><div class="studio-fields-scroll">
          <p v-if="error" class="notice warning" role="alert">{{ error }}</p>
          <p v-if="message" class="notice" role="status">{{ message }}</p>
          <div v-if="pendingRestore" class="notice warning"
            ><p>載入將取代目前表單及尚未保存的遮罩。</p
            ><button class="secondary" @click="pendingRestore = null">繼續編輯</button
            ><button
              class="secondary"
              :disabled="generationBusy || generationPending || maskBusy"
              @click="apply(pendingRestore)"
              >捨棄變更並載入</button
            ></div
          ><form class="panel editor" @submit.prevent
            ><fieldset :disabled="locked">
              <AssetPicker
                v-if="compact"
                input-id="inpaint-source"
                label="選擇修補原圖"
                :current="form.image_asset_id"
                :selected="source"
                :field-error="fieldProblems.image_asset_id"
                @select="pickSource"
                @manage="emit('assets')"
              />
              <div v-else
                ><label for="inpaint-source" class="studio-field-label"
                  ><UiIcon name="assets" :size="15" />原圖與遮罩</label
                ><select
                  v-field-error:image_asset_id="fieldProblems.image_asset_id"
                  id="inpaint-source"
                  :value="form.image_asset_id ?? ''"
                  @change="selectSource"
                  ><option value="">選擇原圖素材</option
                  ><option v-if="form.image_asset_id && !source" :value="form.image_asset_id"
                    >原素材不存在（{{ form.image_asset_id }}）</option
                  ><option
                    v-for="asset in assets.filter(
                      (a) => !a.archived || a.id === form.image_asset_id,
                    )"
                    :key="asset.id"
                    :value="asset.id"
                    :disabled="asset.archived"
                    >{{ asset.title }} · {{ asset.width }} × {{ asset.height
                    }}{{ asset.archived ? '（已封存）' : '' }}</option
                  ></select
                ></div
              >
              <div v-if="compact" class="source-actions mask-actions">
                <img
                  v-if="mask && mask.image_available !== false && !maskDirty"
                  :src="'/api/assets/' + mask.id + '/image?thumbnail=true'"
                  :alt="'遮罩縮圖 ' + mask.title"
                />
                <span class="mask-status" role="status">{{
                  maskDirty
                    ? '遮罩有未保存筆畫'
                    : mask
                      ? mask.image_available === false
                        ? '遮罩無法讀取'
                        : '已選遮罩'
                      : '尚未選取遮罩'
                }}</span>
                <button class="secondary" type="button" @click="openMask(false)">編輯遮罩</button>
                <button type="button" class="secondary" @click="openMask(true)">查看合成</button>
              </div>
              <div ref="quickFields" v-show="compact" class="source-fields mask-fields"></div>
              <details v-show="compact" class="source-settings">
                <summary
                  ><UiIcon name="sliders" :size="16" />局部修補設定<small>{{
                    form.inpaint_model
                      ? 'Fooocus v3'
                      : '一般修補 · 外擴 ' + form.grow_mask_by + ' px'
                  }}</small></summary
                >
                <div ref="sourceSettings"></div>
              </details>
              <PromptConverter
                editor-id="inpaint-prompt"
                :current-prompt="form.prompt"
                :context-key="
                  JSON.stringify([
                    form.engine_url,
                    form.checkpoint,
                    form.image_asset_id,
                    form.inpaint_model,
                    form.mask_asset_id,
                    form.loras,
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
                  id="inpaint-prompt"
                  v-model="form.prompt"
                  maxlength="20000"
                  rows="5"
                  placeholder="描述編輯範圍內的新物件、動作或場景"
                />
              </PromptConverter>
              <CheckpointPicker
                :field-error="fieldProblems.checkpoint"
                input-id="inpaint-checkpoint"
                :current="form.checkpoint"
                :engine-url="form.engine_url"
                :models="catalog?.engine_url === form.engine_url ? catalog.models : []"
                require-registered
                :required-model="
                  form.inpaint_model ? 'animagine-xl-4.0-opt.safetensors' : undefined
                "
                @select="form.checkpoint = $event"
                ><select
                  v-field-error:checkpoint="fieldProblems.checkpoint"
                  id="inpaint-checkpoint"
                  v-model="form.checkpoint"
                  ><option value="">選擇模型</option
                  ><option
                    v-if="
                      form.checkpoint && !catalog?.models.some((m) => m.name === form.checkpoint)
                    "
                    :value="form.checkpoint"
                    >{{ form.checkpoint }}（清單未確認）</option
                  ><option
                    v-for="model in catalog?.models"
                    :key="model.name"
                    :value="model.name"
                    :disabled="
                      !model.listed || ['flux', 'sd3', 'other'].includes(model.architecture || '')
                    "
                    >{{ model.name
                    }}{{
                      !model.listed
                        ? '（已不在清單）'
                        : ['flux', 'sd3', 'other'].includes(model.architecture || '')
                          ? '（此流程不支援）'
                          : ''
                    }}</option
                  ></select
                ></CheckpointPicker
              >
              <NegativePrompt
                input-id="inpaint-negative"
                v-model="form.negative_prompt"
                :error="fieldProblems.negative_prompt"
              />
              <p class="size-summary"
                >輸出尺寸：{{ form.width }} × {{ form.height }} 像素（可在進階設定調整）</p
              ><LoraControls
                v-model="form.loras"
                :engine-url="form.engine_url"
                :checkpoint="form.checkpoint"
                @blocked="loraBlock = $event"
              />
              <SamplingDrawer
                :settings="form"
                :capabilities="capabilities"
                :refreshing="busy"
                @refresh="load(true)"
                v-model:seed="form.seed"
                @apply="Object.assign(form, $event)"
              />
              <details class="studio-advanced"
                ><summary>進階設定</summary><h2>原圖與生成設定</h2
                ><label for="inpaint-title">名稱</label
                ><input
                  v-field-error:title="fieldProblems.title"
                  id="inpaint-title"
                  v-model="form.title"
                  required
                  maxlength="100"
                />

                <Teleport v-if="quickFields" :to="quickFields" :disabled="!compact"
                  ><div class="source-field mask-select"
                    ><label for="inpaint-mask">已保存遮罩</label
                    ><select
                      v-field-error:mask_asset_id="fieldProblems.mask_asset_id"
                      id="inpaint-mask"
                      :value="form.mask_asset_id ?? ''"
                      @change="selectMask"
                      ><option value="">繪製新遮罩或選擇素材</option
                      ><option
                        v-if="form.mask_asset_id && !masks.some((m) => m.id === form.mask_asset_id)"
                        :value="form.mask_asset_id"
                        >原遮罩目前不可用（{{ form.mask_asset_id }}）</option
                      ><option v-for="asset in masks" :key="asset.id" :value="asset.id"
                        >{{ asset.title }} · {{ asset.width }} × {{ asset.height }}</option
                      ></select
                    ></div
                  ></Teleport
                >

                <Teleport v-if="sourceSettings" :to="sourceSettings" :disabled="!compact">
                  <label for="inpaint-model">修補模型</label
                  ><select
                    id="inpaint-model"
                    :value="form.inpaint_model ?? 'general'"
                    @change="selectInpaintModel(($event.target as HTMLSelectElement).value)"
                    ><option value="general">一般 checkpoint＋內側羽化 v2</option
                    ><option value="fooocus-v2.6">Fooocus SDXL 專用修補 v3</option></select
                  ><p class="footnote"
                    >Fooocus 為實驗選項，本次有限比較未優於一般修補。首版只支援固定 Animagine 4.0
                    Opt，需額外 head／patch 與節點；denoise 1，不組合
                    LoRA。切換不會生成或替換基底。</p
                  >
                </Teleport>
                <details class="custom-size"
                  ><summary>自訂像素尺寸</summary
                  ><div class="fields"
                    ><label for="inpaint-width"
                      >寬度<input
                        v-field-error:width="fieldProblems.width"
                        id="inpaint-width"
                        v-model.number="form.width"
                        type="number"
                        min="64"
                        max="8192"
                        step="8" /></label
                    ><label for="inpaint-height"
                      >高度<input
                        v-field-error:height="fieldProblems.height"
                        id="inpaint-height"
                        v-model.number="form.height"
                        type="number"
                        min="64"
                        max="8192"
                        step="8" /></label></div
                ></details>
                <Teleport v-if="sourceSettings" :to="sourceSettings" :disabled="!compact">
                  <label for="inpaint-resize">原圖與遮罩縮放</label
                  ><select
                    v-field-error:reference_resize="fieldProblems.reference_resize"
                    id="inpaint-resize"
                    v-model="form.reference_resize"
                    ><option value="fit">等比縮放；原圖補白、遮罩補黑</option
                    ><option value="stretch">拉伸至輸出尺寸</option></select
                  >
                </Teleport>
                <label for="inpaint-seed">Seed（精確整數）</label
                ><input
                  v-field-error:seed="fieldProblems.seed"
                  id="inpaint-seed"
                  v-model="form.seed"
                  inputmode="numeric"
                  maxlength="20"
                  pattern="[0-9]{1,20}"
                />
                <div class="fields"
                  ><label for="inpaint-steps"
                    >Steps<input
                      v-field-error:steps="fieldProblems.steps"
                      id="inpaint-steps"
                      v-model.number="form.steps"
                      type="number"
                      min="1"
                      max="150"
                      step="1" /></label
                  ><label for="inpaint-cfg"
                    >CFG<input
                      v-field-error:cfg="fieldProblems.cfg"
                      id="inpaint-cfg"
                      v-model.number="form.cfg"
                      type="number"
                      min="0"
                      max="30"
                      step="any" /></label
                ></div>
                <label for="inpaint-sampler">取樣器</label
                ><select
                  v-field-error:sampler_name="fieldProblems.sampler_name"
                  id="inpaint-sampler"
                  v-model="form.sampler_name"
                  ><option
                    v-if="!capabilities?.sampler_names.includes(form.sampler_name)"
                    :value="form.sampler_name"
                    >{{ form.sampler_name }}（未確認）</option
                  ><option v-for="name in capabilities?.sampler_names" :key="name" :value="name">{{
                    name
                  }}</option></select
                >
                <label for="inpaint-scheduler">Scheduler</label
                ><select
                  v-field-error:scheduler="fieldProblems.scheduler"
                  id="inpaint-scheduler"
                  v-model="form.scheduler"
                  ><option
                    v-if="!capabilities?.schedulers.includes(form.scheduler)"
                    :value="form.scheduler"
                    >{{ form.scheduler }}（未確認）</option
                  ><option v-for="name in capabilities?.schedulers" :key="name" :value="name">{{
                    name
                  }}</option></select
                >
                <Teleport v-if="sourceSettings" :to="sourceSettings" :disabled="!compact">
                  <div class="fields"
                    ><label for="inpaint-denoise"
                      >改動幅度<input
                        v-field-error:denoise="fieldProblems.denoise"
                        id="inpaint-denoise"
                        :disabled="!!form.inpaint_model"
                        v-model.number="form.denoise"
                        type="number"
                        min="0"
                        max="1"
                        step="any" /></label
                    ><label for="inpaint-grow"
                      >遮罩擴張（px）<input
                        v-field-error:grow_mask_by="fieldProblems.grow_mask_by"
                        id="inpaint-grow"
                        v-model.number="form.grow_mask_by"
                        type="number"
                        min="0"
                        max="64"
                        step="1" /></label
                  ></div>
                </Teleport>
                <Teleport v-if="quickFields" :to="quickFields" :disabled="!compact"
                  ><div v-if="compact" class="source-field"
                    ><label for="feather-range">羽化（px）</label>
                    <input
                      id="feather-range"
                      class="source-slider"
                      type="range"
                      min="0"
                      max="64"
                      step="1"
                      v-model.number="form.feather_radius"
                  /></div>
                  <div class="source-field"
                    ><label for="inpaint-feather"
                      >內側羽化半徑（輸出像素）<input
                        v-field-error:feather_radius="fieldProblems.feather_radius"
                        id="inpaint-feather"
                        v-model.number="form.feather_radius"
                        type="number"
                        min="0"
                        max="64"
                        step="1" /></label></div
                ></Teleport>
                <p class="footnote"
                  >透明遮罩先合成白底，灰階 128
                  以上為編輯範圍。擴張供二值遮罩去噪使用；羽化只改最後灰階合成，原黑色範圍不擴散。0
                  保留二值行為；過大可能讓細小白色區域消失，不保證接縫改善。</p
                >
              </details>
            </fieldset></form
          ><StudioUtilityBar
            scope="局部修補的原圖、遮罩選取與未存筆畫、修補模式、外擴、羽化、強度、縮放、LoRA、模型、正負提示詞、尺寸、取樣、Seed、名稱與來源關聯"
            :locked="locked || !!specialized?.busy"
            @reset="resetForm" /><UnsavedChangesNotice
            :dirty="dirty"
            :saving="maskBusy"
            page-only /><details class="studio-tools"
            ><summary>草稿、來源與設定交換</summary>
            <SpecializedSettings
              ref="specialized"
              @create="createDraft"
              family="inpaint"
              :workflow-id="specializedId"
              :form="form"
              :disabled="locked || maskDirty"
              :experiment="experiment"
              :apply="applySpecialized"
              :saved="markSpecializedSaved"
              @detach="experiment = null"
              @gallery="emit('gallery', $event)" />
            <div class="toolbar"
              ><strong>Checkpoint 局部編輯</strong
              ><button class="secondary" :disabled="locked" @click="load(true)"
                >更新清單與引擎選項</button
              ><button class="secondary" @click="emit('assets')">管理原圖／遮罩素材 →</button
              ><button class="secondary" @click="emit('models')">模型版本與來源 →</button></div
            >
            <details class="studio-validation"
              ><summary>相容性與流程限制</summary
              ><p class="footnote"
                >表單在工作台切換時保留；重新整理會清除未提交的表單。保存遮罩會寫入素材庫，生成後可從任務或作品載入完整原設定。請保存遮罩後使用專用草稿與比較工具。新建局部修補預設使用
                v2。</p
              >
              <p class="footnote"
                >原引擎 {{ form.engine_url || '讀取中' }} · 模型版本
                {{
                  catalog?.engine_url === form.engine_url
                    ? catalog.models.find((m) => m.name === form.checkpoint)?.version || '未知'
                    : '未知'
                }}。一般 checkpoint 的修補品質依模型與遮罩而異。</p
              ></details
            >
            <template v-if="origin"
              ><p v-for="warning in origin.warnings" :key="warning" class="footnote">{{
                warning
              }}</p
              ><ReferenceSnapshot :items="origin.reference_metadata" /><RuntimeSnapshot
                :item="origin.runtime_metadata"
            /></template>
            <AssetChoices
              :selected-ids="
                [form.image_asset_id, form.mask_asset_id, assetRequest?.id].filter(
                  (v): v is string => !!v,
                )
              "
              @items="assets = $event" /></details></div
        ><div class="studio-submit" id="studio-submit-inpaint"></div></div
      ><div class="studio-stage inpaint-stage"
        ><div class="stage-view-switch" role="group" aria-label="舞台內容"
          ><button
            class="secondary"
            :aria-pressed="stageView === 'source'"
            @click="stageView = 'source'"
            >遮罩編輯</button
          ><button
            class="secondary"
            :aria-pressed="stageView === 'result'"
            @click="stageView = 'result'"
            >生成結果</button
          ></div
        ><StudioPreview
          v-if="stageView === 'result'"
          :job="previewJob"
          :width="form.width"
          :height="form.height"
          title="局部修補"
          @gallery="emit('gallery', $event)" /><MaskEditor
          :key="maskEditorRevision"
          v-show="stageView === 'source'"
          v-model:feather="form.feather_radius"
          :source="source"
          :mask="mask"
          :disabled="busy || generationBusy || generationPending || !!pendingRestore"
          @saved="savedMask"
          @dirty="maskDirty = $event"
          @busy="maskBusy = $event" />
        <details ref="blend" class="stage-supplement" v-show="stageView === 'source'"
          ><summary>合成遮罩預覽（CPU）</summary
          ><InpaintBlendPreview
            :form="form"
            :blocked="
              maskDirty
                ? '新遮罩尚未保存。'
                : inpaintProblem(form, source, mask) || featherProblem(form)
            "
            :disabled="locked" /></details
        ><GenerationPanel
          preview-stage
          @preview="previewJob = $event"
          submit-target="#studio-submit-inpaint"
          :form="form"
          :experiment="experiment"
          :specialized-workflow-id="specializedId"
          workflow="inpaint"
          :blockers="preflightBlockers"
          :field-problems="fieldProblems"
          :blocked-reason="block"
          :disabled="busy || maskBusy || !!pendingRestore"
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
.inpaint-grid {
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
  box-sizing: border-box;
  min-width: 0;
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
  line-height: 1.7;
}
@media (max-width: 1100px) {
  .inpaint-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 500px) {
  .fields {
    grid-template-columns: 1fr;
  }
}
</style>
