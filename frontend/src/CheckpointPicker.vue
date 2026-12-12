<script setup lang="ts">
import { computed, nextTick, onDeactivated, onUnmounted, ref, watch } from 'vue'
import StudioArchitecture from './StudioArchitecture.vue'
import { vFieldError } from './generationPreflight'
import { api } from './apiClient'
import { architectureLabel } from './modelMetadata'
import {
  comparePreset,
  validateProfile,
  type ModelProfile,
  type PresetSettings,
} from './modelProfiles'
import { createRequestScope } from './requestScope'
import type { ListedModel } from './simpleCreation'
import { modelKey, mark } from './modelMarks'
import { coverUrl } from './modelCoverUrl'
import { useStudioPreferences } from './studioPreferences'
import DialogAppearance from './DialogAppearance.vue'
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  inputId: string
  fieldError?: string
  requiredModel?: string
  engineUrl: string
  models: ListedModel[]
  current: string
  parameters?: PresetSettings
  requireRegistered?: boolean
  sdxlOnly?: boolean
}>()
const emit = defineEmits<{ select: [name: string, preset?: PresetSettings] }>()
const display = useStudioPreferences()
const compact = computed(() => display.value.uiStyle === 'essential')
const dialog = ref<HTMLDialogElement>()
const opened = ref(false)
const query = ref('')
const candidate = ref('')
const profile = ref<ModelProfile | null>(null)
const readProfile = createRequestScope()
const loading = ref(false)
const error = ref('')
const onlyFavorites = ref(false)
const identity = (model: ListedModel) => modelKey(props.engineUrl, 'checkpoint', model)
const broken = ref(new Set<string>())
const duplicateNames = computed(() => {
  const names = new Set<string>()
  const duplicates = new Set<string>()
  for (const model of props.models) {
    if (!model.listed) continue
    if (names.has(model.name)) duplicates.add(model.name)
    names.add(model.name)
  }
  return duplicates
})
const selected = computed(() =>
  duplicateNames.value.has(props.current)
    ? undefined
    : props.models.find((model) => model.name === props.current && model.listed),
)
const choice = computed(() => props.models.find((model) => identity(model) === candidate.value))
const matches = computed(() =>
  props.models.filter(
    (model) =>
      (!onlyFavorites.value || mark(identity(model)).favorite) &&
      model.name.toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
)
const rows = computed(() =>
  props.parameters ? comparePreset(props.parameters, profile.value?.preset) : [],
)
function preview(model?: ListedModel) {
  if (!model) return
  const url = coverUrl(identity(model), model, true)
  if (url && !broken.value.has(url)) return url
}
function reason(model: ListedModel) {
  if (!model.listed) return '已不在引擎清單'
  if (duplicateNames.value.has(model.name)) return '同名模型無法辨識，請先確認引擎清單'
  if (props.requiredModel && model.name !== props.requiredModel)
    return '此流程限定 ' + props.requiredModel
  if (props.sdxlOnly && model.architecture !== 'sdxl') return '此流程需要 SDXL'
  if (props.requireRegistered && !['sd1', 'sdxl'].includes(model.architecture || ''))
    return '需要登記 SD 1.x 或 SDXL'
  if (['flux', 'sd3', 'other'].includes(model.architecture || ''))
    return '此架構不支援 Checkpoint 工作流程'
  return ''
}
async function inspect(model?: ListedModel) {
  const read = readProfile.begin()
  profile.value = null
  error.value = ''
  loading.value = false
  candidate.value = model ? identity(model) : ''
  if (!model || reason(model) || !props.parameters) return
  loading.value = true
  try {
    const params = new URLSearchParams({ engine_url: props.engineUrl, name: model.name })
    const value = validateProfile(
      await api<ModelProfile>('models/profile?' + params, 'GET', undefined, read.signal),
    )
    if (!read.isCurrent()) return
    if (value.engine_url !== props.engineUrl || value.name !== model.name)
      throw new Error('模型資料與目前選擇不同，請重新選擇。')
    if (!value.compatibility.allows_submission) throw new Error(value.compatibility.message)
    profile.value = value
  } catch (e) {
    if (read.isCurrent()) error.value = e instanceof Error ? e.message : '無法讀取模型資料。'
  } finally {
    if (read.isCurrent()) loading.value = false
  }
}
function open() {
  query.value = ''
  opened.value = true
  void inspect(selected.value)
  void nextTick(() => dialog.value?.showModal())
}
function close() {
  readProfile.cancel()
  dialog.value?.close()
  if (opened.value && !compact.value)
    void nextTick(() => document.getElementById(props.inputId)?.focus())
  opened.value = false
}
const canSelect = computed(
  () =>
    !!choice.value &&
    matches.value.includes(choice.value) &&
    !reason(choice.value) &&
    (!props.parameters || !!profile.value),
)
function confirm(withPreset: boolean) {
  if (!canSelect.value || (withPreset && !profile.value?.preset)) return
  emit('select', choice.value!.name, withPreset ? profile.value?.preset?.settings : undefined)
  close()
}
watch([() => props.engineUrl, () => props.current, () => props.models], close)
onDeactivated(close)
onUnmounted(readProfile.dispose)
</script>
<template>
  <div v-if="compact" class="model-card-field">
    <button
      v-field-error:checkpoint="fieldError"
      :id="inputId"
      type="button"
      class="secondary studio-model-card model-choice"
      aria-haspopup="dialog"
      :value="current"
      :title="current || '尚未選擇模型'"
      @click="open"
    >
      <span class="model-thumb">
        <img
          v-if="preview(selected)"
          :src="preview(selected)"
          alt=""
          @error="broken.add(preview(selected)!)"
        />
        <UiIcon v-else name="models" :size="22" />
      </span>
      <span
        >{{ current || '選擇模型' }}
        <small
          >Checkpoint ·
          {{
            selected
              ? reason(selected) || architectureLabel(selected.architecture)
              : current
                ? duplicateNames.has(current)
                  ? '同名模型，請核對來源'
                  : '清單未確認'
                : sdxlOnly
                  ? '限定 SDXL'
                  : 'SD 1.x／SDXL'
          }}
          · {{ parameters ? '圖文選模與預設' : '圖文選模' }}</small
        >
      </span>
      <UiIcon name="arrow" :size="16" />
    </button>
  </div>
  <div v-else>
    <div class="model-label">
      <label :for="inputId" class="studio-field-label"
        ><UiIcon name="models" :size="15" />模型{{ sdxlOnly ? ' · SDXL' : '' }}</label
      >
    </div>
    <slot />
  </div>
  <dialog
    v-if="opened"
    ref="dialog"
    class="checkpoint-picker"
    aria-label="圖文選模"
    @cancel.prevent="close"
  >
    <header
      ><h2>選擇模型</h2><DialogAppearance /><button type="button" class="secondary" @click="close"
        >取消</button
      ></header
    >
    <StudioArchitecture embedded @leave="close" />
    <p class="footnote"
      >來源引擎 {{ engineUrl || '尚未連線' }} ·
      {{
        parameters
          ? '預設只在確認後套用。'
          : (sdxlOnly ? '限 SDXL' : '需登記 SD 1.x 或 SDXL') +
            '，僅更換模型，保留尺寸、取樣與素材。'
      }}</p
    >
    <input
      v-model="query"
      aria-label="搜尋模型"
      type="search"
      placeholder="搜尋模型名稱"
      autofocus
      @keydown.enter.prevent
    />
    <label class="favorites-only"
      ><input type="checkbox" v-model="onlyFavorites" />只看常用模型</label
    >
    <div class="picker-options">
      <button
        v-for="(model, index) in matches"
        :key="duplicateNames.has(model.name) ? identity(model) + index : identity(model)"
        :value="model.name"
        type="button"
        class="secondary"
        :aria-pressed="candidate === identity(model)"
        :disabled="!!reason(model)"
        @click="inspect(model)"
      >
        <img
          v-if="preview(model)"
          :src="preview(model)"
          alt="範例圖"
          @error="broken.add(preview(model)!)"
        />
        <UiIcon v-else name="models" :size="32" />
        <span
          >{{ mark(identity(model)).favorite ? '★ ' : '' }}{{ model.name
          }}<small>{{ reason(model) || architectureLabel(model.architecture) }}</small>
          <small v-if="model.sha256">SHA256 · {{ model.sha256.slice(0, 12) }}</small></span
        >
      </button>
      <p v-if="!matches.length">{{
        models.length ? '沒有相符的模型。' : '引擎清單沒有模型，請先在模型庫同步。'
      }}</p>
    </div>
    <p v-if="current && !selected" class="notice warning"
      >目前的模型「{{ current }}」無法在此引擎唯一確認，請重新選擇。</p
    >
    <p v-if="loading" role="status">讀取模型預設…</p>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <template v-else-if="profile?.preset && canSelect">
      <h3>{{ profile.preset.name }}</h3>
      <table>
        <thead
          ><tr><th>參數</th><th>目前</th><th>模型預設</th></tr></thead
        >
        <tbody
          ><tr v-for="row in rows" :key="row.key" :class="{ changed: row.changed }">
            <th>{{ row.label }}</th
            ><td>{{ row.current }}</td
            ><td>{{ row.next }}</td>
          </tr></tbody
        >
      </table>
    </template>
    <p v-else-if="choice && matches.includes(choice)">{{
      reason(choice) || '保留目前參數，僅更換模型。'
    }}</p>
    <footer>
      <button type="button" class="secondary" :disabled="!canSelect" @click="confirm(false)"
        >只換模型</button
      >
      <button
        v-if="profile?.preset"
        type="button"
        class="primary"
        :disabled="!canSelect"
        @click="confirm(true)"
        >套用模型與預設</button
      >
    </footer>
  </dialog>
</template>
<style scoped>
.model-label,
header,
footer {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
}
.model-thumb {
  display: grid;
  place-items: center;
  background: var(--asoft);
  color: var(--accent);
  border-radius: 8px;
  width: 44px;
  height: 44px;
  overflow: hidden;
}
.model-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.checkpoint-picker {
  width: min(680px, 94vw);
  max-height: 90dvh;
  overflow: auto;
}
#app .atelier-shell .checkpoint-picker .favorites-only {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
}
#app .atelier-shell .favorites-only input {
  width: 16px;
  height: 16px;
  margin: 0;
}
#app .checkpoint-picker > header {
  height: auto;
  padding: 0 0 10px;
}
.checkpoint-picker[open] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
.picker-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
  gap: 8px;
  grid-auto-rows: max-content;
  max-height: 28vh;
  overflow: auto;
  padding: 3px;
}
.picker-options button.secondary {
  grid-template-columns: 52px 1fr;
  white-space: normal;
  text-align: left;
  min-height: 72px;
  gap: 12px;
}
.picker-options img {
  width: 52px;
  height: 52px;
  object-fit: cover;
  border-radius: 6px;
}
.picker-options span {
  overflow-wrap: anywhere;
}
.picker-options small {
  display: block;
  color: var(--ink2);
  margin-top: 4px;
}
.checkpoint-picker :is(h2, h3, p) {
  margin: 0;
}
table {
  text-align: left;
  font-size: 13px;
  border-collapse: collapse;
}
td,
th {
  padding: 4px;
  overflow-wrap: anywhere;
}
.changed td:last-child {
  color: var(--accent);
  font-weight: 700;
}
footer {
  justify-content: flex-end;
  flex-wrap: wrap;
}
</style>
