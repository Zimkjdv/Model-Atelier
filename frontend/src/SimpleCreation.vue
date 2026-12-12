<script setup lang="ts">
import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  nextTick,
} from 'vue'
import { apiJson } from './apiClient'
import { createRequestScope } from './requestScope'
import {
  generationFieldProblems,
  fieldLabels,
  vFieldError,
  type PreflightBlocker,
} from './generationPreflight'
import { terminal, type Job } from './jobEvents'
import { useUnsavedChanges } from './unsavedChanges'
import {
  simpleTemplates,
  simpleModelTemplates,
  simpleStyleTemplates,
  type SimpleTemplateId,
} from './simpleCreation'
import GenerationPanel from './GenerationPanel.vue'
import PromptConverter from './PromptConverter.vue'
import StudioPreview from './StudioPreview.vue'
import { provideResultStage } from './resultStage'
import TemplateSnapshot from './TemplateSnapshot.vue'
import { referenceProblem } from './adapterSettings'
import {
  restoreSimpleRecipe,
  useSimpleRecipeFamilies,
  type SimpleForm,
} from './simpleRecipeFamilies'
import type { ReferenceAsset } from './referenceSettings'
import AssetPicker from './AssetPicker.vue'
import { useStudioPreferences } from './studioPreferences'
import AssetChoices from './AssetChoices.vue'
import SimpleStyleExample from './SimpleStyleExample.vue'
import referenceDemoImage from '../../docs/guide/images/examples/reference-source.png?url'
import SimpleExample from './SimpleExample.vue'
import SimpleExampleImage from './SimpleExampleImage.vue'
import UiIcon from './UiIcon.vue'
import { simpleExampleFor, simpleExamplePreviews } from './simpleExamples'
import { presetEvidence } from './presetEvidence'
import { templateSelection, type TemplateSelection, type TemplateContext } from './templateContext'

const display = useStudioPreferences()
const emit = defineEmits<{
  assets: []
  advanced: [settings: SimpleForm, selection?: TemplateSelection | null]
  models: [category?: 'checkpoint' | 'flux' | 'lora' | 'reference']
  settings: []
  gallery: [jobId: string]
}>()
const selectedId = ref<SimpleTemplateId>(simpleModelTemplates[0]!.id)
const selected = computed(() => simpleTemplates.find((item) => item.id === selectedId.value)!)
const selectedExample = computed(() => simpleExampleFor(selectedId.value, selected.value.version))
const variants = computed(() =>
  simpleTemplates.filter((item) => item.modelId === selected.value.modelId),
)
const {
  form,
  checkpoint,
  flux,
  reference,
  kreaReadiness,
  needsProfile,
  engine,
  engineUrl,
  capabilities,
  profile,
  modelFor,
  styleLora,
  fluxMatches,
  referenceMatches,
  availability: familyAvailability,
  requirements,
  repairCategory,
  prefillDescription,
  aspectRatios,
  applyRecipe,
  readProfile,
  refreshInventory,
  clearInventory,
  generationWorkflow,
  advancedForm,
} = useSimpleRecipeFamilies(selected)
prefillDescription()
const assets = ref<ReferenceAsset[]>([])
const uploadBusy = ref(false)
const uploadInput = ref<HTMLInputElement | null>(null)
const loadedId = ref<SimpleTemplateId | null>(null)
const editing = ref(false)
const selection = computed<TemplateSelection | null>(() =>
  loadedId.value ? { template_id: loadedId.value, template_version: selected.value.version } : null,
)
const baseline = ref('')
const error = ref('')
const recipeExpanded = ref(false)
const compact = computed(() => display.value.uiStyle === 'essential')
const folded = computed(() => compact.value && !!loadedId.value && !recipeExpanded.value)
const referencePreview = ref<HTMLDialogElement>()
const message = ref('')
const loading = ref(false)
const checking = ref(false)
const generating = ref(false)
const pending = ref(false)
const saving = ref(false)
const stage = provideResultStage()
const previewJob = ref<Job | null>(null)
const previewTemplate = ref<TemplateContext | null>(null)
const previewTemplateJob = ref('')
const canvasPreview = ref<InstanceType<typeof StudioPreview>>()
const savedKey = ref('')
const resultKey = computed(
  () =>
    previewJob.value?.id +
    ':' +
    (stage.selection.value.id === previewJob.value?.id ? stage.selection.value.index : 0),
)
const savedJob = computed(() => (savedKey.value === resultKey.value ? previewJob.value?.id : ''))
const submittedForm = ref<{ id: string; signature: string } | null>(null)
const resultMatchesForm = computed(
  () =>
    submittedForm.value?.id === previewJob.value?.id &&
    submittedForm.value?.signature === JSON.stringify(form.value),
)
function submitted(id: string, settings: Record<string, unknown>) {
  submittedForm.value = {
    id,
    signature: JSON.stringify(
      Object.fromEntries(Object.keys(form.value).map((key) => [key, settings[key]])),
    ),
  }
}
const reads = createRequestScope()
const profiles = createRequestScope()
const restores = createRequestScope()
const previewReads = createRequestScope()
let active = true
let templateEpoch = 0
const modified = computed(() => {
  if (!loadedId.value) return false
  if (selected.value.family !== 'reference') return JSON.stringify(form.value) !== baseline.value
  const original = JSON.parse(baseline.value || '{}')
  const current: Record<string, unknown> = { ...form.value }
  for (const item of [original, current]) {
    delete item.image_asset_id
    delete item.reference_ids
  }
  return JSON.stringify(current) !== JSON.stringify(original)
})
const unsaved = computed(() => !!loadedId.value && JSON.stringify(form.value) !== baseline.value)
useUnsavedChanges(
  unsaved,
  computed(() => saving.value || uploadBusy.value),
)
const locked = computed(() => generating.value || pending.value || saving.value || uploadBusy.value)
const step = computed(() =>
  !loadedId.value
    ? 1
    : generating.value || pending.value
      ? 3
      : !resultMatchesForm.value ||
          previewTemplate.value?.selection.template_id !== loadedId.value ||
          previewTemplate.value?.selection.template_version !== selection.value?.template_version
        ? 2
        : savedJob.value === previewJob.value?.id
          ? 4
          : previewJob.value?.status === 'completed'
            ? 4
            : previewJob.value && !terminal(previewJob.value)
              ? 3
              : 2,
)

