<script setup lang="ts">
import PromptConverter from './PromptConverter.vue'
import StudioArchitecture from './StudioArchitecture.vue'

import SamplingDrawer from './SamplingDrawer.vue'
import UiIcon from './UiIcon.vue'
import DraftShortcuts from './DraftShortcuts.vue'
import StudioUtilityBar from './StudioUtilityBar.vue'
import { generationFieldProblems, vFieldError, type PreflightBlocker } from './generationPreflight'
import StudioPreview from './StudioPreview.vue'
import { provideResultStage } from './resultStage'
import type { Job as PreviewJob } from './jobEvents'
provideResultStage()
const display = useStudioPreferences()
const compact = computed(() => display.value.uiStyle === 'essential')
const quickFields = ref<HTMLElement>()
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
import { fluxProblem, fluxRoles, newFlux, type FluxCatalog } from './fluxSettings'
import {
  fluxImageId,
  fluxLoraId,
  type FluxExtensionForm,
  type FluxExtensionRestoration,
} from './fluxExtensions'
import type { ReferenceAsset } from './referenceSettings'
import UnsavedChangesNotice from './UnsavedChangesNotice.vue'
import AssetPicker from './AssetPicker.vue'
import { useStudioPreferences } from './studioPreferences'
import AssetChoices from './AssetChoices.vue'
import GenerationPanel from './GenerationPanel.vue'
import ComponentSnapshot from './ComponentSnapshot.vue'
import LoraSnapshot from './LoraSnapshot.vue'
import ReferenceSnapshot from './ReferenceSnapshot.vue'
import RuntimeSnapshot from './RuntimeSnapshot.vue'

type Restoration = FluxExtensionRestoration
type Draft = FluxExtensionForm & { id: string; revision: number }
type Profile = {
  ids: string[]
  lora: { filename: string; sha256: string; version: string }
  components: Record<string, string>
}
const props = defineProps<{
  imageRequest?: number
  assetRequest?: { id: string; token: number } | null
  restoration?: Restoration | null
  trackTasks?: boolean
}>()
const emit = defineEmits<{
  gallery: [id: string]
  models: []
  assets: []
  purpose: [image: boolean]
}>()
const defaultBase = () => ({
  ...newFlux(),
  title: 'FLUX 附加流程',
  width: 512,
  height: 512,
  steps: 4,
  weight_dtype: 'fp8_e4m3fn' as const,
  encoder_device: 'cpu' as const,
})
const base = reactive(defaultBase())
const kind = ref<'lora' | 'image'>('lora'),
  strength = ref(0.7),
  loraName = ref('flux-schnell-pvc-style.safetensors')
const imageId = ref(''),
  denoise = ref(0.6),
  resize = ref<'fit' | 'stretch'>('fit')
const assets = ref<ReferenceAsset[]>([]),
  profile = ref<Profile | null>(null),
  engine = ref('')
const drafts = ref<Draft[]>([]),
  draftId = ref<string | null>(null),
  revision = ref<number | null>(null)
const form = computed<FluxExtensionForm>(() =>
  kind.value === 'lora'
    ? { ...base, workflow_id: fluxLoraId, lora_name: loraName.value, lora_strength: strength.value }
    : {
        ...base,
        workflow_id: fluxImageId,
        image_asset_id: imageId.value,
        denoise: denoise.value,
        reference_resize: resize.value,
      },
)
const saved = ref(JSON.stringify(form.value)),
  dirty = computed(() => JSON.stringify(form.value) !== saved.value)
const busy = ref(false),
  loading = ref(false),
  generationBusy = ref(false),
  generationPending = ref(false)
const error = ref(''),
  message = ref(''),
  origin = ref<Restoration | null>(null),
  candidate = ref<Draft | Restoration | null>(null)
