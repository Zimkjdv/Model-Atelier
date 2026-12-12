<script setup lang="ts">
import JobControls from './JobControls.vue'
import DialogAppearance from './DialogAppearance.vue'
import { useStudioPreferences } from './studioPreferences'
import { recentPreviews } from './recentPreviews'
import { useResultStage } from './resultStage'
import UiIcon from './UiIcon.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { apiJson } from './apiClient'
import { createRequestScope } from './requestScope'
import { generationFamily, jobStatusLabels } from './generationNavigation'
import { mergeJob, terminal, useJobEvents, type Job } from './jobEvents'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  locate: [job: Job]
  gallery: [id: string, artworkId?: string]
}>()
const display = useStudioPreferences()
const uid = useId()
const acting = ref('')
const actionError = ref('')
const stage = useResultStage()
const failedImages = ref(new Set<string>())
const dialog = ref<HTMLDialogElement>()
const trigger = ref<HTMLButtonElement>()
const refreshButton = ref<HTMLButtonElement>()
const pagination = ref<HTMLElement>()
const jobs = ref<Job[]>([])
const recent = ref<Job[]>([])
function outputs(job: Job) {
  return stage.manifests.get(job.id)?.items
}
function savedOutputs(job: Job) {
  return outputs(job)?.filter((item) => item.saved && item.artwork_id) || []
}
const thumbnails = computed(() => {
  const urls = new Map<string, string>()
  for (const { job, output } of stage.entries.value) {
    if (!output?.artwork_id || !output.thumbnail_available || urls.has(job.id)) continue
    const url = '/api/artworks/' + output.artwork_id + '/image?thumbnail=true'
    if (!failedImages.value.has(url)) urls.set(job.id, url)
  }
  for (const [key, url] of recentPreviews) {
    const id = key.split(':')[0]
    if (!urls.has(id) && !failedImages.value.has(url)) urls.set(id, url)
  }
  return urls
})
const total = ref<number | null>(null)
const badgeTotal = ref<number | null>(null)
const page = ref(1)
const limit = ref(20)
const error = ref('')
const loading = ref(false)
const reads = createRequestScope()
const activeJobs = computed(() => jobs.value.filter((job) => !terminal(job)))
const settled = computed(() => jobs.value.length - activeJobs.value.length)
const count = computed(() => (total.value === null ? null : total.value - settled.value))
const lastPage = computed(() => Math.max(page.value, Math.ceil((count.value ?? 0) / limit.value)))
const groups = computed(() => [
  { label: '未完成任務', items: activeJobs.value },
  { label: '最近結束的任務', items: recent.value },
])
const familyLabels = {
  checkpoint: 'Checkpoint',
  inpaint: '局部修補',
  control: '結構引導',
  reference: '風格／角色參考',
  flux: 'FLUX 文生圖',
  'flux-addon': 'FLUX LoRA／圖生圖',
  krea2: 'Krea 2 Turbo',
}

async function load(target: number | 'last' | 'count', reloadImages = false) {
  if (document.visibilityState !== 'visible') return
  const request = reads.begin()
  loading.value = true
  try {
    if (target === 'count') {
      const response = await apiJson<{ active_total: number }>('library/jobs/active-count', {
        signal: request.signal,
      })
      if (request.isCurrent()) badgeTotal.value = response.active_total
      return
    }
    const response = await apiJson<{
      items: Job[]
      active_total: number
      active_page: number
      active_limit: number
    }>('library/jobs/overview?active_page=' + target, { signal: request.signal })
    if (!request.isCurrent()) return
    const previous = new Map(jobs.value.map((item) => [item.id, item]))
    jobs.value = response.items
      .filter((item) => !terminal(item))
      .map((item) => mergeJob(previous.get(item.id), item))
    if (reloadImages) {
      failedImages.value.clear()
      stage.populate([])
    }
    recent.value = response.items.filter(terminal)
    total.value = response.active_total
    badgeTotal.value = count.value
    page.value = response.active_page
    limit.value = response.active_limit
    error.value = ''
  } catch (cause) {
    if (request.isCurrent() && target !== 'count')
      error.value = cause instanceof Error ? cause.message : '暫時無法讀取任務清單。'
  } finally {
    if (request.isCurrent()) loading.value = false
  }
}

