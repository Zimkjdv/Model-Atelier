<script setup lang="ts">
import StudioUtilityBar from './StudioUtilityBar.vue'
import PromptConverter from './PromptConverter.vue'
import StudioArchitecture from './StudioArchitecture.vue'
import { useStudioPreferences } from './studioPreferences'
const display = useStudioPreferences()
import StudioPreview from './StudioPreview.vue'
import ResultStatus from './ResultStatus.vue'
import RecentResults from './RecentResults.vue'
import { provideResultStage } from './resultStage'
import {
  computed,
  inject,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  ref,
  watch,
} from 'vue'
import { api, ApiError } from './apiClient'
import { generationNavigation } from './generationNavigation'
import TextWorkbenchStatus from './TextWorkbenchStatus.vue'
import { submitOnce } from './generationRequest'
import { mergeJob, terminal, useJobEvents, type Job } from './jobEvents'
import {
  krea2PendingKey as pendingKey,
  krea2WorkflowId,
  newKrea2,
  type Krea2Form,
  type Krea2RestoredSettings,
  type Krea2Workflow,
  type Krea2Readiness,
} from './krea2Settings'
import type { SimpleTransfer } from './simpleCreation'
import { templateSelection } from './templateContext'
import { createRequestScope } from './requestScope'
import UiIcon from './UiIcon.vue'
import { useUnsavedChanges } from './unsavedChanges'

const props = defineProps<{
  restoreRequest?: { artworkId: string; token: number } | null
  simpleRequest?: SimpleTransfer | null
}>()
const emit = defineEmits<{ gallery: [jobId: string] }>()
type Draft = Krea2Form & { id: string; revision: number }
type Pending = Krea2Form & { request_id: string }
const stage = provideResultStage()
const recent = computed(() => jobs.value.filter((item) => item.status === 'completed').slice(0, 9))
const historyOpen = ref(false)
const historyList = ref<HTMLElement>()
function selectHistory(id: string) {
  stage.select(id, stage.selection.value.id === id ? stage.selection.value.index : 0)
  historyOpen.value = false
}
async function toggleHistory() {
  historyOpen.value = !historyOpen.value
  if (!historyOpen.value) return
  await nextTick()
  historyList.value?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
}

const nav = inject(generationNavigation, null)
const reads = createRequestScope()
const previews = createRequestScope()
const restores = createRequestScope()
const form = ref(newKrea2())
const baseline = ref(JSON.stringify(form.value))
const dirty = computed(() => JSON.stringify(form.value) !== baseline.value)
const randomSeed = ref(true)
const drafts = ref<Draft[]>([])
const draftId = ref('')
const engine = ref('')
const workflow = ref<Krea2Workflow | null>(null)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const previewError = ref('')
const preview = ref<{ jobId: string; settings: Krea2Form } | null>(null)
const jobs = ref<Job[]>([])
const focusedId = ref('')
const pending = ref<Pending | null>(null)
let active = false
let restoredToken = 0
let appliedSimpleToken = 0

useUnsavedChanges(dirty, busy)

const job = computed(() => jobs.value.find((item) => item.id === focusedId.value) || jobs.value[0])
const completed = computed(
  () =>
    jobs.value.find(
      (item) => item.id === stage.selection.value.id && item.status === 'completed',
    ) ||
    (job.value?.status === 'completed'
      ? job.value
      : jobs.value.find((item) => item.status === 'completed')),
)
const seedValid = computed(
  () => /^[0-9]{1,20}$/.test(form.value.seed) && BigInt(form.value.seed) < 2n ** 64n,
)
const checking = ref(false)
const readError = ref('')
const readiness = ref<Krea2Readiness>()
const componentProblem = computed(() => {
  if (checking.value) return '正在檢查模型元件…'
  if (readError.value) return readError.value
  const status = readiness.value
  if (!status || status.id !== workflow.value?.id || status.engine_url !== engine.value)
    return '無法確認目前引擎的 Krea 2 元件，請重新檢查。'
  if (!status.ready) return status.message || 'Krea 2 元件未就緒。'
  return ''
})
const validSize = computed(() =>
  workflow.value?.sizes.some(([w, h]) => w === form.value.width && h === form.value.height),
)
const ready = computed(
  () => !!workflow.value && !!engine.value && form.value.engine_url === engine.value,
)
const canGenerate = computed(
  () =>
    ready.value &&
    !componentProblem.value &&
    validSize.value &&
    !!form.value.prompt.trim() &&
    (randomSeed.value || seedValid.value) &&
    !busy.value &&
    !pending.value &&
    !(job.value && !terminal(job.value)),
)
const size = computed(() => `${form.value.width}×${form.value.height}`)