function repair(action: 'models' | 'settings' | 'refresh') {
  if (action === 'models') emit('models', repairCategory())
  else if (action === 'settings') emit('settings')
  else void refresh(true)
}
async function editDescription() {
  editing.value = true
  await nextTick()
  document.getElementById('simple-prompt')?.focus()
}
async function preview(value: Job | null) {
  previewJob.value = value
  if (!active) return
  if (!value) {
    previewReads.cancel()
    previewTemplate.value = null
    previewTemplateJob.value = ''
    return
  }
  if (previewTemplateJob.value === value.id) return
  const read = previewReads.begin()
  previewTemplate.value = null
  previewTemplateJob.value = value.id
  try {
    const full = await apiJson<Job>('jobs/' + value.id, { signal: read.signal })
    if (read.isCurrent() && previewJob.value?.id === value.id)
      previewTemplate.value = full.template_context || null
  } catch (cause) {
    if (read.isCurrent()) {
      previewTemplateJob.value = ''
      error.value = '結果來源讀取失敗，請重新檢查或到任務資訊查看。'
    }
  }
}

function availability(id: SimpleTemplateId) {
  return checking.value && id === selectedId.value ? '檢查中' : familyAvailability(id)
}
const canLoad = computed(
  () => !checking.value && availability(selectedId.value) === '可載入配方' && !locked.value,
)