const locked = computed(
  () => busy.value || loading.value || generationBusy.value || generationPending.value,
)
function captureEditor() {
  return {
    base: { ...base },
    draftId: draftId.value,
    revision: revision.value,
    saved: saved.value,
    dirty: dirty.value,
    origin: origin.value,
  }
}
const other = ref<ReturnType<typeof captureEditor>>()
useUnsavedChanges(
  computed(() => dirty.value || !!other.value?.dirty),
  busy,
)
function switchKind(next: 'lora' | 'image') {
  if (kind.value === next) return
  if (!base.engine_url && !other.value && !dirty.value) {
    kind.value = next
    saved.value = JSON.stringify(form.value)
    return
  }
  const previous = other.value
  other.value = captureEditor()
  if (previous) Object.assign(base, previous.base)
  kind.value = next
  draftId.value = previous?.draftId ?? null
  revision.value = previous?.revision ?? null
  saved.value = previous?.saved ?? (other.value.dirty ? '' : JSON.stringify(form.value))
  origin.value = previous?.origin ?? null
  message.value = error.value = ''
}
function resetForm() {
  if (locked.value || candidate.value) return
  restores.cancel()
  Object.assign(base, defaultBase(), { engine_url: engine.value })
  for (const role of fluxRoles) base[role.key] = profile.value?.components[role.key] || ''
  if (kind.value === 'image') {
    imageId.value = ''
    denoise.value = 0.6
    resize.value = 'fit'
  } else {
    strength.value = 0.7
    loraName.value = profile.value?.lora.filename || 'flux-schnell-pvc-style.safetensors'
  }
  draftId.value = null
  revision.value = null
  origin.value = null
  saved.value = JSON.stringify(form.value)
  error.value = ''
  message.value = '已還原目前附加流程的設定。'
}
function newDraft() {
  if (!dirty.value || window.confirm('新建草稿會取代目前未保存的設定，確定繼續？')) resetForm()
}
const inventory = ref<FluxCatalog>()
const problem = computed(() => {
  const general = fluxProblem(base)
  if (general) return general
  if (
    base.width !== 512 ||
    base.height !== 512 ||
    base.steps !== 4 ||
    base.weight_dtype !== 'fp8_e4m3fn' ||
    base.encoder_device !== 'cpu'
  )
    return '此附加設定不在固定 512 FP8／CPU 驗收範圍，未改寫或提交。'
  if (!profile.value) return '請先讀取 FLUX 附加流程能力。'
  if (base.engine_url !== engine.value) return '目前引擎與原設定不同；請確認原引擎後再生成。'
  if (kind.value === 'lora') {
    if (loraName.value !== profile.value.lora.filename) return '未知 LoRA 組合保持停用。'
    if (!Number.isFinite(strength.value) || strength.value < 0 || strength.value > 1)
      return 'LoRA 強度需介於 0 與 1。'
  } else {
    if (inventory.value && inventory.value.engine_url === base.engine_url) {
      const missing = fluxRoles.filter(
        (role) =>
          !inventory.value?.groups[role.category]?.some(
            (entry) => entry.listed && entry.name === base[role.key],
          ),
      )
      if (missing.length)
        return '請同步或補齊 FLUX 元件：' + missing.map((role) => role.label).join('、')
    }
    if (
      !assets.value.some(
        (item) => item.id === imageId.value && !item.archived && item.image_available !== false,
      )
    )
      return '請選擇可用的原圖素材。'
    if (!Number.isFinite(denoise.value) || denoise.value < 0.05 || denoise.value >= 1)
      return '重繪強度需為 0.05 以上且小於 1。'
  }
  return ''
})
const scope = createRequestScope(),
  restores = createRequestScope()