function message(cause: unknown) {
  return cause instanceof Error ? cause.message : '操作失敗，請重新整理。'
}

function rememberJob(value: Job) {
  jobs.value = [
    mergeJob(
      jobs.value.find((item) => item.id === value.id),
      value,
    ),
    ...jobs.value.filter((item) => item.id !== value.id),
  ]
  focusedId.value = value.id
}

async function loadJobs() {
  const result = await api<{ items: Job[] }>('library/jobs?workflow=krea2&limit=40')
  if (!active) return
  const incoming = result.items.map((item) =>
    mergeJob(
      jobs.value.find((old) => old.id === item.id),
      item,
    ),
  )
  jobs.value = [
    ...incoming,
    ...jobs.value.filter((old) => !incoming.some((item) => old.id === item.id)),
  ]
}
useJobEvents(jobs, loadJobs, () => !nav?.drawerOpen.value)

async function load() {
  const request = reads.begin()
  checking.value = true
  readError.value = ''
  readiness.value = undefined
  try {
    const [current, description, records] = await Promise.all([
      api<{ comfy_url: string }>('settings', 'GET', undefined, request.signal),
      api<Krea2Workflow>('krea2/workflow', 'GET', undefined, request.signal),
      api<Draft[]>('krea2/drafts', 'GET', undefined, request.signal),
    ])
    if (!request.isCurrent()) return
    if (description.id !== krea2WorkflowId) throw new Error('Krea 2 流程版本不相容。')
    engine.value = current.comfy_url
    workflow.value = description
    drafts.value = records
    if (!form.value.engine_url) {
      form.value.engine_url = engine.value
      baseline.value = JSON.stringify({
        ...JSON.parse(baseline.value),
        engine_url: engine.value,
      })
    }
    const status = await api<Krea2Readiness>('krea2/readiness', 'GET', undefined, request.signal)
    if (request.isCurrent()) readiness.value = status
  } catch (cause) {
    if (request.isCurrent() && !request.signal.aborted) readError.value = message(cause)
  } finally {
    if (request.isCurrent()) checking.value = false
  }
}

function chooseSize(event: Event) {
  const [width, height] = (event.target as HTMLSelectElement).value.split('×').map(Number)
  if (width && height) Object.assign(form.value, { width, height })
}

function confirmReplace() {
  return !dirty.value || window.confirm('目前的 Krea 2 草稿尚未保存。要載入另一組設定嗎？')
}

function apply(value: Krea2Form, id = '', saved = false) {
  const { workflow_id, engine_url, title, prompt, seed, width, height, template_selection } = value
  form.value = {
    workflow_id,
    engine_url,
    title,
    prompt,
    seed,
    width,
    height,
    ...(template_selection ? { template_selection } : {}),
  }
  randomSeed.value = false
  draftId.value = id
  if (saved) baseline.value = JSON.stringify(form.value)
  notice.value = '已載入設定。'
}

function restoredForm(result: Krea2RestoredSettings) {
  const selection = templateSelection(result.template_context)
  return { ...result.settings, ...(selection ? { template_selection: selection } : {}) }
}

function applySimpleRequest() {
  const request = props.simpleRequest
  if (!active || !request || request.token === appliedSimpleToken || busy.value) return
  appliedSimpleToken = request.token
  const { settings } = request
  if (!('workflow_id' in settings) || settings.workflow_id !== krea2WorkflowId) return
  if (pending.value || !confirmReplace()) return
  apply({
    ...settings,
    ...(request.templateSelection ? { template_selection: request.templateSelection } : {}),
  })
  error.value = ''
  notice.value = '簡易配方已帶入 Krea 2 工作台。'
}

