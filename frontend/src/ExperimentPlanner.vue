<script setup lang="ts">
import WorkspaceIllustration from './WorkspaceIllustration.vue'
import UiIcon from './UiIcon.vue'
import { apiText } from './apiClient'
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import type { CreationForm } from './creationSettings'
import type { ImportPreview } from './settingsTransfer'
import SavedExperimentPlans from './SavedExperimentPlans.vue'
import ExperimentResults from './ExperimentResults.vue'
import type {
  ComparisonPlan as Plan,
  ExperimentSuite as Suite,
  ExperimentVariant as Variant,
  SavedExperiment,
  ExperimentLoad,
} from './experimentSettings'
const props = defineProps<{
  settings: CreationForm
  dirty: boolean
  disabled?: boolean
  active?: boolean
}>()
const emit = defineEmits<{
  apply: [value: ImportPreview, experiment: ExperimentLoad | null]
  gallery: [jobId: string]
  state: [value: SavedExperiment]
}>()
const plannerOpen = ref(false)
const title = ref('插畫參數比較'),
  axis = ref('steps'),
  values = ref('[4, 8]'),
  caseIds = ref<string[]>([]),
  suiteId = ref('general-illustration'),
  targetLora = ref('')
const suite = ref<Suite | null>(null),
  plan = ref<Plan | null>(null),
  error = ref(''),
  message = ref(''),
  busy = ref(false)
const planDocument = ref('')
const previewBody = ref(''),
  exported = ref(''),
  exportedUrl = ref(''),
  loaded = ref<string[]>([])
let ticket = 0,
  controller: AbortController | null = null,
  suiteAbort: AbortController | null = null
const documentBusy = ref(false),
  savedRecord = ref<SavedExperiment | null>(null)
