<script setup lang="ts">
import { computed, nextTick, onDeactivated, ref, watch } from 'vue'
import {
  generationFieldProblems,
  randomSeedText,
  seedProblem,
  type FieldLimits,
} from './generationPreflight'
import { useStudioPreferences } from './studioPreferences'
import UiStyleSwitch from './UiStyleSwitch.vue'
import UiIcon from './UiIcon.vue'
type Sampling = {
  width: number
  height: number
  steps: number
  cfg?: number
  sampler_name?: string
  scheduler?: string
}
type Capabilities = {
  engine_url: string
  engine_matches: boolean
  available: boolean
  stale: boolean
  sampler_names: string[]
  schedulers: string[]
  bounds?: FieldLimits['bounds']
}
const props = defineProps<{
  settings: Sampling & { engine_url: string; checkpoint?: string }
  capabilities?: Capabilities | null
  refreshing?: boolean
  fixed?: boolean
}>()
const seed = defineModel<string>('seed', { required: true })
const emit = defineEmits<{ apply: [settings: Sampling]; refresh: [] }>()
const display = useStudioPreferences()
const drawer = ref<HTMLDialogElement>()
const editing = ref(false)
const draft = ref<Sampling>({ steps: 1, width: 0, height: 0 })
const options = computed(() =>
  props.capabilities?.engine_url === props.settings.engine_url ? props.capabilities : null,
)
const reliable = computed(
  () => options.value?.available && options.value.engine_matches && !options.value.stale,
)
const errors = computed(() => {
  const c = options.value
  const problems = generationFieldProblems(
    { ...props.settings, ...draft.value },
    c && reliable.value
      ? { bounds: c.bounds, samplers: c.sampler_names, schedulers: c.schedulers }
      : {},
  )
  const limited =
    ('workflow_mode' in props.settings && props.settings.workflow_mode === 'image2image') ||
    'control_net_name' in props.settings ||
    'ipadapter_name' in props.settings
  if (limited && draft.value.width * draft.value.height > 16_000_000)
    problems.width = '輸出不可超過 1600 萬像素。'
  return Object.keys(draft.value)
    .filter((key) => problems[key])
    .map((key) => problems[key])
})
const seedError = computed(() => seedProblem(seed.value))
function open() {
  const { steps, cfg, sampler_name, scheduler, width, height } = props.settings
  draft.value =
    cfg === undefined
      ? { steps, width, height }
      : { steps, cfg, sampler_name, scheduler, width, height }
  editing.value = true
  void nextTick(() => drawer.value?.showModal())
}
function close() {
  drawer.value?.close()
  editing.value = false
}
function preventSubmit(event: KeyboardEvent) {
  if (event.target instanceof HTMLInputElement) event.preventDefault()
}
function apply() {
  if (errors.value.length || props.fixed || props.refreshing) return
  emit('apply', { ...draft.value })
  close()
}
watch(() => [props.settings.engine_url, props.settings.checkpoint], close)
onDeactivated(close)
</script>
<template>
  <div v-if="display.value.uiStyle === 'essential'" class="compact-sampling">
    <button
      v-if="!fixed"
      type="button"
      class="sampling-trigger"
      aria-haspopup="dialog"
      @click="open"
    >
      <UiIcon name="sliders" :size="16" />取樣設定
      <small
        >{{ settings.steps }} 步{{
          settings.cfg !== undefined ? ' · CFG ' + settings.cfg : ' · Schnell'
        }}</small
      >
      <span aria-hidden="true">›</span>
    </button>
    <p v-else class="footnote">固定取樣 · {{ settings.steps }} 步</p>
    <div class="quick-seed">
      <label
        >Seed<input
          v-model="seed"
          inputmode="numeric"
          autocomplete="off"
          :aria-invalid="!!seedError"
      /></label>
      <button
        type="button"
        class="secondary"
        aria-label="隨機產生 Seed"
        title="隨機產生 Seed"
        @click="seed = randomSeedText()"
        ><UiIcon name="dice" :size="17"
      /></button>
    </div>
    <small v-if="seedError" role="alert">{{ seedError }}</small>
  </div>
  <dialog
    v-if="editing"
    @cancel.prevent="close"
    ref="drawer"
    class="sampling-drawer"
    @keydown.enter="preventSubmit"
    aria-label="取樣設定"
  >
    <header>
      <h2>取樣設定</h2>
      <button type="button" class="secondary" @click="close">取消</button>
    </header>
    <div class="appearance">
      <UiStyleSwitch compact />
      <button
        type="button"
        class="secondary"
        :aria-label="display.value.theme === 'dark' ? '切換至淺色' : '切換至深色'"
        @click="display.set('theme', display.value.theme === 'dark' ? 'light' : 'dark')"
      >
        <UiIcon :name="display.value.theme === 'dark' ? 'sun' : 'moon'" :size="16" />
      </button>
    </div>
    <label
      >步數<input
        v-model.number="draft.steps"
        type="number"
        min="1"
        :max="draft.cfg === undefined ? 4 : 150"
        autofocus
    /></label>
    <template v-if="draft.cfg !== undefined">
      <label
        >CFG<input v-model.number="draft.cfg" type="number" min="0" max="30" step="any"
      /></label>
      <label
        >取樣器
        <select v-model="draft.sampler_name">
          <option
            v-if="!options?.sampler_names.includes(settings.sampler_name!)"
            :value="settings.sampler_name"
            >{{ settings.sampler_name }}（原設定）</option
          >
          <option v-for="name in options?.sampler_names" :key="name" :value="name">{{
            name
          }}</option>
        </select>
      </label>
      <label
        >排程器
        <select v-model="draft.scheduler">
          <option
            v-if="!options?.schedulers.includes(settings.scheduler!)"
            :value="settings.scheduler"
            >{{ settings.scheduler }}（原設定）</option
          >
          <option v-for="name in options?.schedulers" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <p v-if="!reliable" class="footnote">取樣選項尚未確認，請先更新引擎選項。</p>
      <button type="button" class="secondary" :disabled="refreshing" @click="emit('refresh')">{{
        refreshing ? '更新中…' : '更新引擎選項'
      }}</button>
    </template>
    <p v-else class="footnote">Schnell 可使用 1–4 步，其他取樣參數固定。</p>
    <fieldset class="sampling-size">
      <legend>自訂尺寸</legend>
      <label
        >寬度<input
          v-model.number="draft.width"
          type="number"
          min="64"
          max="8192"
          :step="draft.cfg === undefined ? 16 : 8"
      /></label>
      <label
        >高度<input
          v-model.number="draft.height"
          type="number"
          min="64"
          max="8192"
          :step="draft.cfg === undefined ? 16 : 8"
      /></label>
    </fieldset>
    <p v-if="errors.length" role="alert">{{ errors.join(' ') }}</p>
    <button type="button" class="primary" :disabled="!!errors.length || refreshing" @click="apply"
      >套用取樣設定</button
    >
  </dialog>