function resetForm() {
  restores.cancel()
  restoredToken = props.restoreRequest?.token || 0
  apply(newKrea2(engine.value), '', true)
  randomSeed.value = true
  error.value = ''
  notice.value = '已還原 Krea 2 文字創作設定。'
}
function newDraft() {
  if (confirmReplace()) resetForm()
}
function chooseDraft(event: Event) {
  const select = event.target as HTMLSelectElement
  const selected = drafts.value.find((item) => item.id === select.value)
  if (selected && confirmReplace()) apply(selected, selected.id, true)
  else select.value = draftId.value
}

async function saveDraft(asNew = false) {
  if (busy.value || !form.value.engine_url || !seedValid.value) return
  const saved = asNew ? undefined : drafts.value.find((item) => item.id === draftId.value)
  const payload = { ...form.value }
  busy.value = true
  error.value = ''
  try {
    const value = saved
      ? await api<Draft>('krea2/drafts/' + saved.id, 'PUT', {
          ...payload,
          revision: saved.revision,
        })
      : await api<Draft>('krea2/drafts', 'POST', payload)
    drafts.value = [value, ...drafts.value.filter((item) => item.id !== value.id)]
    draftId.value = value.id
    baseline.value = JSON.stringify(payload)
    notice.value = '草稿已保存。'
  } catch (cause) {
    error.value = message(cause)
  } finally {
    busy.value = false
  }
}

function clearPending() {
  localStorage.removeItem(pendingKey)
  pending.value = null
}

async function send(original: Pending) {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    const value = await submitOnce<Job>({ path: 'krea2/generate', body: original }, clearPending)
    stage.select('')
    rememberJob(value)
  } catch (cause) {
    error.value = message(cause)
    if (
      cause instanceof ApiError &&
      cause.detail &&
      typeof cause.detail === 'object' &&
      'job_id' in cause.detail &&
      cause.detail.job_id === original.request_id
    ) {
      const saved = await api<Job>('jobs/' + original.request_id).catch(() => null)
      if (saved) rememberJob(saved)
    }
  } finally {
    busy.value = false
    nav?.refreshOverview()
  }
}

function generate() {
  if (!canGenerate.value) return
  const seed = randomSeed.value
    ? crypto.getRandomValues(new BigUint64Array(1))[0].toString()
    : BigInt(form.value.seed).toString()
  const original = { ...form.value, seed, request_id: crypto.randomUUID() }
  try {
    localStorage.setItem(pendingKey, JSON.stringify(original))
    pending.value = original
  } catch {
    error.value = '無法保存原請求 ID，請檢查瀏覽器儲存空間。'
    return
  }
  void send(original)
}

async function refreshJob() {
  const id = job.value?.id
  if (!id || busy.value) return
  try {
    rememberJob(await api<Job>('jobs/' + id + '/refresh', 'POST'))
    error.value = ''
  } catch (cause) {
    error.value = message(cause)
  }
}

async function loadPreview(id = completed.value?.id) {
  if (!active || !id || preview.value?.jobId === id) return
  const request = previews.begin()
  previewError.value = ''
  preview.value = null
  try {
    const original = await api<Krea2RestoredSettings>(
      'krea2/jobs/' + id + '/creation-settings',
      'GET',
      undefined,
      request.signal,
    )
    if (request.isCurrent() && id === completed.value?.id)
      preview.value = { jobId: id, settings: restoredForm(original) }
  } catch (cause) {
    if (request.isCurrent() && !request.signal.aborted) previewError.value = message(cause)
  }
}

function reuseResult(id: string) {
  if (preview.value?.jobId === id && confirmReplace()) apply(preview.value.settings)
}

async function restoreArtwork() {
  const target = props.restoreRequest
  if (!active || !target || target.token === restoredToken) return
  if (!confirmReplace()) {
    restoredToken = target.token
    return
  }
  const request = restores.begin()
  try {
    const result = await api<Krea2RestoredSettings>(
      'krea2/artworks/' + target.artworkId + '/creation-settings',
      'GET',
      undefined,
      request.signal,
    )
    if (request.isCurrent()) {
      restoredToken = target.token
      apply(restoredForm(result))
    }
  } catch (cause) {
    if (request.isCurrent() && !request.signal.aborted) error.value = message(cause)
  }
}