const blocked = computed(() => props.disabled || busy.value || documentBusy.value)
const isLoraAxis = computed(() => axis.value.startsWith('lora_strength_'))
const activeLoras = computed(() => props.settings.loras.filter((item) => item.enabled))
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value !== null && typeof value === 'object')
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map(
          (key) => JSON.stringify(key) + ':' + canonical((value as Record<string, unknown>)[key]),
        )
        .join(',') +
      '}'
    )
  return JSON.stringify(value) ?? 'null'
}
const changed = computed(
  () => plan.value && canonical(props.settings) !== canonical(plan.value.baseline),
)
function stop() {
  ++ticket
  controller?.abort()
  controller = null
  busy.value = false
}
function reset() {
  stop()
  plan.value = null
  savedRecord.value = null
  previewBody.value = ''
  planDocument.value = ''
  loaded.value = []
  message.value = ''
}
watch(
  () => JSON.stringify([title.value, axis.value, values.value, caseIds.value, targetLora.value]),
  reset,
)
async function loadSuite() {
  suiteAbort?.abort()
  const abort = new AbortController()
  suiteAbort = abort
  suite.value = null
  try {
    const response = await fetch('/api/experiments/suite?suite_id=' + suiteId.value, {
      signal: abort.signal,
    })
    if (!response.ok)
      throw new Error('固定測試集暫時無法讀取，請重新開啟頁面；仍可比較目前提示詞。')
    const value: Suite = await response.json()
    if (!abort.signal.aborted) suite.value = value
  } catch (e) {
    if (!abort.signal.aborted) error.value = e instanceof Error ? e.message : '讀取失敗。'
  }
}
watch(suiteId, () => {
  caseIds.value = []
  reset()
  error.value = ''
  void loadSuite()
})
onMounted(() => {
  void loadSuite()
})
onActivated(() => {
  if (!suite.value) void loadSuite()
})
onDeactivated(() => {
  stop()
  suiteAbort?.abort()
})
onBeforeUnmount(() => {
  stop()
  suiteAbort?.abort()
  if (exportedUrl.value) URL.revokeObjectURL(exportedUrl.value)
})
async function request(path: string, body: string, signal: AbortSignal) {
  return apiText('experiments/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal,
  })
}
async function preview() {
  if (blocked.value) return
  reset()
  error.value = ''
  const current = ticket,
    abort = new AbortController()
  controller = abort
  busy.value = true
  try {
    const parsed: unknown = JSON.parse(values.value)
    if (!Array.isArray(parsed))
      throw new Error('參數值需為 JSON 陣列，例如 [4, 8]；seed 用字串陣列。')
    const body = JSON.stringify({
      title: title.value,
      settings: props.settings,
      axis: axis.value,
      values: parsed,
      case_ids: caseIds.value,
      suite_id: suiteId.value,
      ...(isLoraAxis.value ? { target_lora: targetLora.value } : {}),
    })
    const raw = await request('preview', body, abort.signal)
    const value: Plan = JSON.parse(raw)
    if (current === ticket) {
      plan.value = value
      planDocument.value = raw
      plannerOpen.value = false
      previewBody.value = body
      message.value = '已建立比較預覽，尚未保存草稿或生成。'
    }
  } catch (e) {
    if (current === ticket && !abort.signal.aborted)
      error.value = e instanceof Error ? e.message : '預覽失敗。'
  } finally {
    if (current === ticket) {
      busy.value = false
      controller = null
    }
  }
}
function apply(variant: Variant) {
  if (blocked.value || !plan.value) return
  const record = savedRecord.value
  const experiment: ExperimentLoad | null = record
    ? JSON.parse(
        JSON.stringify({
          selection: {
            plan_id: record.id,
            plan_sha256: record.plan.plan_sha256,
            variant_id: variant.id,
          },
          plan_title: record.plan.title,
          archived: record.archived,
          settings: variant.settings,
        }),
      )
    : null
  emit(
    'apply',
    {
      bundle: {
        kind: 'model-atelier-creation',
        schema_version: 1,
        workflow_id: plan.value.workflow_id,
        settings: variant.settings,
        source_snapshot: null,
      },
      warnings: plan.value.warnings,
    },
    experiment,
  )
  if (!loaded.value.includes(variant.id)) loaded.value.push(variant.id)
  message.value = `已載入 ${variant.id} 為新草稿；${record ? '已帶入保存方案關聯。' : '這是未保存方案，生成不記錄比較關聯；請先保存，再重新載入這組。'}請檢查後另按生成。`
}
function rememberSaved(value: SavedExperiment) {
  if (plan.value?.plan_sha256 === value.plan.plan_sha256) savedRecord.value = value
  emit('state', value)
}
function savedChanged(value: SavedExperiment) {
  if (savedRecord.value?.id === value.id) savedRecord.value = value
  emit('state', value)
}
function archiveObserved(archived: boolean) {
  if (savedRecord.value) savedChanged({ ...savedRecord.value, archived })
}
function openPlan(value: Plan, record: SavedExperiment | null, document = '') {
  if (props.disabled || busy.value) return
  reset()
  plan.value = JSON.parse(JSON.stringify(value)) as Plan
  savedRecord.value = record
  planDocument.value = document
  plannerOpen.value = false
  error.value = ''
  message.value = '已載入保存／匯入方案的完整預覽；創作表單保持原值。每組仍需明確載入並生成。'
}
async function exportPlan() {
  if (blocked.value || !plan.value) return
  stop()
  const current = ticket,
    abort = new AbortController()
  controller = abort
  busy.value = true
  error.value = ''
  try {
    const body = previewBody.value
      ? JSON.stringify({
          ...JSON.parse(previewBody.value),
          expected_plan_sha256: plan.value.plan_sha256,
        })
      : planDocument.value || JSON.stringify(plan.value)
    const text = await request(previewBody.value ? 'export' : 'document-export', body, abort.signal)
    if (current !== ticket) return
    exported.value = text
    if (exportedUrl.value) URL.revokeObjectURL(exportedUrl.value)
    exportedUrl.value = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    message.value = '比較方案 JSON 已準備，請使用下方連結下載；未生成任何任務。'
  } catch (e) {
    if (current === ticket && !abort.signal.aborted)
      error.value = e instanceof Error ? e.message : '匯出失敗。'
  } finally {
    if (current === ticket) {
      busy.value = false
      controller = null
    }
  }
}
</script>
<template>
  <section class="experiment-workspace">
    <div class="page-intro"
      ><div
        ><h2><UiIcon name="experiments" :size="25" class="page-mark" />比較方案</h2
        ><p>固定其他條件，只改變一個設定，並排看差異。</p></div
      ><button class="primary" :disabled="blocked" @click="plannerOpen = !plannerOpen"
        ><UiIcon name="plus" :size="17" />建立比較方案</button
      ></div
    >
    <section v-if="plan" class="panel comparison-summary" aria-label="目前比較方案"
      ><h2>{{ plan.title }}</h2
      ><div class="comparison-chips"
        ><span>固定 Seed {{ plan.baseline.seed }}</span
        ><span>{{ plan.baseline.checkpoint }}</span
        ><span>{{ plan.baseline.width }} × {{ plan.baseline.height }}</span></div
      ></section
    >
    <ExperimentResults
      v-if="savedRecord"
      :record="savedRecord"
      :active="active !== false"
      :disabled="blocked"
      @apply="apply"
      @gallery="emit('gallery', $event)"
      @archived="archiveObserved"
    />
    <div v-else-if="plan" class="comparison-grid" aria-label="比較組別"
      ><article v-for="variant in plan.variants" :key="variant.id" class="variant"
        ><div class="comparison-card-heading"
          ><h3>{{ variant.value }}{{ plan.axis === 'steps' ? ' steps' : ' · ' + plan.axis }}</h3
          ><span class="chip">尚未生成</span></div
        ><div class="comparison-waiting"><UiIcon name="gallery" :size="30" />等待生成</div
        ><button
          class="secondary"
          :disabled="blocked"
          :aria-label="'載入比較設定 ' + variant.id"
          @click="apply(variant)"
          >載入這組設定</button
        ><p v-if="loaded.includes(variant.id)" class="footnote">已載入過；不代表已生成</p></article
      ></div
    >
    <div v-else-if="!plannerOpen" class="empty-state comparison-empty"
      ><WorkspaceIllustration kind="comparison" /><h2>尚未選擇比較方案</h2
      ><p>建立方案，或從已保存方案繼續比較。每組設定需明確載入後再生成。</p></div
    >
    <SavedExperimentPlans
      :plan="plan"
      :document="planDocument"
      :disabled="props.disabled || busy"
      @busy="documentBusy = $event"
      @open="openPlan"
      @saved="rememberSaved"
      @changed="savedChanged"
    />

    <details
      class="experiment-planner panel"
      :open="plannerOpen"
      @toggle="plannerOpen = ($event.target as HTMLDetailsElement).open"
      ><summary><UiIcon name="sliders" :size="18" />固定測試集與參數比較</summary>
      <p class="footnote"
        >支援 checkpoint 文生圖與單張圖生圖；圖生圖每組沿用同一輸入。一次一個參數、1–4 個值、最多 8
        次生成預覽；每個方案需分別載入並明確生成。</p
      >
      <div class="experiment-basics"
        ><div
          ><label for="experiment-title">比較名稱</label
          ><input id="experiment-title" v-model="title" maxlength="100" :disabled="blocked" /> </div
        ><div
          ><label for="experiment-axis">比較參數</label
          ><select id="experiment-axis" v-model="axis" :disabled="blocked"
            ><option value="steps">Steps</option
            ><option value="cfg">CFG</option
            ><option value="denoise" :disabled="settings.workflow_mode !== 'image2image'"
              >Denoise（圖生圖改動幅度）</option
            ><option value="seed">Seed（字串）</option
            ><option value="lora_strength_model">LoRA 模型強度</option
            ><option value="lora_strength_clip">LoRA CLIP 強度</option>
            <option value="checkpoint">Checkpoint 模型（同架構）</option>
            <option value="sampler_name">取樣器（Sampler）</option>
            <option value="scheduler">排程器（Scheduler）</option>
            <option value="prompt">正向提示詞／格式</option>
            <option value="negative_prompt">反向提示詞／格式</option></select
          ></div
        ></div
      >
      <p v-if="['prompt', 'negative_prompt'].includes(axis)" class="footnote">
        每個值是完整提示詞，逐項比較一般文字、標籤或模型建議格式；不自動加入作者標籤或改寫反向提示詞。
        正向比較請取消固定案例。此比較保存模型登記快照，仍需人工檢視原圖。
      </p>
      <p class="footnote" v-if="['checkpoint', 'sampler_name', 'scheduler'].includes(axis)">
        名稱使用字串陣列，例如 ["model-a.safetensors", "model-b.safetensors"]、["euler", "dpmpp_2m"]
        或 ["normal", "karras"]。模型比較需原引擎已登記的相同 SD 1.x／SDXL 架構；保存版本與 hash
        登記快照，其他設定保留。取樣器／排程器仍在生成前驗證，不自動替換。
      </p>
      <template v-if="isLoraAxis"
        ><label for="experiment-lora">要比較的已啟用 LoRA</label
        ><select id="experiment-lora" v-model="targetLora" :disabled="blocked"
          ><option value="">請選擇 LoRA</option
          ><option v-for="item in activeLoras" :key="item.name" :value="item.name">{{
            item.name
          }}</option></select
        ><p class="footnote"
          >每次只改這個 LoRA 的一種強度，其餘強度、啟用狀態與順序保留。沒有已啟用的 LoRA
          時，請先在創作設定加入。</p
        ></template
      >
      <label for="experiment-values">參數值（JSON 陣列）</label
      ><textarea
        id="experiment-values"
        v-model="values"
        rows="2"
        :disabled="blocked"
        aria-describedby="experiment-values-help"
      /><p id="experiment-values-help" class="footnote"
        >例如 [4, 8] 或 [1, 5]；Seed 用 ["9007199254740993", "18446744073709551615"]。Denoise 例如
        [0.3, 0.6]，範圍 0 至 1。LoRA 強度例如 [0.5, 1]；支援 -20 至
        20，但實際可用範圍仍由生成前的引擎檢查決定。重複值及超界會拒絕。</p
      >
      <fieldset :disabled="blocked"
        ><legend>固定案例（不選擇時沿用目前提示詞）</legend
        ><label for="experiment-suite">測試集</label
        ><select id="experiment-suite" v-model="suiteId"
          ><option value="general-illustration">通用插畫 v1</option
          ><option value="anime-illustration">動漫人物與場景 v1</option></select
        ><template v-if="suite"
          ><p class="footnote"
            >{{ suite.name }} · v{{ suite.version }} · 相同角色案例需人工比較，未接入角色鎖定。</p
          ><label v-for="item in suite.cases" :key="item.id" class="case-choice"
            ><input v-model="caseIds" type="checkbox" :value="item.id" :aria-label="item.name" />{{
              item.name
            }}<span v-if="item.character_key"> · {{ item.character_key }}</span></label
          ><details v-for="item in suite.cases" :key="item.id"
            ><summary>{{ item.name }}：提示詞與評估要點</summary><p>{{ item.prompt }}</p
            ><ul
              ><li v-for="check in item.checks" :key="check">{{ check }}</li></ul
            ></details
          ></template
        ></fieldset
      >
      <button type="button" class="secondary" :disabled="blocked" @click="preview"
        >預覽比較方案</button
      >
      <p v-if="error" role="alert" class="notice warning">{{ error }}</p
      ><p v-if="message" role="status" class="notice">{{ message }}</p>
      <details v-if="plan" class="comparison-metadata"
        ><summary>完整方案、固定條件與匯出</summary
        ><section aria-label="參數比較預覽"
          ><h3>預計 {{ plan.expected_job_count }} 次生成 · 每次 1 張</h3>
          <details v-if="plan.model_snapshots"
            ><summary>模型登記快照（非權重驗證）</summary>
            <p v-for="model in plan.model_snapshots" :key="model.name"
              >{{ model.name }} · 版本 {{ model.version }} · {{ model.architecture }} · SHA256
              {{ model.sha256 || '未知' }} · 原引擎 {{ model.engine_url }}</p
            >
            <p>模型登記變更後不能沿用原比較組提交；舊方案與已生成結果仍保留原快照。</p>
          </details>
          <p v-if="savedRecord" class="notice"
            >保存方案：{{ savedRecord.plan.title
            }}{{
              savedRecord.archived ? '（封存，先還原並重新載入）' : ''
            }}。載入這組後再明確生成，結果才會關聯。</p
          ><p v-else class="notice"
            >此預覽尚未關聯保存方案。先保存目前方案，再重新載入組別，可保留生成結果關聯。</p
          >
          <p v-if="dirty" class="notice warning"
            >目前有未保存變更；「載入這組設定」會取代目前表單，原已保存草稿及任務仍保留。</p
          >
          <p v-if="changed" class="footnote"
            >目前表單已更動；下面仍是原比較方案的完整快照。要使用新的基準設定，請重新預覽。</p
          >
          <p v-if="plan.baseline.workflow_mode === 'image2image'" class="footnote"
            >圖生圖來源：{{ plan.baseline.image_asset_id }} ·
            {{
              plan.baseline.reference_resize === 'fit' ? '等比補白' : '拉伸'
            }}；每組保留此輸入，生成前重新驗證素材。</p
          ><p v-if="plan.target_lora" class="footnote"
            >強度比較 LoRA：{{ plan.target_lora }}；原有順序保留。</p
          ><ul
            ><li v-for="warning in plan.warnings" :key="warning">{{ warning }}</li></ul
          ><p class="footnote"
            >方案 SHA256：{{ plan.plan_sha256
            }}<span v-if="plan.suite">
              · 測試集 v{{ plan.suite.version }} / {{ plan.suite.sha256 }}</span
            ></p
          >
          <button type="button" class="secondary" :disabled="blocked" @click="exportPlan"
            >匯出比較方案 JSON</button
          >
        </section></details
      >
      <a v-if="exportedUrl" :href="exportedUrl" download="model-atelier-comparison-plan.json"
        >下載上次匯出的比較方案</a
      ><details v-if="exported"
        ><summary>上次匯出的完整比較 JSON</summary><pre>{{ exported }}</pre>
      </details>
    </details>
  </section>
</template>
<style scoped>
.experiment-planner {
  margin: 20px 0;
  min-width: 0;
  font-size: 12px;
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
  color: var(--text-notice);
}
label {
  display: block;
  margin: 16px 0 8px;
}
input,
select,
textarea {
  box-sizing: border-box;
  width: 100%;
  font: inherit;
  padding: 10px;
}
textarea {
  background: var(--surface-input);
  color: var(--text-primary);
  border: 1px solid var(--border-control);
  border-radius: 7px;
  resize: vertical;
}
fieldset {
  margin: 18px 0;
  border: 1px solid var(--border-control);
  border-radius: 8px;
}
fieldset p {
  line-height: 1.7;
}
.case-choice {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.case-choice input {
  width: auto;
}
button {
  margin: 14px 0;
}
ul {
  padding-left: 20px;
  line-height: 1.8;
}
.variant {
  border: 1px solid var(--border-control);
  padding: 16px;
  border-radius: 8px;
  margin: 16px 0;
}
h3 {
  font-size: 14px;
}
h4 {
  font-size: 13px;
}
pre {
  max-height: 250px;
  overflow: auto;
  white-space: pre-wrap;
}
a {
  display: block;
  margin: 14px 0;
}
</style>