async function refresh(explicit = false) {
  if (!active || loading.value) return
  const read = reads.begin()
  checking.value = true
  profiles.cancel()
  error.value = ''
  profile.value = null
  try {
    const warning = await refreshInventory(explicit, read)
    if (!read.isCurrent()) return
    error.value = warning || ''
    if (loadedId.value && needsProfile.value) await readProfile(profiles.begin())
    if (read.isCurrent() && previewJob.value && !previewTemplateJob.value)
      void preview(previewJob.value)
  } catch (cause) {
    if (read.isCurrent()) {
      clearInventory()
      error.value = cause instanceof Error ? cause.message : '無法讀取可用狀態。'
    }
  } finally {
    if (read.isCurrent()) checking.value = false
  }
}
function selectTemplate(id: SimpleTemplateId) {
  if (locked.value || loading.value || id === selectedId.value) return
  if (unsaved.value && !window.confirm('切換配方會取代簡易創作的未保存設定，確定切換？')) return
  profiles.cancel()
  // GenerationPanel is keyed by family. Within one family the selected job
  // stays mounted and won't emit a new preview when only the recipe changes.
  if (selected.value.family !== simpleTemplates.find((item) => item.id === id)?.family) {
    stage.select('')
    void preview(null)
  }
  selectedId.value = id
  prefillDescription()
  loadedId.value = null
  editing.value = false
  baseline.value = ''
  profile.value = null
  message.value = ''
  error.value = ''
  void refresh()
}
async function loadTemplate(edit = false) {
  if (!canLoad.value || loading.value) return
  if (unsaved.value && !window.confirm('重新載入配方會取代目前設定，確定載入？')) return
  loading.value = true
  const epoch = ++templateEpoch
  error.value = ''
  try {
    const template = selected.value
    const preset = needsProfile.value ? await readProfile(profiles.begin()) : null
    if (!active || epoch !== templateEpoch) return
    applyRecipe(template, preset)
    loadedId.value = template.id
    recipeExpanded.value = false
    editing.value = edit
    baseline.value = JSON.stringify(form.value)
    message.value = edit
      ? '已套用配方，可修改英文描述後生成。'
      : '原配方已載入。可直接生成，或按「編輯描述」修改。'
    if (edit) await editDescription()
  } catch (cause) {
    if (active && epoch === templateEpoch)
      error.value = cause instanceof Error ? cause.message : '配方載入失敗。'
  } finally {
    if (active && epoch === templateEpoch) loading.value = false
  }
}
const blockers = computed<PreflightBlocker[]>(() => {
  const issues: PreflightBlocker[] = []
  if (!loadedId.value) issues.push({ message: '請先載入一份起始配方。' })
  if (!engine.value?.connected || engine.value.url !== engineUrl.value)
    issues.push({ message: '引擎離線或狀態未知，請確認連線後重新檢查。', action: 'settings' })
  if (form.value.engine_url && form.value.engine_url !== engineUrl.value)
    issues.push({ message: '配方來自不同引擎，請核對後重新載入配方。', action: 'settings' })
  if (availability(selectedId.value) !== '可載入配方')
    issues.push(
      selected.value.family === 'krea2'
        ? { message: '請確認 Krea 2 所需元件與節點。', action: 'refresh' }
        : {
            message: availability(selectedId.value) + '；請在模型庫同步並核對架構及 SHA256。',
            action: 'models',
          },
    )
  if (needsProfile.value && loadedId.value && !profile.value)
    issues.push({ message: '模型預設尚未確認，請重新檢查。', action: 'refresh' })
  if (
    needsProfile.value &&
    loadedId.value &&
    (!capabilities.value?.available ||
      capabilities.value.stale ||
      !capabilities.value.engine_matches ||
      capabilities.value.engine_url !== engineUrl.value)
  )
    issues.push({ message: '原引擎取樣選項尚未確認或已過期，請重新檢查。', action: 'refresh' })
  if (
    loadedId.value &&
    needsProfile.value &&
    modelFor(selectedId.value)?.name !== ('checkpoint' in form.value ? form.value.checkpoint : '')
  )
    issues.push({ message: '配方模型已不在相符登記中，請核對後重新載入。', action: 'models' })
  if (
    loadedId.value &&
    selected.value.family === 'flux' &&
    fluxMatches.value.some((part) => part.model?.name !== flux[part.role])
  )
    issues.push({ message: '配方元件登記已變更，請核對後重新載入。', action: 'models' })
  if (loadedId.value && selected.value.family === 'reference') {
    const source = assets.value.find((item) => item.id === reference.image_asset_id)
    const problem =
      source?.image_available === false
        ? '找不到素材原圖，請重新選擇參考圖片。'
        : referenceProblem(reference, source)
    if (problem) issues.push({ message: problem })
    if (
      referenceMatches.value.some(
        (part) =>
          part.model?.name !==
          reference[part.role === 'ipadapter' ? 'ipadapter_name' : 'clip_vision_name'],
      )
    )
      issues.push({ message: '參考元件登記已變更，請重新載入配方。', action: 'models' })
  }
  if (
    loadedId.value &&
    selected.value.task === 'lora' &&
    checkpoint.loras[0]?.name !== styleLora.value?.name
  )
    issues.push({ message: '原 LoRA 登記已變更，請重新載入配方。', action: 'models' })
  return issues
})
const fieldProblems = computed(() => {
  const c = capabilities.value
  const reliable =
    c?.available && c.engine_matches && !c.stale && c.engine_url === form.value.engine_url
  const problems = generationFieldProblems(
    form.value,
    needsProfile.value && reliable
      ? { bounds: c.bounds, samplers: c.sampler_names, schedulers: c.schedulers }
      : {},
  )
  if (!form.value.prompt.trim()) problems.prompt = '請輸入圖片描述。'
  return problems
})
const readiness = computed(() => {
  if (loading.value || checking.value) return []
  const missing = requirements()
  if (missing.length) return missing.map((item) => ({ ...item, field: '' }))
  if (!loadedId.value)
    return [
      { key: 'recipe', label: '載入起始配方以確認模型與生成設定。', action: 'load', field: '' },
    ]
  return [
    ...blockers.value.map((item, index) => ({
      key: 'blocker-' + index,
      label: item.message,
      action: item.action || 'field',
      field: selected.value.family === 'reference' ? 'simple-reference' : 'simple-prompt',
    })),
    ...Object.entries(fieldProblems.value).map(([key, label]) => ({
      key,
      label: `${fieldLabels[key] || key}：${label}`,
      action: 'field',
      field: key,
    })),
  ]
})
async function completeRequirement() {
  if (locked.value || loading.value) return
  const item = readiness.value[0]
  if (!item) return
  if (item.action === 'load') await loadTemplate(true)
  else if (item.action === 'field') {
    if (item.field === 'simple-reference') document.getElementById(item.field)?.focus()
    else if (item.field === 'prompt' || item.field === 'simple-prompt') await editDescription()
    else transfer()
  } else repair(item.action as 'models' | 'settings' | 'refresh')
}
function setAspectRatio(width: number, height: number) {
  if (!loadedId.value || locked.value || loading.value) return
  form.value.width = width
  form.value.height = height
}
function randomSeed() {
  const words = crypto.getRandomValues(new Uint32Array(2))
  form.value.seed = ((BigInt(words[0]!) << 32n) | BigInt(words[1]!)).toString()
  message.value = '已更換 Seed；按「生成圖片」才會建立新任務。'
}
function transfer() {
  if (!loadedId.value || locked.value || loading.value) return
  emit('advanced', advancedForm(), selection.value)
}
function pickReference(asset: ReferenceAsset | null) {
  if (asset) assets.value = [...assets.value.filter((item) => item.id !== asset.id), asset]
  chooseReference(asset?.id ?? null)
}
function chooseReference(id: string | null) {
  reference.image_asset_id = id
  reference.reference_ids = id ? [id] : []
}
async function uploadReference(file: File | Blob, name: string) {
  if (!loadedId.value || locked.value || selected.value.family !== 'reference') return
  if (file.size > 20 * 1024 * 1024) {
    error.value = '圖片不可超過 20 MiB。'
    return
  }
  const epoch = templateEpoch
  uploadBusy.value = true
  error.value = ''
  try {
    const asset = await apiJson<ReferenceAsset>('assets?filename=' + encodeURIComponent(name), {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    })
    if (!active || templateEpoch !== epoch) return
    pickReference(asset)
    message.value = '參考圖片已上傳並選取；按生成才會建立任務。'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '參考圖片上傳失敗。'
  } finally {
    uploadBusy.value = false
    if (uploadInput.value) uploadInput.value.value = ''
  }
}
async function uploadChosen(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) await uploadReference(file, file.name)
}
async function useDemoReference() {
  if (locked.value || !loadedId.value) return
  try {
    const response = await fetch(referenceDemoImage)
    if (!response.ok) throw new Error('範例圖片讀取失敗。')
    await uploadReference(await response.blob(), '自產畫風參考範例.png')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '範例圖片讀取失敗。'
  }
}
async function saveResult() {
  const original = resultKey.value
  if (!previewJob.value || previewJob.value.status !== 'completed' || saving.value) return
  saving.value = true
  error.value = ''
  try {
    if (await canvasPreview.value?.importImage()) {
      savedKey.value = original
      if (resultKey.value === original) message.value = '結果已存入作品庫，可離線查看。'
    }
  } finally {
    saving.value = false
  }
}
async function restoreJob(id: string) {
  if (locked.value || loading.value) return
  loading.value = true
  error.value = ''
  const read = restores.begin()
  try {
    const value = await restoreSimpleRecipe(selected.value.family, id, read.signal)
    if (read.isCurrent())
      emit('advanced', value.settings, templateSelection(value.template_context))
  } catch (cause) {
    if (read.isCurrent())
      error.value = cause instanceof Error ? cause.message : '無法載入原任務設定。'
  } finally {
    if (read.isCurrent()) loading.value = false
  }
}
let mounted = false
onMounted(() => {
  mounted = true
  void refresh()
})
onActivated(() => {
  active = true
  if (mounted && !loading.value && !checking.value) void refresh()
})
onDeactivated(() => {
  active = false
  ++templateEpoch
  reads.cancel()
  profiles.cancel()
  restores.cancel()
  previewReads.cancel()
  previewTemplateJob.value = ''
  loading.value = false
  checking.value = false
})
onBeforeUnmount(() => {
  active = false
  ++templateEpoch
  reads.dispose()
  profiles.dispose()
  restores.dispose()
  previewReads.dispose()
})
</script>