watch(
  () => props.restoreRequest,
  () => void restoreArtwork(),
  { flush: 'post' },
)
watch([() => props.simpleRequest, busy], applySimpleRequest, { flush: 'post' })
watch(
  () => completed.value?.id,
  (id) => void loadPreview(id),
)
watch(
  () => nav?.target.value,
  (target) => {
    if (target?.job.workflow_id === krea2WorkflowId) {
      stage.select('')
      rememberJob(target.job)
    }
  },
)

onActivated(() => {
  active = true
  try {
    pending.value = JSON.parse(localStorage.getItem(pendingKey) || 'null')
  } catch {
    error.value = '無法讀取原請求，請檢查瀏覽器儲存。'
  }
  applySimpleRequest()
  const target = nav?.target.value?.job
  if (target?.workflow_id === krea2WorkflowId && !focusedId.value) rememberJob(target)
  void load()
  if (nav?.drawerOpen.value)
    void loadJobs().catch((cause) => {
      if (active) error.value = message(cause)
    })
  void loadPreview()
  void restoreArtwork()
})
onDeactivated(() => {
  active = false
  reads.cancel()
  previews.cancel()
  restores.cancel()
})
onBeforeUnmount(() => {
  reads.dispose()
  previews.dispose()
  restores.dispose()
})
</script>