async function refresh() {
  if (!loading.value) await load(props.open ? page.value : 'count')
}

function reloadOverview() {
  if (!loading.value) void load(page.value, true)
}

async function control(job: Job, action: 'cancel' | 'stop') {
  if (acting.value) return
  acting.value = job.id
  actionError.value = ''
  try {
    const updated = await apiJson<Job>('jobs/' + job.id + '/' + action, { method: 'POST' })
    if (updated.id === job.id)
      jobs.value = jobs.value.map((item) => (item.id === job.id ? mergeJob(item, updated) : item))
  } catch (cause) {
    actionError.value =
      job.id.slice(0, 8) +
      ' · ' +
      (cause instanceof Error ? cause.message : '無法確認操作結果，請查閱原任務。')
  } finally {
    if (props.open) await load(page.value)
    else await refresh()
    acting.value = ''
  }
}

async function turnPage(target: number | 'last') {
  if (loading.value || target === page.value) return
  if (target === 'last' ? page.value >= lastPage.value : target < 1 || target > lastPage.value)
    return
  await load(target)
}

function cancelRead() {
  reads.cancel()
  loading.value = false
}

watch(
  () => props.open,
  (open) => {
    cancelRead()
    if (open) dialog.value?.showModal()
    else {
      dialog.value?.close()
      void refresh()
    }
  },
  { flush: 'sync' },
)

const { connections, visible, reconnect } = useJobEvents(jobs, refresh, () => props.open)
// Read only result manifests for this page. Closing the drawer cancels pending reads.
watch(recent, (items) => {
  if (visible.value) stage.populate(items.filter((job) => job.status === 'completed'))
})
watch(visible, (shown) => {
  if (!shown) {
    stage.populate([])
    failedImages.value.clear()
  }
})
watch(settled, (value) => {
  if (value && props.open) {
    badgeTotal.value = count.value
    if (!acting.value) void refresh()
  }
})
watch(lastPage, async (value) => {
  if (value !== 1 || !pagination.value?.contains(document.activeElement)) return
  await nextTick()
  if (props.open) refreshButton.value?.focus()
})

let timer: ReturnType<typeof setInterval> | undefined
function visibilityChanged() {
  clearInterval(timer)
  if (document.visibilityState === 'visible') {
    if (!props.open) void refresh()
    timer = setInterval(() => void refresh(), 15000)
  } else {
    cancelRead()
  }
}
onMounted(() => {
  document.addEventListener('visibilitychange', visibilityChanged)
  visibilityChanged()
})
onBeforeUnmount(() => {
  reads.dispose()
  clearInterval(timer)
  document.removeEventListener('visibilitychange', visibilityChanged)
})
function close(restoreFocus = true) {
  dialog.value?.close()
  cancelRead()
  emit('update:open', false)
  if (restoreFocus) trigger.value?.focus()
}
defineExpose({ refresh, close })
</script>