<template>
  <div class="simple-creation">
    <h2 class="sr-only">起始配方與創作設定</h2>
    <div class="simple-intro" :class="{ folded }">
      <button
        v-if="compact && loadedId"
        type="button"
        class="secondary recipe-toggle"
        :aria-expanded="!folded"
        aria-controls="recipe-models recipe-options"
        @click="recipeExpanded = !recipeExpanded"
      >
        <UiIcon name="layers" :size="16" />{{ folded ? '切換配方' : '收合配方' }}
      </button>
      <strong v-if="folded">{{ selected.title }}</strong>
      <span v-if="folded" role="status">{{ message }}</span>
      <ol v-show="!folded" class="simple-steps" aria-label="創作進度">
        <li
          v-for="(label, index) in ['選擇配方', '確認或修改描述', '生成圖片', '保存成果']"
          :key="label"
          :aria-current="step === index + 1 ? 'step' : undefined"
          :class="{
            completed:
              step > index + 1 || (index === 3 && savedJob === previewJob?.id && step === 4),
          }"
        >
          <span aria-hidden="true">{{
            step > index + 1 || (index === 3 && savedJob === previewJob?.id && step === 4)
              ? '✓'
              : index + 1
          }}</span>
          <span class="simple-step-label">{{ label }}</span>
        </li>
      </ol>
      <button class="secondary" :disabled="loading || checking || locked" @click="refresh(true)"
        >重新檢查</button
      >
    </div>
    <div
      v-show="!folded"
      id="recipe-models"
      class="simple-cards"
      role="group"
      aria-label="起始配方"
    >
      <button
        v-for="item in simpleModelTemplates"
        :key="item.id"
        type="button"
        class="simple-card"
        :title="item.description"
        :aria-pressed="selected.modelId === item.modelId"
        :disabled="loading || locked"
        @click="selectTemplate(item.id)"
      >
        <SimpleExampleImage
          v-if="item.version === 1 && simpleExamplePreviews[item.id]"
          class="simple-card-image"
          :src="simpleExamplePreviews[item.id]"
          alt=""
        />
        <span v-else class="simple-card-image simple-card-icon" aria-hidden="true">
          <UiIcon name="studio" :size="42" />
        </span>
        <UiIcon
          v-if="selected.modelId === item.modelId"
          name="verified"
          :size="17"
          class="recipe-selected"
        /><span class="simple-card-model">{{ item.model }}</span
        ><strong>{{ item.title }}</strong> <span class="sr-only">{{ item.description }}</span
        ><small
          class="simple-availability"
          :class="{ ready: availability(item.id) === '可載入配方' }"
          >{{ availability(item.id)
          }}{{ selected.modelId === item.modelId ? ' · 已選擇' : '' }}</small
        >
      </button>
    </div>
    <div v-show="!folded" id="recipe-options" class="simple-recipe-options">
      <div class="simple-style-cards" role="group" aria-label="畫風控制任務">
        <button
          v-for="item in simpleStyleTemplates"
          :key="item.id"
          class="secondary simple-variant simple-style-option"
          :class="{ unavailable: availability(item.id) !== '可載入配方' }"
          :title="item.description"
          :aria-pressed="selectedId === item.id"
          :disabled="loading || locked"
          @click="selectTemplate(item.id)"
        >
          <strong
            ><UiIcon :name="item.family === 'reference' ? 'reference' : 'layers'" :size="15" />{{
              item.title
            }}</strong
          ><small>{{ availability(item.id) }}</small>
        </button>
      </div>
      <section
        v-if="!selected.task"
        class="simple-variant-picker"
        aria-labelledby="simple-variant-heading"
      >
        <h3 id="simple-variant-heading">{{ selected.model }} 起始配方</h3>
        <div class="simple-variants" role="group" aria-label="模型內的起始配方">
          <button
            v-for="item in variants"
            :key="item.id"
            class="secondary simple-variant"
            :aria-pressed="selectedId === item.id"
            :disabled="loading || locked"
            :title="item.description"
            @click="selectTemplate(item.id)"
          >
            {{ item.title }}
          </button>
        </div>
      </section>
    </div>
    <p v-if="error" class="notice warning" role="alert">{{ error }}</p>
    <p v-if="message && !folded" class="notice recipe-feedback" role="status"
      ><UiIcon name="info" :size="16" />{{ message }}</p
    >
    <div class="simple-workbench">
      <section class="simple-editor panel" aria-label="簡易創作設定"
        ><div class="recipe-fields">
          <h3>{{ selected.title }}</h3
          ><details class="recipe-intro"
            ><summary>{{ selected.model }} · 原配方 v{{ selected.version }} · 配方說明</summary
            ><p>{{ selected.description }}</p
            ><p v-if="loadedId && !editing" class="footnote"
              >目前保留原配方描述。要修改時按「編輯描述」。還原配方會恢復描述與固定 Seed。</p
            ><p>{{ selectedExample?.environment || selected.note }}</p></details
          >
          <div class="simple-load-actions" title="還原配方會恢復描述與固定 Seed">
            <button class="primary" :disabled="!canLoad || loading" @click="loadTemplate(false)">
              {{ loadedId ? '還原配方設定' : '載入起始配方' }}
            </button>
            <button
              v-if="!loadedId"
              class="secondary simple-edit-entry"
              :disabled="!canLoad || loading"
              @click="loadTemplate(true)"
              >套用後修改</button
            >
            <button
              v-else-if="!editing"
              class="secondary simple-edit-entry"
              :disabled="locked || loading"
              @click="editDescription"
              >編輯描述</button
            >
          </div>
          <fieldset :disabled="!loadedId || loading || locked">
            <template v-if="selected.family === 'reference'">
              <label for="simple-reference">參考圖片</label>
              <AssetPicker
                v-if="compact"
                input-id="simple-reference"
                :current="reference.image_asset_id"
                :selected="assets.find((item) => item.id === reference.image_asset_id)"
                @select="pickReference"
                @manage="emit('assets')"
              />
              <select
                v-else
                id="simple-reference"
                :value="reference.image_asset_id || ''"
                @change="chooseReference(($event.target as HTMLSelectElement).value || null)"
              >
                <option value="">選擇一張圖片</option>
                <option
                  v-for="asset in assets.filter(
                    (item) => !item.archived || item.id === reference.image_asset_id,
                  )"
                  :key="asset.id"
                  :value="asset.id"
                  :disabled="asset.archived"
                  >{{ asset.title }}</option
                >
              </select>
              <input
                ref="uploadInput"
                id="simple-reference-upload"
                :hidden="compact"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                @change="uploadChosen"
              />
              <label v-if="!compact" for="simple-reference-upload">上傳自己的參考圖片</label>
              <div :class="{ 'reference-actions': compact }">
                <button v-if="compact" type="button" class="secondary" @click="uploadInput?.click()"
                  >上傳圖片</button
                >
                <button class="secondary" @click="useDemoReference">使用自產示範參考圖</button>
                <button
                  v-if="compact && reference.image_asset_id"
                  type="button"
                  class="icon-action"
                  aria-label="放大參考圖片"
                  title="放大參考圖片"
                  aria-haspopup="dialog"
                  @click="referencePreview?.showModal()"
                >
                  <UiIcon name="full" :size="16" />
                </button>
              </div>
              <dialog
                v-if="compact && reference.image_asset_id"
                ref="referencePreview"
                class="reference-preview"
                aria-label="參考圖片原圖"
              >
                <img
                  loading="lazy"
                  :src="'/api/assets/' + reference.image_asset_id + '/image'"
                  alt="目前選取的參考圖片"
                />
                <button type="button" autofocus class="secondary" @click="referencePreview?.close()"
                  >關閉</button
                >
              </dialog>
              <img
                v-if="!compact && reference.image_asset_id"
                class="simple-reference-preview"
                :src="'/api/assets/' + reference.image_asset_id + '/image'"
                alt="目前選取的參考圖片"
              />
              <label for="simple-reference-weight">參考程度 {{ reference.reference_weight }}</label>
              <input
                id="simple-reference-weight"
                v-model.number="reference.reference_weight"
                type="range"
                min="0"
                max="1"
                step="0.1"
              />
              <p class="footnote reference-note"
                >0 與 0.6
                有固定對照；其他程度屬修改設定，未逐值驗證畫質。參考可能同時帶入髮色、服裝及背景。
                參考圖由你選擇，屬任務輸入；換圖後不能視為示範原圖的重現。</p
              >
            </template>
            <PromptConverter
              editor-id="simple-prompt"
              :current-prompt="form.prompt"
              :read-only="!editing || !loadedId"
              :context-key="
                JSON.stringify([
                  selectedId,
                  form.engine_url,
                  'checkpoint' in form ? form.checkpoint : selected.family,
                ])
              "
              :profile="
                selected.modelId === 'pony'
                  ? 'pony'
                  : selected.modelId === 'krea2'
                    ? 'general'
                    : selected.modelId === 'flux'
                      ? 'flux'
                      : 'animagine'
              "
              :disabled="locked"
              @apply="form.prompt = $event"
            >
              <textarea
                id="simple-prompt"
                v-model="form.prompt"
                :readonly="!editing"
                v-field-error:prompt="fieldProblems.prompt"
                rows="5"
                maxlength="20000"
                aria-describedby="simple-prompt-hint"
              />
            </PromptConverter>

            <div class="simple-size">
              <span id="simple-ratio-label">比例</span>
              <div role="group" aria-labelledby="simple-ratio-label" class="simple-ratios">
                <button
                  v-for="ratio in aspectRatios"
                  :key="ratio.label"
                  type="button"
                  class="secondary"
                  :aria-pressed="form.width * ratio.height === form.height * ratio.width"
                  @click="setAspectRatio(ratio.width, ratio.height)"
                  ><i
                    aria-hidden="true"
                    :style="{ aspectRatio: ratio.width + ' / ' + ratio.height }"
                  ></i
                  >{{ ratio.label }}</button
                >
              </div>
              <span class="simple-dimensions">{{ form.width }} × {{ form.height }}</span>
            </div>
            <p v-if="loadedId" class="footnote" role="status">{{
              modified ? '已修改配方，不沿用原配置的驗收結論。' : '使用原始配方設定。'
            }}</p>
            <div class="simple-actions">
              <button class="secondary" @click="randomSeed">換 Seed，準備再畫一張</button>
              <button class="secondary" @click="transfer">帶到進階工作台</button>
            </div>
          </fieldset>

          <details v-if="loadedId" class="simple-recipe"
            ><summary>查看完整設定</summary>
            <p v-if="selected.family === 'krea2' && kreaReadiness" class="footnote">
              {{ kreaReadiness.sampling.steps }} 步 · CFG {{ kreaReadiness.sampling.cfg }} ·
              {{ kreaReadiness.sampling.sampler_name }}／{{ kreaReadiness.sampling.scheduler }} ·
              單張生成
            </p>
            <p v-else class="footnote"
              >配方版本 v1 · 登記匹配不代表目前權重已驗檔；新增範例的觀察另見下方紀錄。</p
            >
            <template v-if="profile?.preset && selected.family === 'checkpoint'">
              <p class="footnote">{{ presetEvidence(profile.preset, checkpoint).summary }}</p>
              <p class="footnote">{{
                presetEvidence(profile.preset, checkpoint).changes.join(' ')
              }}</p>
            </template>
            <pre>{{ JSON.stringify(form, null, 2) }}</pre>
          </details>
          <SimpleExample
            v-if="selectedExample"
            :key="selectedId"
            :id="selectedId"
            :version="selected.version"
            :modified="modified"
          />
          <SimpleStyleExample
            v-if="
              selected.task && selected.version === 1 && selected.id === 'style-' + selected.task
            "
            :key="selected.task"
            :task="selected.task"
          />
          <details
            v-if="selected.family === 'reference'"
            v-show="display.value.uiStyle === 'advanced'"
            class="simple-recipe"
            ><summary>選擇其他已上傳素材</summary
            ><AssetChoices
              :selected-ids="reference.image_asset_id ? [reference.image_asset_id] : []"
              @items="assets = $event"
          /></details>
          <p v-if="loadedId" class="footnote">{{
            selected.family === 'reference'
              ? '圖片參考設定僅保留本頁；生成後可從任務或作品還原完整設定。'
              : '設定會在站內切頁時保留；重新整理前可帶到進階工作台保存草稿。'
          }}</p> </div
        ><div id="simple-submit" class="simple-submit"></div
      ></section>
      <div class="simple-stage" :class="{ 'recipe-loaded': compact && loadedId }">
        <p v-if="previewJob && loadedId && !resultMatchesForm" class="notice" role="status"
          >右側仍為既有任務結果，不代表目前表單的成果；修改描述不會更新舊圖。</p
        >
        <StudioPreview
          :key="selected.family"
          ref="canvasPreview"
          @imported="savedKey = $event"
          :job="previewJob"
          :width="form.width"
          :height="form.height"
          :family="previewJob?.checkpoint || selected.model"
          title="簡易創作"
          compact
          @gallery="emit('gallery', $event)"
        />
        <GenerationPanel
          :key="selected.family"
          preview-stage
          submit-target="#simple-submit"
          :fold-recent="compact && !!loadedId"
          :form="form"
          :template-selection="selection"
          :workflow="generationWorkflow"
          :field-problems="fieldProblems"
          :blockers="blockers"
          :blocked-reason="blockers[0]?.message"
          :disabled="loading || checking || saving || uploadBusy"
          @preview="preview"
          @submitted="submitted"
          @busy="generating = $event"
          @pending="pending = $event"
          @refresh-options="refresh(true)"
          @gallery="emit('gallery', $event)"
          @restore-job="restoreJob"
        >
          <template #preflight>
            <div
              v-if="readiness.length"
              class="notice warning simple-repair"
              aria-label="生成前需完成"
              role="status"
            >
              <p
                ><strong>還差 {{ readiness.length }} 項</strong>：{{ readiness[0]?.label }}</p
              >
              <button
                type="button"
                class="text-button simple-complete"
                :disabled="loading || locked"
                @click="completeRequirement"
              >
                {{
                  readiness[0]?.action === 'load'
                    ? '一鍵補齊 →'
                    : readiness[0]?.action === 'models'
                      ? '前往對應模型分類'
                      : readiness[0]?.action === 'settings'
                        ? '連線設定'
                        : readiness[0]?.action === 'refresh'
                          ? '重新檢查必要條件'
                          : '前往修正 →'
                }}
              </button>
              <details v-if="readiness.length > 1"
                ><summary>查看所有待辦</summary
                ><ul
                  ><li v-for="item in readiness" :key="item.key">{{ item.label }}</li></ul
                ></details
              >
            </div>
          </template>
          <template #actions>
            <div v-if="previewJob?.status === 'completed'" class="simple-result-actions">
              <button
                class="primary"
                :disabled="saving || savedJob === previewJob.id"
                @click="saveResult"
              >
                {{
                  saving ? '保存中…' : savedJob === previewJob.id ? '已存入作品庫' : '存入作品庫'
                }}
              </button>
              <button class="secondary" @click="canvasPreview?.gallery()">查看作品庫</button>
            </div>
          </template>
        </GenerationPanel>
        <TemplateSnapshot :item="previewTemplate" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.simple-creation {
  background: var(--rail);
  display: flex;
  flex-direction: column;
}
.simple-steps {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  padding: 0;
  margin: 0;
  list-style: none;
}
.simple-steps li {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ink3);
  font-size: 14px;
}
.simple-steps li:not(:last-child)::after {
  content: '';
  width: 28px;
  height: 1px;
  margin: 0 4px;
  background: var(--line2);
}
.simple-steps li[aria-current='step'] {
  color: var(--accent);
  font-weight: 600;
}
.simple-steps li > span:first-child {
  display: grid;
  place-items: center;
  border: 1px solid var(--line2);
  border-radius: 50%;
  width: 26px;
  height: 26px;
  flex: 0 0 26px;
}
.simple-steps li[aria-current='step'] > span:first-child {
  border: 2px solid var(--accent);
}
.simple-steps .completed {
  color: var(--accent);
}
.simple-steps .completed > span:first-child {
  border-color: var(--accent);
  color: var(--aink);
  background: var(--accent);
}
.simple-edit-entry {
  margin: 0;
}
.simple-repair ul {
  padding-left: 18px;
}
.simple-repair li {
  margin-block: 12px;
  overflow-wrap: anywhere;
}
.simple-repair li span {
  display: block;
  margin-bottom: 8px;
}
.simple-intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 6px 24px;
}
.simple-intro.folded {
  flex-wrap: wrap;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
  gap: 6px 14px;
}
.simple-intro.folded span {
  color: var(--ink2);
  flex: 1 1 220px;
}
.reference-actions {
  margin: 6px 0 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.reference-preview {
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--rail);
}
.reference-preview img {
  display: block;
  max-width: 80vw;
  max-height: 75dvh;
  margin-bottom: 12px;
}
.simple-intro h2 {
  margin: 0 0 6px;
}
.simple-intro p {
  margin: 0;
  color: var(--ink2);
}
.simple-cards {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  padding: 0 24px;
}
.simple-card {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  align-items: center;
  text-align: left;
  column-gap: 12px;
  padding: 9px;
  border: 1px solid var(--line2);
  border-radius: 12px;
  background: var(--raised);
  color: var(--ink);
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.simple-card[aria-pressed='true'] {
  background: var(--asoft);
  border-color: var(--accent);
}
.simple-card strong {
  font-size: 15px;
}
.simple-card:enabled:hover {
  border-color: var(--accent);
}
.simple-variant-picker {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}
.simple-variant-picker h3 {
  font-size: 13px;
  color: var(--ink2);
  margin: 0;
  font-weight: 500;
}
.simple-recipe-options {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 10px 24px 12px;
  border-bottom: 1px solid var(--line);
}
.simple-style-cards {
  order: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-left: auto;
}
.simple-reference-preview {
  display: block;
  max-width: 100%;
  max-height: 240px;
  margin: 12px 0;
}
.simple-editor select {
  width: 100%;
  min-width: 0;
}
.simple-variants {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.simple-variant {
  white-space: normal;
}
.simple-style-option strong {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
}
.simple-variant span {
  font-size: 12px;
  color: var(--ink2);
  line-height: 1.6;
}
.simple-variant[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--asoft);
}
.simple-card-image {
  grid-row: 1/4;
  height: 64px;
  width: 64px;
}
.simple-card-icon {
  display: grid;
  width: 100%;
  place-items: center;
  border-radius: 8px;
  color: var(--accent);
  background: var(--bg);
}
.simple-card-model,
.simple-card small {
  color: var(--ink2);
  font-size: 12px;
}
.simple-availability,
.simple-style-option small {
  color: var(--warm);
}
.simple-availability.ready,
.simple-style-option:not(.unavailable) small {
  color: var(--ok);
}
.simple-workbench {
  display: grid;
  grid-template-columns: var(--editor-width) minmax(0, 1fr);
  flex: 1;
  min-height: 0;
}
.simple-editor,
.simple-stage,
.recipe-fields {
  min-width: 0;
  min-height: 0;
}
.simple-editor,
.simple-stage {
  display: flex;
  flex-direction: column;
}
.simple-stage {
  background: var(--bg);
  overflow: auto;
}
.recipe-fields {
  flex: 1;
  overflow: auto;
  padding: 16px 24px;
  scroll-padding: 10px;
}
.simple-stage > * {
  flex: none;
}
.simple-stage > .notice,
.simple-stage > .simple-result-actions {
  margin: 0;
}
.simple-editor h3 {
  margin-top: 0;
  margin-bottom: 6px;
  font-size: 18px;
}
.simple-editor > p {
  color: var(--ink2);
  font-size: 13px;
  margin: 0 0 16px;
}
.simple-load-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.simple-editor fieldset {
  border: 0;
  padding: 0;
  margin: 20px 0 0;
  min-width: 0;
}
.simple-editor label {
  display: block;
  margin-bottom: 10px;
}
.simple-editor textarea {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
}
.simple-size {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  color: var(--ink2);
}
.simple-ratios {
  display: flex;
  gap: 8px;
}
.simple-dimensions {
  margin-left: auto;
}
.simple-actions,
.simple-result-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin: 16px 0;
}
.simple-repair {
  margin: 0 0 16px;
  padding: 12px 14px;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.simple-repair p {
  margin: 0;
}
.simple-repair details {
  margin-top: 8px;
}
.simple-repair button {
  margin: 4px 0 0;
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.simple-recipe {
  margin-top: 20px;
}
.simple-recipe pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 360px;
  overflow: auto;
  font-size: 12px;
}
.simple-submit {
  padding: 12px 24px 16px;
  border-top: 1px solid var(--line);
  max-height: 45%;
  overflow: auto;
}
@media (min-width: 1001px) {
  .simple-creation {
    height: 100%;
    min-height: 650px;
  }
  .simple-creation > .notice {
    flex: none;
    margin: 0;
    max-height: 72px;
    overflow: auto;
  }
}
@media (max-width: 1000px) {
  .simple-creation {
    padding: 12px;
    gap: 12px;
  }
  .simple-intro,
  .simple-cards,
  .simple-recipe-options {
    padding: 0;
  }
  .simple-submit {
    max-height: none;
  }
  .simple-steps li:not(:last-child)::after {
    display: none;
  }
  .simple-stage {
    overflow: visible;
  }
  .simple-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .simple-workbench {
    grid-template-columns: 1fr;
  }
  @media (max-width: 620px) {
    .simple-cards {
      grid-template-columns: minmax(0, 1fr);
    }
    .simple-intro {
      flex-wrap: wrap;
    }
    .simple-steps {
      gap: 8px;
    }
    .simple-steps li {
      font-size: 12px;
    }
    .recipe-fields,
    .simple-submit {
      padding: 14px;
    }
  }
  .simple-intro {
    align-items: flex-start;
  }
}
</style>