<template>
  <section class="krea-workspace" aria-label="Krea 2 創作工作台">
    <form class="krea-settings" @submit.prevent="generate">
      <div
        class="krea-settings-scroll text-settings-scroll"
        tabindex="0"
        role="region"
        aria-label="Krea 2 設定"
      >
        <h2 :class="{ 'sr-only': display.value.uiStyle === 'essential' }">Krea 2 Turbo</h2>
        <StudioArchitecture model="Krea 2 Turbo" detail="Krea 2 · 僅文字創作 · 固定取樣" />
        <PromptConverter
          editor-id="krea-prompt"
          :current-prompt="form.prompt"
          :context-key="JSON.stringify([form.engine_url, form.workflow_id, draftId])"
          :disabled="busy || !!pending"
          @apply="form.prompt = $event"
        >
          <textarea
            id="krea-prompt"
            aria-describedby="krea-prompt-hint"
            v-model="form.prompt"
            rows="7"
            maxlength="20000"
            placeholder="描述主體、構圖、光線或畫風"
          />
        </PromptConverter>
        <div
          v-if="display.value.uiStyle === 'essential'"
          class="krea-sizes"
          role="group"
          aria-label="比例與尺寸"
        >
          <button
            v-for="[width, height] in workflow?.sizes"
            type="button"
            class="secondary"
            :key="width + 'x' + height"
            :aria-pressed="form.width === width && form.height === height"
            @click="Object.assign(form, { width, height })"
          >
            <span
              :style="{
                aspectRatio: String(width / height),
                width: width >= height ? '26px' : 'auto',
                height: width < height ? '26px' : 'auto',
              }"
            ></span>
            {{ width }} × {{ height }}
          </button>
        </div>
        <p v-if="workflow && !validSize" role="alert"
          >原尺寸 {{ size }} 不在流程清單內，請重新選擇。</p
        >
        <div class="krea-row">
          <label v-if="display.value.uiStyle === 'advanced'" class="krea-field">
            比例與尺寸
            <select :value="size" :disabled="!workflow" @change="chooseSize">
              <option
                v-for="[width, height] in workflow?.sizes || []"
                :key="`${width}×${height}`"
                :value="`${width}×${height}`"
              >
                {{ width === height ? '方幅' : width < height ? '直幅' : '橫幅' }}
                · {{ width }} × {{ height }}
              </option>
            </select>
          </label>
          <label class="krea-field">
            Seed 模式
            <select v-model="randomSeed">
              <option :value="true">隨機</option>
              <option :value="false">固定</option>
            </select>
          </label>
        </div>
        <label v-if="!randomSeed" class="krea-field">
          固定 seed
          <input
            v-model="form.seed"
            inputmode="numeric"
            maxlength="20"
            :aria-invalid="!seedValid"
          />
          <span v-if="!seedValid" class="muted">請輸入 0 至 18446744073709551615。</span>
        </label>
        <div class="krea-readiness">
          <p v-if="workflow && display.value.uiStyle === 'essential'"
            >固定取樣 · {{ workflow.sampling.steps }} 步 · CFG {{ workflow.sampling.cfg }} ·
            {{ workflow.sampling.sampler_name }}／{{ workflow.sampling.scheduler }}</p
          >
          <div
            ><span role="status">{{ componentProblem || '模型元件已就緒' }}</span>
            <button type="button" class="text-button" :disabled="checking || busy" @click="load"
              >重新檢查</button
            ></div
          >
        </div>
        <StudioUtilityBar
          v-if="display.value.uiStyle === 'essential'"
          draft-label="Krea 2 草稿"
          scope="Krea 2 的提示詞、比例、尺寸、Seed 模式與數值、名稱及配方關聯"
          :locked="busy || !!pending"
          @reset="resetForm"
        />
        <details class="krea-details studio-validation">
          <summary>取樣與模型元件</summary>
          <p>僅支援文字創作，取樣與元件固定。實際可用性依目前引擎回報。</p>
          <template v-if="workflow">
            <p>
              {{ workflow.sampling.steps }} 步 · CFG {{ workflow.sampling.cfg }} ·
              {{ workflow.sampling.sampler_name }}／{{ workflow.sampling.scheduler }}
            </p>
            <ul>
              <li v-for="component in workflow.components" :key="component.name">
                {{ component.name }}
              </li>
            </ul> </template
          ><p v-else>尚未取得 Krea 2 流程資料。</p>
        </details>
        <details class="krea-details krea-drafts">
          <summary>草稿</summary>
          <p>此流程可保存及載入本機草稿，尚不支援一般設定交換。</p>
          <button type="button" class="secondary" :disabled="busy || !!pending" @click="newDraft"
            >新建 Krea 2 草稿</button
          >
          <label class="krea-field">草稿標題<input v-model="form.title" maxlength="100" /></label>
          <label v-if="drafts.length" class="krea-field">
            載入草稿
            <select :value="draftId" @change="chooseDraft">
              <option value="" disabled>選擇草稿</option>
              <option v-for="record in drafts" :key="record.id" :value="record.id">
                {{ record.title }}
              </option>
            </select>
          </label>
          <div class="krea-actions">
            <button
              type="button"
              class="secondary"
              :disabled="busy || !seedValid || !form.engine_url"
              @click="saveDraft()"
            >
              保存草稿
            </button>
            <button
              v-if="draftId"
              type="button"
              class="secondary"
              :disabled="busy || !seedValid"
              @click="saveDraft(true)"
            >
              另存新草稿
            </button>
          </div>
        </details>
        <p v-if="engine && engine !== form.engine_url" class="notice warning">
          作品使用 {{ form.engine_url }}。請確認目前的引擎設定。
          <button type="button" class="secondary" @click="form.engine_url = engine">
            使用目前引擎
          </button>
        </p>
      </div>
      <footer class="krea-submit">
        <p v-if="error || job?.error" class="krea-feedback" role="alert">
          {{ error || job?.error }}
        </p>
        <TextWorkbenchStatus
          :job="job"
          :waiting="pending ? (busy ? '提交中' : '提交待確認') : undefined"
        >
          <button
            v-if="job && !terminal(job) && !pending"
            type="button"
            class="secondary"
            @click="refreshJob"
          >
            查詢狀態
          </button>
        </TextWorkbenchStatus>
        <button
          v-if="pending"
          type="button"
          class="primary"
          :disabled="busy"
          @click="send(pending)"
        >
          恢復原請求
        </button>
        <button
          v-else
          type="submit"
          class="primary"
          :disabled="!canGenerate"
          aria-keyshortcuts="Control+Enter"
        >
          <UiIcon name="play" /> 生成一張 <kbd aria-hidden="true">Ctrl + Enter</kbd>
        </button>
      </footer>
    </form>
    <section class="krea-preview" aria-label="Krea 2 成圖預覽">
      <p v-if="notice" role="status">{{ notice }}</p>
      <StudioPreview
        krea
        text-workbench
        title="Krea 2 Turbo"
        :job="completed || job"
        :width="form.width"
        :height="form.height"
        :seed="preview?.jobId === completed?.id ? preview?.settings.seed : undefined"
        @gallery="emit('gallery', $event)"
        @reuse="reuseResult"
      />
      <div v-if="previewError" class="krea-preview-error">
        <p role="alert">{{ previewError }}</p>
        <button type="button" class="secondary" @click="loadPreview()">重新讀取設定</button>
      </div>
      <div v-if="recent.length" class="generation-statusbar">
        <strong class="recent-title"
          ><UiIcon name="history" :size="16" />近期生成
          <ResultStatus :latest="job" :shown="completed" :pending="!!pending"
        /></strong>
        <button
          type="button"
          class="text-button show-history"
          :aria-expanded="historyOpen"
          @click="toggleHistory"
          >查看全部 <UiIcon name="arrow" :size="14"
        /></button>
        <RecentResults :jobs="recent" :active-id="completed?.id" />
      </div>
      <div v-if="historyOpen" ref="historyList" class="krea-history">
        <button
          v-for="item in jobs.filter((entry) => entry.status === 'completed')"
          :key="item.id"
          class="secondary"
          :aria-pressed="item.id === completed?.id"
          @click="selectHistory(item.id)"
          >{{ new Date(item.created_at).toLocaleString() }} · {{ item.id }}</button
        >
      </div>
    </section>
  </section>