let mounted = false
async function load(sync = false) {
  const request = scope.begin()
  loading.value = true
  error.value = ''
  try {
    const current = await api<{ comfy_url: string }>('settings', { signal: request.signal })
    if (sync) {
      const components = await api<{ sync_error: string | null }>('flux/components/sync', {
        method: 'POST',
        body: JSON.stringify({ engine_url: current.comfy_url }),
        headers: { 'Content-Type': 'application/json' },
        signal: request.signal,
      })
      if (components.sync_error) throw new Error(components.sync_error)
      const loraCatalog = await api<{ sync_error: string | null }>('loras/sync', {
        method: 'POST',
        body: JSON.stringify({ engine_url: current.comfy_url }),
        headers: { 'Content-Type': 'application/json' },
        signal: request.signal,
      })
      if (loraCatalog.sync_error) throw new Error(loraCatalog.sync_error)
    }
    const [description, records, latest, components] = await Promise.all([
      api<Profile>('flux/extensions/workflow', { signal: request.signal }),
      api<Draft[]>('flux/extensions/drafts', { signal: request.signal }),
      api<{ comfy_url: string }>('settings', { signal: request.signal }),
      api<FluxCatalog>('flux/components', { signal: request.signal }).catch(() => undefined),
    ])
    if (!request.isCurrent()) return
    if (
      latest.comfy_url !== current.comfy_url ||
      !description.ids.includes(fluxLoraId) ||
      !description.ids.includes(fluxImageId)
    )
      throw new Error('引擎或 FLUX 附加流程版本已變更，請重讀。')
    inventory.value = components
    profile.value = description
    drafts.value = records
    engine.value = current.comfy_url
    if (!base.engine_url) {
      base.engine_url = engine.value
      for (const role of fluxRoles) base[role.key] = description.components[role.key] || ''
      saved.value = JSON.stringify(form.value)
    }
  } catch (e) {
    if (request.isCurrent()) error.value = e instanceof Error ? e.message : '附加流程讀取失敗'
  } finally {
    if (request.isCurrent()) loading.value = false
  }
}
function apply(value: Draft | Restoration) {
  const settings = 'settings' in value ? value.settings : value
  switchKind(settings.workflow_id === fluxLoraId ? 'lora' : 'image')
  for (const key of Object.keys(newFlux()) as (keyof typeof base)[]) {
    if (key !== 'workflow_id') Object.assign(base, { [key]: settings[key] })
  }
  if ('lora_name' in settings) {
    loraName.value = settings.lora_name
    strength.value = settings.lora_strength
  } else {
    imageId.value = settings.image_asset_id
    denoise.value = settings.denoise
    resize.value = settings.reference_resize
  }
  draftId.value = 'id' in value ? value.id : null
  revision.value = 'revision' in value ? value.revision : null
  origin.value = 'settings' in value ? value : null
  candidate.value = null
  saved.value = 'settings' in value ? '' : JSON.stringify(form.value)
  message.value = '完整附加設定已載入；尚未提交生成。'
}
function choose(value: Draft | Restoration) {
  const target = 'settings' in value ? value.settings : value
  if (dirty.value || (target.workflow_id !== form.value.workflow_id && other.value?.dirty))
    candidate.value = value
  else apply(value)
}
async function restoreJob(id: string) {
  const request = restores.begin()
  error.value = ''
  try {
    const value = await api<Restoration>('flux/jobs/' + id + '/creation-settings', {
      signal: request.signal,
    })
    if (request.isCurrent()) choose(value)
  } catch (e) {
    if (request.isCurrent()) error.value = e instanceof Error ? e.message : '設定讀取失敗'
  }
}
async function save(asNew = false) {
  if (locked.value || problem.value) return
  busy.value = true
  error.value = ''
  try {
    const existing = !asNew && draftId.value
    const record = await api<Draft>(
      'flux/extensions/drafts' + (existing ? '/' + draftId.value : ''),
      {
        method: existing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form.value, ...(existing ? { revision: revision.value } : {}) }),
      },
    )
    draftId.value = record.id
    revision.value = record.revision
    saved.value = JSON.stringify(form.value)
    drafts.value = [record, ...drafts.value.filter((item) => item.id !== record.id)]
    message.value = '附加流程草稿已完整保存；未生成。'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失敗'
  } finally {
    busy.value = false
  }
}
async function download() {
  if (locked.value || problem.value) return
  busy.value = true
  error.value = ''
  try {
    const value = await api<{ workflow_json: string }>('flux/extensions/workflow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form.value),
    })
    if (typeof value.workflow_json !== 'string') throw new Error('原始 JSON 不完整，未匯出。')
    const url = URL.createObjectURL(new Blob([value.workflow_json], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = form.value.workflow_id + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    message.value = '原始工作流程已匯出；圖片不包含於 JSON，預覽路徑不會自動上傳。'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '匯出失敗'
  } finally {
    busy.value = false
  }
}
watch(
  () => props.restoration,
  (value) => {
    if (value) choose(value)
  },
  { immediate: true },
)
watch(kind, (value) => emit('purpose', value === 'image'), { immediate: true })
onMounted(async () => {
  await load()
  mounted = true
})
onActivated(() => {
  if (mounted) void load()
})
onDeactivated(() => {
  scope.cancel()
  restores.cancel()
  loading.value = false
})
onBeforeUnmount(() => {
  scope.dispose()
  restores.dispose()
})
watch(
  () => props.imageRequest,
  (value) => {
    if (value !== undefined) switchKind('image')
  },
  { immediate: true },
)
let appliedAssetToken = 0
watch(
  [() => props.assetRequest, locked, engine],
  ([request, blocked, current]) => {
    if (!request || !current || blocked || appliedAssetToken === request.token) return
    appliedAssetToken = request.token
    if (
      (dirty.value || (kind.value !== 'image' && other.value?.dirty)) &&
      !window.confirm('帶入素材會切換到 FLUX VAE 圖生圖並更換原圖，其他參數保留，確定套用？')
    )
      return
    switchKind('image')
    imageId.value = request.id
    origin.value = null
  },
  { flush: 'post' },
)
const fieldProblems = computed(() => generationFieldProblems(form.value))
const preflightBlockers = computed(() => {
  const issues: PreflightBlocker[] = []
  if (engine.value !== base.engine_url || !base.engine_url)
    issues.push({ message: '原引擎與目前設定不同，請確認原引擎。', action: 'settings' })
  if (!profile.value)
    issues.push({ message: '尚未取得 FLUX 附加流程能力，請確認元件與流程。', action: 'models' })
  if (problem.value && !issues.some((item) => item.message === problem.value))
    issues.push({ message: problem.value })
  return issues
})
function pickSource(asset: ReferenceAsset | null) {
  if (locked.value) return
  imageId.value = asset?.id ?? ''
  origin.value = null
  if (asset) assets.value = [asset, ...assets.value.filter((item) => item.id !== asset.id)]
}
</script>

<template>
  <section aria-label="FLUX LoRA 與圖生圖工作台">
    <div class="studio-workbench"
      ><div class="studio-settings"
        ><div class="studio-fields-scroll">
          <div v-if="candidate" class="notice warning" role="alert"
            ><p>載入會取代未保存的附加流程設定。</p
            ><button class="secondary" @click="candidate = null">繼續編輯附加流程</button
            ><button class="secondary" @click="apply(candidate)"
              >捨棄變更並載入附加流程</button
            ></div
          >
          <p v-if="error" class="notice warning" role="alert">{{ error }}</p>
          <p v-if="message" class="notice" role="status">{{ message }}</p
          ><form
            class="panel extension-editor"
            aria-label="FLUX 附加流程設定"
            @submit.prevent="save()"
            ><fieldset :disabled="locked"
              ><StudioArchitecture
                :model="base.diffusion_model || 'FLUX.1 [schnell]'"
                :detail="
                  kind === 'image' ? 'FLUX · VAE 重繪 · 固定配置' : 'FLUX · PVC LoRA · 固定配置'
                "
              /><label for="flux-extension-kind">附加流程</label>
              <select
                id="flux-extension-kind"
                :value="kind"
                @change="
                  switchKind(
                    ($event.target as HTMLSelectElement).value === 'image' ? 'image' : 'lora',
                  )
                "
                ><option value="lora">Schnell PVC LoRA</option
                ><option value="image">VAE 圖生圖（構圖重繪）</option></select
              >
              <template v-if="kind === 'image'"
                ><AssetPicker
                  v-if="compact"
                  input-id="flux-extension-image"
                  label="FLUX 原圖素材"
                  :current="imageId"
                  :selected="assets.find((item) => item.id === imageId)"
                  :field-error="fieldProblems.image_asset_id"
                  @select="pickSource"
                  @manage="emit('assets')"
                />
                <div v-else
                  ><label for="flux-extension-image" class="studio-field-label"
                    ><UiIcon name="assets" :size="15" />FLUX 原圖素材</label
                  ><select
                    v-field-error:image_asset_id="fieldProblems.image_asset_id"
                    id="flux-extension-image"
                    v-model="imageId"
                    ><option value="">選擇原圖</option
                    ><option
                      v-for="item in assets.filter((item) => !item.archived)"
                      :key="item.id"
                      :value="item.id"
                      >{{ item.title }}</option
                    ></select
                  ></div
                ></template
              >
              <div ref="quickFields" v-show="compact" class="source-fields"></div
              ><p v-if="compact && kind === 'image'" class="footnote"
                >強度至少 0.05 且小於 1。固定 512 × 512，僅支援 VAE 重繪。</p
              >
              <PromptConverter
                editor-id="flux-extension-prompt"
                profile="flux"
                :current-prompt="base.prompt"
                :context-key="
                  JSON.stringify([
                    kind,
                    base.engine_url,
                    base.diffusion_model,
                    base.clip_l,
                    base.t5xxl,
                    base.vae,
                    kind === 'image' ? imageId : loraName,
                  ])
                "
                :disabled="locked || !!candidate"
                @apply="base.prompt = $event"
              >
                <textarea
                  v-field-error:prompt="fieldProblems.prompt"
                  id="flux-extension-prompt"
                  aria-describedby="flux-extension-prompt-hint"
                  v-model="base.prompt"
                  rows="5"
                  maxlength="20000"
                /></PromptConverter
              ><p class="size-presets-label">輸出尺寸</p
              ><p class="fixed-output-size">512 × 512 <small>固定實測配置</small></p
              ><SamplingDrawer
                :settings="base"
                v-model:seed="base.seed"
                @apply="Object.assign(base, $event)"
                fixed
              />
              <details class="studio-advanced"
                ><summary>進階設定</summary
                ><details class="studio-validation"
                  ><summary>固定配置與流程限制</summary
                  ><p class="notice"
                    >兩個獨立流程：Schnell 模型 LoRA、原生 VAE 圖生圖。固定 512×512／4 步／FP8
                    e4m3fn／CPU 編碼器；未知元件及 LoRA＋圖生圖混用保持停用。</p
                  ></details
                ><template v-if="kind === 'image'"
                  ><Teleport v-if="quickFields" :to="quickFields" :disabled="!compact"
                    ><div class="source-field"
                      ><label for="flux-extension-denoise">FLUX 重繪強度</label
                      ><input
                        v-field-error:denoise="fieldProblems.denoise"
                        id="flux-extension-denoise"
                        v-model.number="denoise"
                        type="number"
                        min="0.05"
                        max="1"
                        step="any"
                      /><label for="flux-extension-resize">原圖縮放</label
                      ><select id="flux-extension-resize" v-model="resize"
                        ><option value="fit">等比完整放入，白色補邊</option
                        ><option value="stretch">拉伸至輸出尺寸</option></select
                      ></div
                    ></Teleport
                  ><p class="footnote"
                    >VAE 由原圖建立 latent，會保留部分構圖；這不是
                    Redux／IP-Adapter，也不保證畫風或角色身份一致。輸入
                    PNG、來源與前處理雜湊會隨任務保存。</p
                  ><img
                    v-if="imageId"
                    :src="'/api/assets/' + imageId + '/image'"
                    alt="目前選擇的 FLUX 原圖"
                    class="extension-image"
                /></template>
                <label for="flux-extension-title">附加草稿名稱</label
                ><input
                  v-field-error:title="fieldProblems.title"
                  id="flux-extension-title"
                  v-model="base.title"
                  required
                  maxlength="100"
                />
                <template v-if="kind === 'lora'"
                  ><label for="flux-extension-lora">FLUX LoRA 名稱</label
                  ><input
                    v-field-error:lora_name="fieldProblems.lora_name"
                    id="flux-extension-lora"
                    v-model="loraName"
                    required
                  /><label for="flux-extension-strength">模型 LoRA 強度</label
                  ><input
                    v-field-error:lora_strength="fieldProblems.lora_strength"
                    id="flux-extension-strength"
                    v-model.number="strength"
                    type="number"
                    min="0"
                    max="1"
                    step="0.05"
                  /><p class="footnote"
                    >只處理 diffusion model，CLIP 強度固定 0。已驗收固定 PVC 版本；Schnell 不沿用
                    SDXL／Dev LoRA。建議提示詞含 pvc figure；品質與授權另行確認。</p
                  ></template
                >

                <div v-for="role in fluxRoles" :key="role.key"
                  ><label :for="'extension-' + role.key">{{ role.label }}</label
                  ><input
                    v-field-error:[role.key]="fieldProblems[role.key]"
                    :id="'extension-' + role.key"
                    v-model="base[role.key]"
                    required
                    maxlength="2048"
                /></div>

                <label for="flux-extension-seed">附加流程 Seed</label
                ><input
                  v-field-error:seed="fieldProblems.seed"
                  id="flux-extension-seed"
                  v-model="base.seed"
                  inputmode="numeric"
                  pattern="[0-9]{1,20}"
                  required
                  maxlength="20"
                />
                <p v-if="problem" class="footnote" role="status">{{ problem }}</p>
                <div class="extension-actions"
                  ><button class="primary" type="submit" :disabled="!!problem"
                    >保存附加流程草稿</button
                  ><button class="secondary" type="button" :disabled="!!problem" @click="save(true)"
                    >另存附加流程草稿</button
                  ><button class="secondary" type="button" :disabled="!!problem" @click="download"
                    >匯出附加流程 JSON</button
                  ></div
                >
                <p class="footnote"
                  >一般設定交換格式暫不支援這兩種流程；請使用本頁完整草稿、原任務／作品還原與原始
                  JSON。</p
                ></details
              >
            </fieldset></form
          ><StudioUtilityBar
            :inactive="trackTasks === false"
            draft-label="附加流程草稿與匯出"
            :scope="
              (kind === 'image' ? 'VAE 重繪的來源圖、強度、縮放' : 'PVC LoRA 的模型與強度') +
              '、元件、提示詞、Seed、名稱與來源關聯'
            "
            :locked="locked || !!candidate"
            @reset="resetForm" /><UnsavedChangesNotice
            :dirty="dirty"
            :saving="busy"
            :saved="!!draftId" /><details class="studio-tools"
            ><summary>草稿、來源與設定交換</summary>
            <DraftShortcuts
              :records="drafts"
              :locked="locked || !!candidate"
              :can-save="!problem"
              :workflow="(row) => (row.workflow_id === fluxLoraId ? 'PVC LoRA' : 'VAE')"
              @save="save"
              @load="choose"
            >
              <p class="footnote">附加流程支援完整草稿和原始 JSON 匯出，無法匯入一般設定。</p>
              <button
                type="button"
                class="secondary"
                :disabled="locked || !!candidate"
                @click="newDraft"
                >新建附加流程草稿</button
              >
              <button
                type="button"
                class="secondary"
                :disabled="locked || !!problem"
                @click="download"
                >匯出原始 JSON</button
              > </DraftShortcuts
            ><div class="extension-actions"
              ><button class="secondary" :disabled="locked" @click="load(true)">同步附加元件</button
              ><button class="secondary" @click="emit('models')">登記版本與 SHA256</button
              ><button class="secondary" @click="emit('assets')">匯入參考素材</button></div
            >
            <AssetChoices
              v-if="kind === 'image'"
              :selected-ids="imageId ? [imageId] : []"
              @items="assets = $event" /></details></div
        ><div class="studio-submit" id="studio-submit-flux-addon"></div></div
      ><div class="studio-stage"
        ><StudioPreview
          :job="previewJob"
          :inactive="trackTasks === false"
          @gallery="emit('gallery', $event)"
          title="FLUX 創作"
          :width="form.width"
          :height="form.height" /><div
          ><GenerationPanel
            preview-stage
            @preview="previewJob = $event"
            submit-target="#studio-submit-flux-addon"
            :form="form"
            workflow="flux-addon"
            :track-tasks="trackTasks !== false"
            :blockers="preflightBlockers"
            :field-problems="fieldProblems"
            :blocked-reason="problem"
            :disabled="busy || loading || !!candidate"
            @busy="generationBusy = $event"
            @pending="generationPending = $event"
            @gallery="emit('gallery', $event)"
            @restore-job="restoreJob"
          />
          <article class="panel"
            ><h2>附加流程草稿</h2
            ><p v-if="!drafts.length" class="footnote">LoRA 與原圖設定使用獨立版本格式保存。</p
            ><button
              v-for="record in drafts"
              :key="record.id"
              class="extension-draft secondary"
              :disabled="locked"
              @click="choose(record)"
              >{{ record.title }} · {{ record.workflow_id }}</button
            ></article
          >
          <template v-if="origin"
            ><ComponentSnapshot :items="origin.component_metadata" /><LoraSnapshot
              :items="origin.lora_metadata" /><ReferenceSnapshot
              :items="origin.reference_metadata" /><RuntimeSnapshot :item="origin.runtime_metadata"
          /></template> </div></div
    ></div>
  </section>
</template>

<style scoped>
.extension-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 22px;
}
.extension-grid > div {
  min-width: 0;
}
.extension-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin: 18px 0;
}
.extension-editor fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.extension-editor label {
  display: block;
  font-size: 12px;
  margin: 18px 0 8px;
}
.extension-editor input,
.extension-editor select,
.extension-editor textarea {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
}
.extension-editor select,
.extension-editor textarea {
  font: inherit;
  padding: 12px;
  border: 1px solid var(--border-control);
  background: var(--surface-input);
  color: var(--text-primary);
  border-radius: 7px;
}
.extension-editor select:focus-visible,
.extension-editor textarea:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
}
.extension-image {
  max-width: 100%;
  max-height: 240px;
  object-fit: contain;
}
.extension-draft {
  display: block;
  text-align: left;
  width: 100%;
  margin-top: 12px;
  overflow-wrap: anywhere;
}
@media (max-width: 1000px) {
  .extension-grid {
    grid-template-columns: 1fr;
  }
}
</style>