</template>
<style scoped>
.compact-sampling {
  border-top: 1px solid var(--line);
  padding: 0 0 8px;
}
.sampling-trigger,
.quick-seed,
.sampling-drawer header,
.appearance {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sampling-trigger {
  width: 100%;
  font-size: 13px;
  background: none;
  color: var(--ink);
  padding: 0;
  min-height: 40px;
}
.sampling-trigger small {
  margin-left: auto;
  font-size: 12px;
  color: var(--ink2);
}
.sampling-trigger span {
  color: var(--accent);
  font-size: 20px;
}
.quick-seed label {
  flex: 1;
  min-width: 0;
}
.quick-seed input {
  min-width: 0;
  flex: 1;
  font-variant-numeric: tabular-nums;
}
.quick-seed button {
  width: 38px;
}
.compact-sampling [role='alert'],
.sampling-drawer [role='alert'] {
  color: var(--warm);
}
.sampling-drawer {
  width: min(400px, 100vw);
  height: 100dvh;
  max-height: 100dvh;
  margin: 0 0 0 auto;
  overflow-y: auto;
  border-radius: 0;
}
.sampling-drawer[open] {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.sampling-size {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  min-width: 0;
}
.sampling-size input {
  width: 100%;
  min-width: 0;
}
.sampling-drawer header {
  padding: 0;
  height: auto;
  min-height: 42px;
  justify-content: space-between;
  color: var(--ink);
}
.sampling-drawer h2 {
  margin: 0;
}
.sampling-drawer .primary {
  margin-top: auto;
}
</style>