</template>

<style scoped>
.krea-workspace {
  display: grid;
  grid-template-columns: clamp(18rem, 30%, 25rem) minmax(0, 1fr);
  height: clamp(36rem, calc(100dvh - 13rem), 65rem);
  gap: 1rem;
  margin: 0 1rem 1rem;
}
.krea-settings,
.krea-preview {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--panel);
}
.krea-settings-scroll {
  min-height: 0;
  overflow: auto;
  padding: 1rem;
  flex: 1;
}
.krea-workspace h2 {
  margin: 0;
  font-size: 1.1rem;
}
.krea-field {
  display: grid;
  align-content: start;
  gap: 0.45rem;
  margin-top: 1rem;
  font-weight: 600;
}
.krea-field :is(input, select, textarea) {
  min-width: 0;
  width: 100%;
  padding: 0.55rem 0.6rem;
}
.krea-field textarea {
  min-height: 8rem;
  resize: vertical;
  line-height: 1.6;
}
#app .krea-sizes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(98px, 100%), 1fr));
  gap: 6px;
}
#app .atelier-shell .krea-sizes button {
  flex-direction: column;
  padding: 8px 2px;
  gap: 6px;
  font-size: 12px;
}
#app .atelier-shell .krea-sizes button[aria-pressed='true'] {
  background: var(--asoft);
  color: var(--accent);
  border-color: var(--accent);
}
.krea-sizes span {
  border: 1.5px solid currentColor;
  border-radius: 3px;
}
.krea-readiness {
  margin-top: 12px;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.krea-readiness p {
  margin: 0;
}
.krea-readiness div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.krea-readiness button {
  flex: none;
}
.krea-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.7rem;
}
.krea-details {
  margin-top: 1rem;
  padding-top: 0.8rem;
  border-top: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.krea-details summary {
  cursor: pointer;
}
.krea-details ul {
  padding-left: 1.2rem;
  color: var(--text-muted);
  font-size: 0.83rem;
}
.krea-submit {
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--line);
}
.krea-submit .primary {
  width: 100%;
  justify-content: center;
  margin-top: 0.55rem;
  min-height: 2.7rem;
}
.krea-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}
.krea-details .krea-actions {
  margin-top: 0.75rem;
}
.krea-feedback,
.krea-preview-error {
  color: var(--text-warning);
  overflow-wrap: anywhere;
}
.krea-feedback {
  max-height: 5.5rem;
  overflow: auto;
  margin: 0 0 0.5rem;
  font-size: 0.85rem;
}
.krea-preview-error {
  padding: 0.65rem 1rem;
}
.krea-history {
  display: grid;
  gap: 8px;
  overflow-wrap: anywhere;
}
@media (max-width: 780px) {
  .krea-workspace {
    height: auto;
    grid-template-columns: minmax(0, 1fr);
  }
  .krea-settings-scroll {
    max-height: 58dvh;
  }
  .krea-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