<template>
  <button
    ref="trigger"
    class="secondary task-drawer-trigger"
    type="button"
    aria-haspopup="dialog"
    :aria-controls="open ? uid : undefined"
    :aria-expanded="open"
    @click="emit('update:open', true)"
    ><UiIcon name="queue" :size="17" />任務抽屜<span
      v-if="badgeTotal !== null"
      class="task-count"
      :aria-label="badgeTotal + ' 個未完成任務'"
      >{{ badgeTotal }}</span
    ></button
  >
  <dialog
    :id="uid"
    ref="dialog"
    class="task-drawer"
    :aria-labelledby="uid + '-title'"
    @cancel.prevent="close()"
    @click.self="close()"
  >
    <div class="task-drawer-content">
      <header>
        <div>
          <h2 :id="uid + '-title'"><UiIcon name="queue" :size="21" />生成任務</h2>
          <p v-if="count !== null">{{ count }} 個未完成</p>
        </div>
        <button type="button" class="secondary" autofocus @click="close()">關閉</button>
      </header>
      <div class="task-drawer-actions">
        <DialogAppearance v-if="open" />
        <button
          ref="refreshButton"
          type="button"
          class="secondary"
          :aria-disabled="loading"
          @click="reloadOverview"
          ><UiIcon name="refresh" :size="16" />更新任務清單</button
        >
        <button
          v-if="jobs.some((job) => connections[job.id]?.state === 'offline')"
          type="button"
          class="secondary"
          @click="reconnect"
          >重新連線進度</button
        >
      </div>
      <div v-if="actionError" class="notice warning" role="alert">
        <p>{{ actionError }}</p>
        <button type="button" class="secondary" @click="actionError = ''">知道了</button>
      </div>
      <p v-if="error" class="notice warning" role="alert">{{ error }} 已顯示的資料可能已過期。</p>
      <p v-if="total === null && !error" role="status">正在讀取任務…</p>
      <p class="no-tasks" v-if="total === 0 && !recent.length"
        ><UiIcon name="queue" :size="28" />尚無生成任務。</p
      >
      <nav v-if="lastPage > 1" ref="pagination" aria-label="未完成任務分頁">
        <p role="status">未完成任務第 {{ page }}／{{ lastPage }} 頁</p>
        <div class="task-drawer-actions">
          <button
            type="button"
            class="secondary"
            :aria-disabled="loading || page === 1"
            @click="turnPage(page - 1)"
            >上一頁</button
          >
          <button
            type="button"
            class="secondary"
            :aria-disabled="loading || page === lastPage"
            @click="turnPage(page + 1)"
            >下一頁</button
          >
          <button
            type="button"
            class="secondary"
            :aria-disabled="loading || page === lastPage"
            @click="turnPage('last')"
            >最早一頁</button
          >
        </div>
      </nav>
      <template v-for="group in groups" :key="group.label">
        <template v-if="group.items.length">
          <h3>{{ group.label }}</h3>
          <ul class="task-list" :aria-label="group.label">
            <li v-for="job in group.items" :key="job.id" :data-task-id="job.id">
              <div class="task-summary">
                <div v-if="job.status === 'completed'" class="task-thumbnail">
                  <img
                    v-if="visible && thumbnails.has(job.id)"
                    :src="thumbnails.get(job.id)"
                    loading="lazy"
                    alt="生成結果縮圖"
                    @error="
                      failedImages.add(($event.target as HTMLImageElement).getAttribute('src')!)
                    "
                  />
                  <template v-else><UiIcon name="gallery" :size="18" />無縮圖</template>
                </div>
                <div>
                  <strong class="job-state" :data-status="job.status">{{
                    jobStatusLabels[job.status] || job.status
                  }}</strong>
                  · {{ familyLabels[generationFamily(job)] }}
                  <p>{{ job.checkpoint }} · {{ job.id.slice(0, 8) }}</p>
                </div>
              </div>
              <template v-if="!terminal(job)">
                <p v-if="job.status === 'queued'">已排隊，等待原引擎開始生成。</p>
                <p v-else-if="job.status === 'unknown'" class="task-error"
                  >提交結果尚未確認，請查閱原任務，避免重複送出。</p
                >
                <p v-else-if="job.status === 'running' && !job.progress">等待引擎回報節點進度。</p>
                <template v-if="job.status === 'running' && job.progress">
                  <p
                    >目前節點 {{ job.progress.node
                    }}<template v-if="job.progress.percent != null">
                      · {{ job.progress.percent }}%</template
                    ></p
                  >
                  <progress
                    v-if="job.progress.percent != null"
                    :value="job.progress.percent"
                    max="100"
                    :aria-label="'任務 ' + job.id + ' 進度'"
                  ></progress>
                </template>
                <p
                  v-if="
                    connections[job.id]?.state === 'offline' ||
                    connections[job.id]?.state === 'reconnecting'
                  "
                  >進度連線中斷，顯示最後一次回報。</p
                >
              </template>
              <p v-if="job.status === 'failed'" class="task-error"
                >{{ job.failure_info?.title || '生成失敗' }}，可前往原任務載入原設定。</p
              >
              <p v-if="acting === job.id" role="status">正在核對原任務狀態…</p>
              <div class="task-drawer-actions">
                <JobControls
                  v-if="open && !terminal(job)"
                  :job="job"
                  :busy="!!acting"
                  @cancel="control(job, 'cancel')"
                  @stop="control(job, 'stop')"
                />
                <button type="button" class="secondary" @click="emit('locate', job)"
                  >前往原任務</button
                >
                <template v-if="job.status === 'completed'">
                  <button
                    v-for="output in savedOutputs(job)"
                    :key="output.index"
                    type="button"
                    class="secondary"
                    :title="output.filename"
                    @click="emit('gallery', job.id, output.artwork_id!)"
                  >
                    開啟已保存作品{{
                      (outputs(job)?.length || 0) > 1 ? ' · 第 ' + (output.index + 1) + ' 張' : ''
                    }}{{ output.local_available ? '' : '（原圖遺失）' }}</button
                  >
                  <button
                    v-if="!outputs(job) || outputs(job)?.some((item) => !item.saved)"
                    type="button"
                    class="secondary"
                    @click="emit('gallery', job.id)"
                    >到作品庫匯入</button
                  >
                </template>
              </div>
              <details :open="display.value.uiStyle === 'advanced'">
                <summary>任務詳情與恢復</summary>
                <p>任務識別碼 {{ job.id }}</p>
                <p class="job-endpoint">原引擎 {{ job.engine_url || '未知' }}</p>
                <p>建立於 {{ new Date(job.created_at).toLocaleString() }}</p>
                <p v-if="job.progress"
                  >上次節點回報 {{ new Date(job.progress.updated_at).toLocaleString() }} ·
                  {{ job.progress.node }}</p
                >
                <p v-if="job.error" class="task-error">{{ job.error }}</p>
                <template v-if="job.failure_info">
                  <p>{{ job.failure_info.message }}</p>
                  <p v-for="tip in job.failure_info.suggestions" :key="tip">{{ tip }}</p>
                </template>
                <p v-if="job.status === 'failed'"
                  >在原任務選擇「載入原設定並調整」，確認設定後再手動生成。</p
                >
                <p v-else-if="job.status === 'unknown'"
                  >請在工作台核對原提交請求及引擎歷史。更新清單不會重新派送。</p
                >
                <p v-else-if="job.status === 'completed'"
                  >{{
                    outputs(job)
                      ? '已保存 ' +
                        savedOutputs(job).length +
                        ' / ' +
                        outputs(job)?.length +
                        ' 張。'
                      : '尚未確認作品儲存狀態。'
                  }}缺少縮圖時仍可查閱原任務。</p
                >
                <a :href="'/api/jobs/' + job.id" target="_blank" rel="noopener">任務／歷史 JSON</a>
              </details>
            </li>
          </ul>
        </template>
      </template>
    </div>
  </dialog>
