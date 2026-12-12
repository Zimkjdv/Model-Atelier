<script setup lang="ts">
import { computed, nextTick, onDeactivated, onUnmounted, ref, watch } from 'vue'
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
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  inputId: string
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
const selected = computed(() => props.models.find((model) => model.name === props.current))
const choice = computed(() => props.models.find((model) => model.name === candidate.value))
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
  candidate.value = model?.name ?? ''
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
  emit('select', candidate.value, withPreset ? profile.value?.preset?.settings : undefined)
  close()
}
watch(() => [props.engineUrl, props.current, props.models], close)
onDeactivated(close)
onUnmounted(readProfile.dispose)
</script>
<template>
  <div class="model-label">
    <label :for="inputId" class="studio-field-label"
      ><UiIcon name="models" :size="15" />模型{{ sdxlOnly ? ' · SDXL' : '' }}</label
    >
    <button v-if="compact" type="button" class="text-button" aria-haspopup="dialog" @click="open">{{
      parameters ? '圖文選模與預設' : '圖文選模'
    }}</button>
  </div>
  <div :class="{ 'model-choice': compact }">
    <button
      v-if="compact"
      type="button"
      class="model-thumb secondary"
      aria-haspopup="dialog"
      aria-label="瀏覽模型縮圖"
      @click="open"
    >
      <img
        v-if="preview(selected)"
        :src="preview(selected)"
        alt=""
        @error="broken.add(preview(selected)!)"
      />
      <UiIcon v-else name="models" :size="22" />
    </button>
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
      ><h2>選擇模型</h2><button type="button" class="secondary" @click="close">取消</button></header
    >
    <input
      v-model="query"
      aria-label="搜尋模型"
      type="search"
      placeholder="搜尋模型名稱"
      autofocus
      @keydown.enter.prevent
    />
    <label><input type="checkbox" v-model="onlyFavorites" />只看常用模型</label>
    <div class="picker-options">
      <button
        v-for="model in matches"
        :key="model.name"
        type="button"
        class="secondary"
        :aria-pressed="candidate === model.name"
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
          }}<small>{{ reason(model) || architectureLabel(model.architecture) }}</small></span
        >
      </button>
      <p v-if="!matches.length">{{
        models.length ? '沒有相符的模型。' : '引擎清單沒有模型，請先在模型庫同步。'
      }}</p>
    </div>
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
.model-choice {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}

.model-choice :deep(.field-error) {
  grid-column: 1/-1;
}
.model-thumb.secondary {
  width: 42px;
  height: 42px;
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
.checkpoint-picker[open] {
  display: grid;
  gap: 14px;
}
.picker-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
  gap: 8px;
  max-height: 32vh;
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