</template>

<style scoped>
.task-drawer-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.task-count {
  min-width: 1.5em;
  padding-inline: 4px;
  border-radius: 10px;
  background: var(--line);
}
.task-drawer {
  position: fixed;
  inset: 0 0 0 auto;
  box-sizing: border-box;
  width: min(440px, 100%);
  max-width: none;
  height: 100dvh;
  max-height: 100dvh;
  margin: 0;
  padding: 0;
  background: var(--panel);
  color: var(--ink);
  border: 1px solid var(--line);
  overflow-y: auto;
}
.task-drawer::backdrop {
  background: rgb(9 10 20 / 52%);
  backdrop-filter: blur(4px);
}
.task-drawer-content {
  padding: 20px;
  overflow-wrap: anywhere;
}
.task-drawer header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 12px;
}
.task-drawer h2,
.task-drawer h3,
.task-drawer p {
  margin: 0 0 8px;
}
.task-drawer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-block: 10px;
}
.task-drawer-actions button[aria-disabled='true'] {
  opacity: 0.55;
  cursor: default;
}
.task-list {
  list-style: none;
  padding: 0;
}
.task-list li {
  border: 1px solid var(--line);
  background: var(--rail);
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 12px;
}
.task-summary {
  display: flex;
  align-items: center;
  gap: 12px;
}
.task-thumbnail {
  flex: 0 0 64px;
  height: 64px;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 4px;
  background: var(--panel);
  border-radius: 8px;
  font-size: 12px;
  color: var(--ink3);
}
.task-thumbnail img {
  width: 64px;
  height: 64px;
  object-fit: cover;
  border-radius: inherit;
}
.task-list progress {
  width: 100%;
  accent-color: var(--accent);
}
.task-list details {
  margin-top: 12px;
  border-top: 1px solid var(--line);
  font-size: 13px;
}
.task-list summary {
  cursor: pointer;
  padding-top: 10px;
}
.task-list details[open] summary {
  margin-bottom: 10px;
}
.task-error {
  color: var(--text-notice);
}
</style>
