<script setup lang="ts">
import WorkspaceIllustration from './WorkspaceIllustration.vue'
import ArtworkSourcesPanel from './ArtworkSourcesPanel.vue'
import type { Artwork } from './artworkRecord'
import { useStudioPreferences } from './studioPreferences'
import LibraryLayout from './LibraryLayout.vue'
import DialogAppearance from './DialogAppearance.vue'
import UiIcon from './UiIcon.vue'
import OverflowText from './OverflowText.vue'
import { vMasonry } from './masonry'
const display = useStudioPreferences()
const layout = computed(() => display.value.artworks)
const importOpen = ref(false)
const sort = ref('latest')
const pageSize = ref(12)
const detailTab = ref('notes')
const detailTabs = [
  { id: 'notes', label: '作品與筆記', icon: 'document' },
  { id: 'ratings', label: '人工評分', icon: 'star' },
  { id: 'sources', label: '生成與來源', icon: 'link' },
]
function changeDetailTab(id: string) {
  detailTab.value = id
  preview.value?.querySelector('.artwork-detail-scroll')?.scrollTo(0, 0)
}
function detailTabKey(event: KeyboardEvent, index: number) {
  const last = detailTabs.length - 1
  const next =
    event.key === 'ArrowRight'
      ? (index + 1) % detailTabs.length
      : event.key === 'ArrowLeft'
        ? (index + last) % detailTabs.length
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? last
            : -1
  if (next < 0) return
  event.preventDefault()
  changeDetailTab(detailTabs[next]!.id)
  preview.value?.querySelector<HTMLButtonElement>('#artwork-tab-' + detailTab.value)?.focus()
}
function clearFilters() {
  search.value = ''
  modelFilter.value = ''
  favoritesOnly.value = false
}
function ratingSummary(ratings: Ratings) {
  const values = Object.values(ratings || {}).filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  )
  return values.length
    ? '平均 ' +
        (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1) +
        ' / 5 · 已評 ' +
        values.length +
        ' / 4 項'
    : '尚未評分'
}
function artworkDate(item: Artwork) {
  const date = new Date(item.created_at || item.imported_at)
  return Number.isNaN(date.getTime()) ? '日期未知' : date.toLocaleDateString('zh-TW')
}
function workflowLabel(id?: string | null) {
  if (id === krea2WorkflowId) return 'Krea 2 文字生圖'
  if (isInpaintWorkflow(id)) return '局部編輯'
  if (isControlWorkflow(id)) return '結構參考'
  if (id === referenceWorkflowId) return '畫風／角色參考'
  if (id === imageWorkflowId || id === fluxImageId) return '圖生圖'
  if (id === structureWorkflowId) return '結構輸出'
  if (!id || ['checkpoint-text2image-v1', fluxWorkflowId, fluxLoraId].includes(id))
    return '文字生圖'
  return '其他工作流程'
}
function restoreLabel(id?: string | null) {
  if (id === fluxLoraId) return 'FLUX LoRA'
  if (id === fluxImageId) return 'FLUX VAE 圖生圖'
  if (id === fluxWorkflowId) return 'FLUX 文字生圖'
  if (!id || id === 'checkpoint-text2image-v1' || id === imageWorkflowId)
    return 'Checkpoint ' + workflowLabel(id)
  return workflowLabel(id)
}
function selectCollection(value: 'active' | 'archived', favorites = false) {
  scope.value = value
  favoritesOnly.value = favorites
}
import { api, apiResponse, ApiError } from './apiClient'
import { krea2WorkflowId } from './krea2Settings'
import { createRequestScope } from './requestScope'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { structureWorkflowId, isControlWorkflow } from './controlSettings'
import ArtworkComparison from './ArtworkComparison.vue'
import {
  emptyRatings,
  ratingLabels,
  type Ratings,
  type ComparisonArtwork,
} from './artworkComparison'
import { isInpaintWorkflow } from './inpaintSettings'
import { referenceWorkflowId } from './adapterSettings'
import { imageWorkflowId } from './referenceSettings'
import { fluxWorkflowId } from './fluxSettings'
import { fluxImageId, fluxLoraId } from './fluxExtensions'
const props = defineProps<{ jobId?: string; artworkId?: string; comparing?: boolean }>()
const emit = defineEmits<{
  studio: []
  opened: []
  restore: [artworkId: string, workflowId?: string | null]
  dirty: [value: boolean]
  compare: [show: boolean]
}>()
type Job = { id: string; status: string; checkpoint: string; created_at: string }
type ImportResult = {
  imported: Artwork[]
  existing: Artwork[]
  errors: { source: { filename: string }; message: string }[]
}
const items = ref<Artwork[]>([]),
  jobs = ref<Job[]>([]),
  selectedJob = ref(props.jobId || '')
const importing = ref(false)
const busy = ref(false),
  error = ref(''),
  message = ref(''),
  failures = ref<ImportResult['errors']>([])
const search = ref(''),
  selected = ref<Artwork | null>(null),
  preview = ref<HTMLDialogElement | null>(null)
const scope = ref<'active' | 'archived' | 'all'>('active'),
  favoritesOnly = ref(false),
  modelFilter = ref('')
const hasFilters = computed(
  () => !!(search.value.trim() || modelFilter.value.trim() || favoritesOnly.value),
)
const saving = ref(false),
  notesDraft = ref(''),
  organizationError = ref(''),
  organizationMessage = ref('')
const notesDirty = computed(
  () => selected.value !== null && notesDraft.value !== selected.value.notes,
)
const ratingsDraft = ref<Ratings>(emptyRatings())
const ratingsDirty = computed(
  () =>
    selected.value !== null &&
    JSON.stringify(ratingsDraft.value) !== JSON.stringify(selected.value.ratings),
)
type PageResult<T> = {
  items: T[]
  total: number
  all_total: number
  offset: number
  next_cursor: string | null
  previous_cursor: string | null
  models: string[]
  missing_ids: string[]
}
const comparisonIds = ref<string[]>([]),
  comparisonRecords = ref(new Map<string, Artwork>())
const comparisonItems = computed(() =>
  comparisonIds.value.map((id) => comparisonRecords.value.get(id)).filter((v): v is Artwork => !!v),
)
const batchMode = ref<'archive' | 'download' | 'refresh' | null>(null)
const batchCancel = ref(false)
const batchFailures = ref<{ id: string; title: string; message: string }[]>([])
const selectionReady = computed(
  () =>
    comparisonIds.value.length > 0 && comparisonItems.value.length === comparisonIds.value.length,
)
const canCompare = computed(
  () => selectionReady.value && comparisonIds.value.length >= 2 && comparisonIds.value.length <= 4,
)
function clearComparison() {
  if (saving.value) return
  comparisonIds.value = []
  comparisonRecords.value.clear()
  batchFailures.value = []
}
async function toggleComparison(id: string) {
  if (saving.value) return
  if (comparisonIds.value.includes(id)) {
    comparisonIds.value = comparisonIds.value.filter((v) => v !== id)
    comparisonRecords.value.delete(id)
    return
  }
  if (comparisonIds.value.length >= 100) return
  comparisonIds.value.push(id)
  try {
    const item = await api<Artwork>('artworks/' + id)
    if (comparisonIds.value.includes(id)) comparisonRecords.value.set(id, item)
  } catch (e) {
    comparisonIds.value = comparisonIds.value.filter((v) => v !== id)
    error.value = e instanceof Error ? e.message : '比較資料讀取失敗'
  }
}
function showComparison() {
  if (canCompare.value && !saving.value) emit('compare', true)
}
watch(
  () => props.comparing,
  () => {
    details.cancel()
    switching.value = false
    preview.value?.close()
    selected.value = null
  },
)
let disposed = false
async function refreshSelection() {
  if (saving.value) return
  saving.value = true
  batchMode.value = 'refresh'
  batchFailures.value = []
  try {
    for (const id of comparisonIds.value) {
      if (disposed) break
      try {
        replaceItem(await api<Artwork>('artworks/' + id))
      } catch (e) {
        batchFailures.value.push({
          id,
          title: comparisonRecords.value.get(id)?.title || id,
          message: e instanceof Error ? e.message : '讀取失敗',
        })
      }
    }
    message.value = batchFailures.value.length
      ? '部分選取狀態無法更新，請查看逐項結果。'
      : '已重新讀取所選作品；請確認後再執行操作。'
  } finally {
    saving.value = false
    batchMode.value = null
  }
}
async function archiveSelection() {
  if (saving.value || busy.value || !selectionReady.value) return
  const archived = scope.value !== 'archived'
  const chosen = [...comparisonItems.value]
  saving.value = true
  batchMode.value = 'archive'
  batchCancel.value = false
  batchFailures.value = []
  error.value = ''
  let completed = 0
  try {
    for (const item of chosen) {
      if (disposed || batchCancel.value) break
      try {
        if (item.archived !== archived) {
          const updated = await api<Artwork>(`artworks/${item.id}/organization`, 'PATCH', {
            revision: item.revision,
            archived,
          })
          replaceItem(updated)
        }
        completed++
        comparisonIds.value = comparisonIds.value.filter((id) => id !== item.id)
        comparisonRecords.value.delete(item.id)
      } catch (e) {
        const uncertain = !(e instanceof ApiError) || !e.conclusive
        batchFailures.value.push({
          id: item.id,
          title: item.title,
          message:
            (e instanceof Error ? e.message : '保存失敗') +
            (uncertain ? ' 結果尚未確認，已停止後續操作；請重新讀取選取狀態。' : ''),
        })
        if (uncertain) break
      }
    }
    message.value =
      `已${archived ? '封存' : '還原'} ${completed} 件；保留 ${comparisonIds.value.length} 件選取。` +
      (batchCancel.value ? '已停止，已完成的項目會保留。' : '')
    if (!disposed) await read(null, false)
  } finally {
    saving.value = false
    batchMode.value = null
  }
}
async function downloadSelection() {
  if (saving.value || !selectionReady.value) return
  saving.value = true
  batchMode.value = 'download'
  error.value = ''
  try {
    const response = await apiResponse('artwork-downloads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ artwork_ids: comparisonIds.value }),
    })
    const blob = await response.blob()
    if (disposed) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'model-atelier-artworks.zip'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    message.value = `已交給瀏覽器下載 ${comparisonIds.value.length} 張原圖（ZIP），選取保持不變。`
  } catch (e) {
    error.value = e instanceof Error ? e.message : '下載失敗，選取保持不變。'
  } finally {
    saving.value = false
    batchMode.value = null
  }
}
function inspectComparison(item: ComparisonArtwork) {
  const value = comparisonRecords.value.get(item.id)
  if (value) void open(value)
}
const modelChoices = ref<string[]>([]),
  total = ref(0),
  allTotal = ref<number | null>(null),
  offset = ref(0)
const nextCursor = ref<string | null>(null),
  previousCursor = ref<string | null>(null),
  taskCursor = ref<string | null>(null)
const taskBusy = ref(false)
const completed = computed(() => jobs.value)
const visible = computed(() => items.value)
const reads = createRequestScope(),
  details = createRequestScope(),
  taskReads = createRequestScope()
function galleryQuery() {
  return new URLSearchParams({
    limit: String(pageSize.value),
    scope: scope.value,
    q: search.value,
    favorites_only: String(favoritesOnly.value),
    model: modelFilter.value,
    sort: sort.value,
  })
}
async function read(cursor: string | null = null, loadTasks = true) {
  const request = reads.begin()
  busy.value = true
  const query = galleryQuery()
  if (cursor) query.set('cursor', cursor)
  try {
    const [artworks, tasks] = await Promise.all([
      api<PageResult<Artwork>>('library/artworks?' + query, 'GET', undefined, request.signal),
      loadTasks
        ? api<PageResult<Job>>(
            'library/jobs?status=completed&limit=40',
            'GET',
            undefined,
            request.signal,
          )
        : Promise.resolve(null),
    ])
    if (!request.isCurrent()) return
    items.value = artworks.items
    total.value = artworks.total
    allTotal.value = Number.isSafeInteger(artworks.all_total) ? artworks.all_total : null
    offset.value = artworks.offset
    modelChoices.value = artworks.models
    nextCursor.value = artworks.next_cursor
    previousCursor.value = artworks.previous_cursor
    if (artworks.missing_ids.length) message.value = '部分項目已移除，請重新整理取得最新清單。'
    if (tasks) {
      taskReads.cancel()
      taskBusy.value = false
      jobs.value = tasks.items
      taskCursor.value = tasks.next_cursor
      if (selectedJob.value && !jobs.value.some((job) => job.id === selectedJob.value)) {
        const selected = await api<Job>(
          'jobs/' + selectedJob.value,
          'GET',
          undefined,
          request.signal,
        )
        if (!request.isCurrent()) return
        if (selected.status === 'completed') jobs.value.push(selected)
      }
      if (!completed.value.some((job) => job.id === selectedJob.value))
        selectedJob.value = completed.value[0]?.id || ''
    }
  } catch (e) {
    if (request.isCurrent()) error.value = e instanceof Error ? e.message : '讀取失敗'
  } finally {
    if (request.isCurrent()) busy.value = false
  }
}
async function olderTasks() {
  if (!taskCursor.value || taskBusy.value) return
  const request = taskReads.begin()
  taskBusy.value = true
  try {
    const result = await api<PageResult<Job>>(
      'library/jobs?' +
        new URLSearchParams({ limit: '40', status: 'completed', cursor: taskCursor.value }),
      'GET',
      undefined,
      request.signal,
    )
    if (!request.isCurrent()) return
    const ids = new Set(jobs.value.map((job) => job.id))
    jobs.value = [...jobs.value, ...result.items.filter((job) => !ids.has(job.id))]
    taskCursor.value = result.next_cursor
  } catch (e) {
    if (request.isCurrent()) error.value = e instanceof Error ? e.message : '讀取失敗'
  } finally {
    if (request.isCurrent()) taskBusy.value = false
  }
}
async function changePage(cursor: string | null) {
  error.value = ''
  await read(cursor, false)
}
let filterTimer: ReturnType<typeof setTimeout>
watch([search, scope, favoritesOnly, modelFilter, sort, pageSize], () => {
  clearTimeout(filterTimer)
  reads.cancel()
  busy.value = true
  filterTimer = setTimeout(() => {
    void changePage(null)
  }, 250)
})
async function refresh() {
  if (busy.value || saving.value) return
  busy.value = true
  error.value = ''
  try {
    await read()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '讀取失敗'
  } finally {
    busy.value = false
  }
}
async function importImages() {
  if (busy.value || saving.value || !selectedJob.value) return
  importing.value = true
  busy.value = true
  error.value = ''
  message.value = ''
  failures.value = []
  try {
    const result = await api<ImportResult>(`jobs/${selectedJob.value}/artworks`, 'POST')
    failures.value = result.errors
    message.value = `新增 ${result.imported.length} 張 · 已匯入 ${result.existing.length} 張 · 失敗 ${result.errors.length} 張。`
    if (result.errors.length) message.value += ' 已成功保存的作品會保留，可再次匯入補齊。'
    await read()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '匯入失敗'
  } finally {
    busy.value = false
    importing.value = false
  }
}
// Keep the library page mounted while navigating its filtered snapshot in the lightbox.
type SlidePage = {
  ids: string[]
  previous: string | null
  next: string | null
  offset: number
  total: number
}
const slides = ref<SlidePage>({ ids: [], previous: null, next: null, offset: 0, total: 0 })
const index = computed(() => slides.value.ids.indexOf(selected.value?.id || ''))
const switching = ref(false)
const slideError = ref('')
let slideQuery = ''
let opener: HTMLElement | null = null
function adjacent(delta: number) {
  if (index.value < 0) return false
  return !!(
    slides.value.ids[index.value + delta] || (delta > 0 ? slides.value.next : slides.value.previous)
  )
}
function slideKey(event: KeyboardEvent) {
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.isComposing ||
    event.defaultPrevented
  )
    return
  if (
    (event.target as HTMLElement).closest(
      'input,textarea,select,[role="tablist"],[contenteditable]',
    )
  )
    return
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  if (!event.repeat) void move(event.key === 'ArrowLeft' ? -1 : 1)
}
async function move(delta: number) {
  if (switching.value || saving.value || !adjacent(delta)) return
  if (
    (notesDirty.value || ratingsDirty.value) &&
    !window.confirm('筆記或評分尚未保存，確定放棄變更並切換作品？')
  )
    return
  await open(selected.value!, delta)
}
async function open(value: Artwork | string, delta = 0) {
  const request = details.begin()
  slideError.value = ''
  const trigger = document.activeElement
  let page = slides.value
  let query = slideQuery
  switching.value = true
  try {
    if (!delta) {
      const collection = props.comparing ? comparisonItems.value : visible.value
      page = {
        ids: collection.map((item) => item.id),
        previous: props.comparing ? null : previousCursor.value,
        next: props.comparing ? null : nextCursor.value,
        offset: props.comparing ? 0 : offset.value,
        total: props.comparing ? collection.length : total.value,
      }
      query = galleryQuery().toString()
    } else {
      let id = page.ids[index.value + delta]
      if (!id) {
        const params = new URLSearchParams(query)
        params.set('cursor', (delta > 0 ? page.next : page.previous)!)
        const result = await api<PageResult<Artwork>>(
          'library/artworks?' + params,
          'GET',
          undefined,
          request.signal,
        )
        if (!request.isCurrent()) return
        page = {
          ids: result.items.map((item) => item.id),
          previous: result.previous_cursor,
          next: result.next_cursor,
          offset: result.offset,
          total: result.total,
        }
        id = page.ids[delta > 0 ? 0 : page.ids.length - 1]
        if (!id) throw new Error('這一頁已沒有作品，請重新整理作品庫。')
      }
      value = id
    }
    const id = typeof value === 'string' ? value : value.id
    const item =
      typeof value === 'string' || !Object.hasOwn(value, 'parameters')
        ? await api<Artwork>('artworks/' + id, 'GET', undefined, request.signal)
        : value
    if (!request.isCurrent()) return
    if (item.id !== id) throw new Error('作品資料不符，請重新整理。')
    if (!delta) opener = trigger && trigger instanceof HTMLElement ? trigger : null
    slides.value = page
    slideQuery = query
    selected.value = item
    detailTab.value = 'notes'
    notesDraft.value = item.notes
    ratingsDraft.value = { ...item.ratings }
    organizationError.value = ''
    organizationMessage.value = ''
    await nextTick()
    if (!request.isCurrent()) return
    if (!preview.value?.open) preview.value?.showModal()
    preview.value?.querySelector('.artwork-detail-scroll')?.scrollTo(0, 0)
  } catch (e) {
    if (!request.isCurrent()) return
    const message = e instanceof Error ? e.message : '作品詳情讀取失敗'
    if (delta) slideError.value = message
    else error.value = message
  } finally {
    if (request.isCurrent()) switching.value = false
  }
}
const requested = ref<Artwork>()
const restoreDialog = ref<HTMLDialogElement>()
async function askRestore(item: Artwork) {
  requested.value = item
  await nextTick()
  restoreDialog.value?.showModal()
}
function confirmRestore() {
  const item = requested.value
  if (!item || !restoreDialog.value?.open) return
  restoreDialog.value.close()
  restore(item)
}
function restore(item: Artwork) {
  if (!closePreview()) return
  emit('restore', item.id, item.workflow_id)
}
function closePreview() {
  if (saving.value) return false
  if (
    (notesDirty.value || ratingsDirty.value) &&
    !window.confirm('筆記或評分尚未保存，確定關閉並放棄變更？')
  )
    return false
  // A native close event can arrive after the next open; clear this selection synchronously.
  details.cancel()
  switching.value = false
  preview.value?.close()
  selected.value = null
  if (opener?.isConnected) opener.focus({ preventScroll: true })
  opener = null
  return true
}
function replaceItem(item: Artwork) {
  items.value = items.value.map((value) => (value.id === item.id ? item : value))
  if (comparisonRecords.value.has(item.id)) comparisonRecords.value.set(item.id, item)
  if (selected.value?.id === item.id) selected.value = item
}
async function organize(
  item: Artwork,
  changes: Partial<Pick<Artwork, 'favorite' | 'notes' | 'archived' | 'ratings'>>,
  feedback: string,
) {
  if (busy.value || saving.value) return
  saving.value = true
  error.value = ''
  organizationError.value = ''
  organizationMessage.value = ''
  try {
    const updated = await api<Artwork>(`artworks/${item.id}/organization`, 'PATCH', {
      revision: item.revision,
      ...changes,
    })
    replaceItem(updated)
    if (Object.hasOwn(changes, 'notes')) notesDraft.value = updated.notes
    if (Object.hasOwn(changes, 'ratings')) ratingsDraft.value = { ...updated.ratings }
    message.value = feedback
    organizationMessage.value = feedback
  } catch (e) {
    const text = e instanceof Error ? e.message : '保存失敗，筆記仍保留在表單。'
    if (selected.value?.id === item.id) organizationError.value = text
    else error.value = text
  } finally {
    saving.value = false
  }
}
function archive(item: Artwork) {
  if (selected.value?.id === item.id && (notesDirty.value || ratingsDirty.value)) {
    organizationError.value = '請先保存筆記及評分，再變更封存狀態。'
    return
  }
  void organize(
    item,
    { archived: !item.archived },
    item.archived ? '作品已還原到使用中的作品。' : '作品已封存，可在「已封存」篩選中還原。',
  )
}
async function reloadNotes() {
  const item = selected.value
  if (!item || saving.value) return
  if (
    (notesDirty.value || ratingsDirty.value) &&
    !window.confirm('重新讀取會放棄尚未保存的筆記與評分，確定繼續？')
  )
    return
  saving.value = true
  organizationError.value = ''
  organizationMessage.value = ''
  const request = details.begin()
  try {
    const updated = await api<Artwork>(`artworks/${item.id}`, 'GET', undefined, request.signal)
    if (!request.isCurrent() || selected.value?.id !== item.id) return
    replaceItem(updated)
    notesDraft.value = updated.notes
    ratingsDraft.value = { ...updated.ratings }
    organizationMessage.value = '已讀取最新筆記、評分與作品狀態。'
  } catch (e) {
    if (request.isCurrent()) organizationError.value = e instanceof Error ? e.message : '讀取失敗'
  } finally {
    saving.value = false
  }
}
function beforeUnload(event: BeforeUnloadEvent) {
  if (notesDirty.value || ratingsDirty.value || saving.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
watch(
  [notesDirty, ratingsDirty, saving],
  ([notes, ratings, pending]) => emit('dirty', notes || ratings || pending),
  { flush: 'sync' },
)
const imageUrl = (item: Artwork, thumbnail = false) =>
  `/api/artworks/${item.id}/image${thumbnail ? '?thumbnail=true' : ''}`
function openTarget(id: string) {
  emit('opened')
  void open(id)
}
watch(
  () => props.jobId,
  (id) => {
    if (id) {
      selectedJob.value = id
      void refresh()
    }
  },
)
watch(
  () => props.artworkId,
  (id) => {
    if (id) openTarget(id)
  },
)
onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  void refresh()
  if (props.artworkId) openTarget(props.artworkId)
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(filterTimer)
  reads.dispose()
  details.dispose()
  taskReads.dispose()
  window.removeEventListener('beforeunload', beforeUnload)
  emit('dirty', false)
})
</script>

<template>
  <div v-show="!comparing">
    <p v-if="busy" class="footnote" role="status">正在讀取或匯入作品，請稍候…</p>
    <div class="page-intro"
      ><div
        ><h2><UiIcon name="gallery" :size="25" class="page-mark" />我的作品</h2
        ><div class="gallery-description"
          ><p>瀏覽、收藏與重用設定，延續每一次創作。</p
          ><div class="gallery-list-meta"
            ><span class="footnote" role="status"
              >{{ total }} 張符合／全部 {{ allTotal ?? '未知' }} 張（含封存） · 第
              {{ Math.floor(offset / pageSize) + 1 }} /
              {{ Math.max(1, Math.ceil(total / pageSize)) }} 頁 · 本頁 {{ items.length }} 張</span
            ></div
          ></div
        ></div
      ><button class="primary" @click="importOpen = !importOpen"
        ><UiIcon name="import" :size="17" />匯入任務結果</button
      ></div
    ><div v-show="importOpen || !!jobId"
      ><article class="panel import-panel">
        <p>把已完成任務的圖片保存到作品庫。匯入後可離線瀏覽，並保留原圖與生成設定。</p>
        <div class="import-controls"
          ><label for="artwork-job"
            >已完成的任務<select
              id="artwork-job"
              v-model="selectedJob"
              :disabled="busy || !completed.length"
              ><option value="">{{ completed.length ? '選擇任務' : '尚無已完成任務' }}</option
              ><option v-for="job in completed" :key="job.id" :value="job.id"
                >{{ new Date(job.created_at).toLocaleString() }} · {{ job.checkpoint }} ·
                {{ job.id.slice(0, 8) }}</option
              ></select
            ></label
          ><button class="primary" :disabled="busy || !selectedJob" @click="importImages">{{
            busy ? '處理中…' : '匯入／補齊圖片'
          }}</button></div
        >
        <button v-if="taskCursor" class="secondary" :disabled="taskBusy || busy" @click="olderTasks"
          >載入較早已完成任務</button
        >
        <p class="footnote"
          >PNG、JPEG、WebP · 每張最多 32 MiB、3200 萬像素。匯入時需連接原 ComfyUI
          引擎；重複匯入會略過已保存的作品。</p
        >
        <p v-if="!completed.length" class="footnote"
          >先在創作工作台生成圖片並更新任務狀態，再回到這裡匯入。</p
        >
        <button class="secondary" @click="emit('studio')">前往創作工作台 →</button>
      </article></div
    >
    <p v-if="error" class="notice warning" role="alert">{{ error }}</p>
    <p v-if="message" class="notice" role="status">{{ message }}</p>
    <ul v-if="failures.length" class="notice warning" role="alert"
      ><li v-for="(failure, index) in failures" :key="index"
        >{{ failure.source.filename }}：{{ failure.message }}</li
      ></ul
    >
    <div class="gallery-browser-tools">
      <label class="gallery-search" for="artwork-search"
        ><span class="sr-only">搜尋作品</span
        ><span class="search-control"
          ><UiIcon name="search" :size="17" /><input
            id="artwork-search"
            v-model="search"
            :disabled="saving || importing"
            maxlength="200"
            type="search"
            placeholder="搜尋作品名稱" /></span
      ></label>
      <div class="purpose-tabs" role="group" aria-label="作品狀態">
        <button
          :aria-pressed="scope === 'active' && !favoritesOnly"
          :disabled="saving || importing"
          @click="selectCollection('active')"
          >全部</button
        >
        <button
          :aria-pressed="favoritesOnly"
          :disabled="saving || importing"
          @click="selectCollection('active', true)"
          ><UiIcon name="star" :size="14" />已收藏</button
        >
        <button
          :aria-pressed="scope === 'archived'"
          :disabled="saving || importing"
          @click="selectCollection('archived')"
          ><UiIcon name="archive" :size="14" />已封存</button
        >
      </div>
      <label class="gallery-sort"
        ><span class="sr-only">排序</span
        ><select v-model="sort" :disabled="saving || importing"
          ><option value="latest">最新</option
          ><option value="oldest">最早</option
          ><option value="rating">評分最高</option
          ><option value="model">模型</option></select
        ></label
      ><label class="gallery-model" for="artwork-model"
        ><span class="sr-only">模型篩選</span
        ><input
          id="artwork-model"
          v-model="modelFilter"
          :disabled="saving || importing"
          list="artwork-model-options"
          maxlength="2048"
          placeholder="全部模型" /><datalist id="artwork-model-options"
          ><option v-for="name in modelChoices" :key="name" :value="name" /></datalist
      ></label>
      <LibraryLayout library="artworks" />
    </div>
    <article v-if="!visible.length" class="panel placeholder"
      ><WorkspaceIllustration kind="library" /><h2>{{
        busy
          ? '讀取作品中…'
          : hasFilters
            ? '沒有符合的作品'
            : scope === 'archived'
              ? '尚無封存作品'
              : '作品庫還沒有作品'
      }}</h2
      ><p>{{
        hasFilters
          ? '調整搜尋、模型或收藏篩選；封存作品可在「已封存」中還原。'
          : scope === 'archived'
            ? '封存作品會出現在這裡，可隨時還原。'
            : '完成生成後，選擇上方任務匯入圖片。作品會保存在這台平台主機。'
      }}</p
      ><button v-if="hasFilters" class="secondary" :disabled="busy || saving" @click="clearFilters"
        >清除搜尋與篩選</button
      ><p v-if="hasFilters" class="footnote"
        >保留目前的{{
          scope === 'archived' ? '已封存' : scope === 'all' ? '全部作品' : '使用中'
        }}範圍。</p
      ><button v-else-if="!busy" class="primary" @click="emit('studio')"
        >前往創作工作台</button
      ></article
    >
    <div
      class="artwork-grid"
      v-masonry="layout === 'masonry'"
      :class="{ masonry: layout === 'masonry', 'artwork-list': layout === 'list' }"
      ><article v-for="item in visible" :key="item.id" class="panel artwork-card">
        <button class="artwork-cover" :aria-label="'查看作品 ' + item.title" @click="open(item)"
          ><img
            v-if="item.thumbnail_available"
            :src="imageUrl(item, true)"
            :alt="item.title"
            loading="lazy"
            @error="item.thumbnail_available = false"
          /><span v-else>縮圖無法讀取 · 點此查看資料</span></button
        ><button
          class="gallery-overlay favorite"
          :aria-label="(item.favorite ? '取消收藏：' : '收藏作品：') + item.title"
          :aria-pressed="!!item.favorite"
          :disabled="busy || saving"
          @click="
            organize(
              item,
              { favorite: !item.favorite },
              item.favorite ? '已取消收藏。' : '已加入收藏。',
            )
          "
          ><UiIcon name="star" :size="18" /></button
        ><button
          class="gallery-overlay select"
          :aria-pressed="comparisonIds.includes(item.id)"
          :aria-label="'選取作品：' + item.title"
          :disabled="saving || (!comparisonIds.includes(item.id) && comparisonIds.length >= 100)"
          @click="toggleComparison(item.id)"
          ><UiIcon name="check" :size="20" /></button
        ><a
          v-if="item.image_available"
          class="gallery-overlay quick-download"
          :href="imageUrl(item) + '?download=true'"
          :aria-label="'下載原圖：' + item.title"
          title="下載原圖"
          ><UiIcon name="download" :size="17" /><span>下載原圖</span></a
        >
        <button
          type="button"
          class="gallery-overlay quick-restore"
          :aria-label="'載入創作設定：' + item.title"
          title="載入創作設定"
          aria-haspopup="dialog"
          :disabled="busy || saving || switching"
          @click="askRestore(item)"
          ><UiIcon name="sliders" :size="17" /><span>載入設定</span></button
        >
        <div class="gallery-card-meta"
          ><div class="card-title"
            ><h2><OverflowText :text="item.title" /></h2
            ><span v-if="item.archived" class="archive-badge">已封存</span></div
          ><p class="gallery-model-name"
            ><UiIcon name="models" :size="14" /><OverflowText :text="item.checkpoint" /></p
          ><p class="gallery-file-meta"
            ><span>{{ item.width }} × {{ item.height }}</span
            ><span>{{ (item.size / 1024 / 1024).toFixed(2) }} MiB</span></p
          ><div class="gallery-card-footer"
            ><p class="gallery-rating" title="只計入已評項目；未評項目不當作零分"
              ><UiIcon name="star" :size="14" />{{ ratingSummary(item.ratings) }}</p
            ><p class="gallery-date"><UiIcon name="clock" :size="14" />{{ artworkDate(item) }}</p
            ><button
              class="gallery-inspect"
              :aria-label="'查看詳情：' + item.title"
              @click="open(item)"
              ><span>{{ item.image_available ? '查看詳情' : '原圖遺失 · 查看資料' }}</span
              ><UiIcon name="arrow" :size="16" /></button></div></div></article
    ></div>
    <div class="library-footer"
      ><label class="page-size-control"
        >每頁<select
          v-model.number="pageSize"
          :disabled="busy || saving || importing"
          aria-label="每頁作品筆數"
          ><option v-for="size in [4, 12, 24]" :key="size" :value="size">{{ size }}</option></select
        >張</label
      >
      <div v-if="previousCursor || nextCursor" role="group" aria-label="作品分頁"
        ><button
          class="secondary"
          :disabled="busy || saving || !previousCursor"
          @click="changePage(previousCursor)"
          >上一頁</button
        ><button
          class="secondary"
          :disabled="busy || saving || !nextCursor"
          @click="changePage(nextCursor)"
          >下一頁</button
        ></div
      >
      <button class="secondary" :disabled="busy || saving" @click="refresh">重新整理</button>
      <details
        ><summary>清單與篩選說明</summary
        ><p class="footnote"
          >本次清單成員固定；重新整理或變更篩選可取得新增項目。比較選擇跨頁保留。</p
        ><label
          >作品狀態<select id="artwork-scope" v-model="scope" :disabled="saving || importing"
            ><option value="active">使用中</option
            ><option value="archived">已封存</option
            ><option value="all">全部作品</option></select
          ></label
        ></details
      >
    </div>
    <section v-if="comparisonIds.length" class="gallery-selectionbar" aria-label="已選作品">
      <span role="status">已選 {{ comparisonIds.length }} 件</span>
      <button class="primary" :disabled="!canCompare || saving" @click="showComparison"
        >並排比較（2–4 張）</button
      >
      <button
        class="secondary"
        :disabled="!selectionReady || busy || saving"
        @click="archiveSelection"
        >{{ scope === 'archived' ? '批次還原' : '批次封存' }}</button
      >
      <button class="secondary" :disabled="!selectionReady || saving" @click="downloadSelection"
        >批次下載原圖（{{ comparisonIds.length }} 張）</button
      >
      <button class="secondary" :disabled="saving" @click="clearComparison">清除選取</button>
      <span v-if="!selectionReady" class="footnote">正在讀取選取資料…</span>
      <span v-else-if="comparisonIds.length > 4" class="footnote"
        >比較最多選 4 張；批次管理最多選 100 件。</span
      >
      <template v-if="batchMode"
        ><span role="status">{{
          batchMode === 'archive'
            ? '正在逐項保存…'
            : batchMode === 'download'
              ? '正在準備 ZIP…'
              : '正在讀取選取狀態…'
        }}</span>
        <button
          v-if="batchMode === 'archive'"
          class="secondary"
          :disabled="batchCancel"
          @click="batchCancel = true"
          >停止後續操作</button
        >
      </template>
    </section>
    <div v-if="batchFailures.length" class="notice warning" role="alert">
      <ul
        ><li v-for="failure in batchFailures" :key="failure.id"
          >{{ failure.title }}：{{ failure.message }}</li
        ></ul
      >
      <button class="secondary" :disabled="saving" @click="refreshSelection"
        >重新讀取選取狀態</button
      >
    </div>
  </div>
  <div v-if="comparing" class="gallery-comparison-page">
    <div class="page-intro"
      ><p>原圖並排查看，保留生成參數與人工評分。</p
      ><button class="secondary" @click="emit('compare', false)">返回作品庫</button></div
    >
    <ArtworkComparison
      v-if="comparisonItems.length <= 4"
      :items="comparisonItems"
      @remove="toggleComparison"
      @clear="clearComparison"
      @inspect="inspectComparison"
    />
    <p v-if="comparisonItems.length > 4" class="notice" role="status"
      >比較最多選 4 張，請返回作品庫調整選取。</p
    >
    <p v-if="!comparisonItems.length" class="notice" role="status"
      >尚未選取作品。請返回作品庫選取 2–4 張，再按「並排比較」。</p
    >
  </div>
  <dialog
    ref="restoreDialog"
    class="studio-dialog restore-artwork"
    aria-label="載入創作設定"
    @close="!restoreDialog?.open && (requested = undefined)"
  >
    <template v-if="requested">
      <h2>載入創作設定</h2>
      <p>{{ requested.title }} · {{ requested.checkpoint }}</p>
      <p
        >前往{{
          restoreLabel(requested.workflow_id)
        }}工作台，使用這張作品的設定取代該流程的表單。已保存的草稿會保留，不會自動生成。</p
      >
      <footer
        ><button type="button" class="secondary" autofocus @click="restoreDialog?.close()"
          >取消</button
        >
        <button type="button" class="primary" @click="confirmRestore">確認載入</button></footer
      >
    </template>
  </dialog>
  <dialog
    ref="preview"
    class="artwork-dialog"
    aria-labelledby="artwork-preview-title"
    @keydown="slideKey"
    @cancel.prevent="closePreview"
  >
    <template v-if="selected">
      <header class="preview-heading">
        <div class="artwork-detail-title">
          <p
            >作品詳情 <span>· {{ artworkDate(selected) }}</span
            ><span v-if="selected.archived" class="archive-badge">已封存</span></p
          >
          <h2 id="artwork-preview-title"><OverflowText :text="selected.title" /></h2>
        </div>
        <div class="preview-top-actions"
          ><DialogAppearance />
          <button
            class="secondary artwork-favorite"
            :aria-pressed="!!selected.favorite"
            :disabled="busy || saving || switching"
            @click="
              organize(
                selected,
                { favorite: !selected.favorite },
                selected.favorite ? '已取消收藏。' : '已加入收藏。',
              )
            "
            >{{ selected.favorite ? '★ 已收藏' : '☆ 收藏' }}</button
          >
          <button
            class="secondary"
            :disabled="busy || saving || switching || notesDirty || ratingsDirty"
            @click="archive(selected)"
            ><UiIcon :name="selected.archived ? 'refresh' : 'archive'" :size="16" />{{
              selected.archived ? '還原作品' : '封存作品'
            }}</button
          >
          <button class="secondary" :disabled="saving" autofocus @click="closePreview"
            ><UiIcon name="close" :size="16" />關閉</button
          >
        </div>
      </header>
      <div class="preview-grid">
        <div class="preview-image" :aria-busy="switching">
          <template v-if="index >= 0 && slides.total > 1">
            <button
              type="button"
              class="icon-action slide-step previous"
              aria-label="上一張作品"
              title="上一張作品（←）"
              :aria-disabled="saving || switching || !adjacent(-1)"
              @click="move(-1)"
              ><UiIcon name="arrow" :size="19"
            /></button>
            <button
              type="button"
              class="icon-action slide-step next"
              aria-label="下一張作品"
              title="下一張作品（→）"
              :aria-disabled="saving || switching || !adjacent(1)"
              @click="move(1)"
              ><UiIcon name="arrow" :size="19"
            /></button>
            <span class="slide-position" aria-live="polite">{{
              switching ? '讀取中…' : slides.offset + index + 1 + ' / ' + slides.total
            }}</span>
          </template>
          <img
            v-if="selected.image_available"
            :key="selected.id"
            :src="imageUrl(selected)"
            :alt="selected.title"
            @error="selected.image_available = false"
          />
          <p v-else class="notice warning">原圖無法讀取，請重新整理作品庫或從備份還原。</p>
        </div>
        <div class="artwork-info" :inert="switching">
          <p v-if="slideError" role="alert" class="notice warning">{{ slideError }}</p>
          <div class="artwork-context"
            ><span><UiIcon name="models" :size="14" />模型</span
            ><strong><OverflowText :text="selected.checkpoint" /></strong
          ></div>
          <div class="artwork-actions artwork-primary-actions">
            <button class="primary" @click="restore(selected)">載入創作設定 →</button>
            <a v-if="selected.image_available" :href="imageUrl(selected) + '?download=true'"
              >下載原圖 ↓</a
            >
          </div>
          <p class="artwork-action-help">載入設定只填入創作台，不會自動生成。</p>
          <div class="artwork-detail-tabs" role="tablist" aria-label="作品詳情分類">
            <button
              v-for="(tab, index) in detailTabs"
              :key="tab.id"
              :id="'artwork-tab-' + tab.id"
              role="tab"
              :aria-label="tab.label"
              :aria-description="
                (tab.id === 'notes' ? notesDirty : tab.id === 'ratings' && ratingsDirty)
                  ? '有尚未保存的變更'
                  : undefined
              "
              :aria-selected="detailTab === tab.id"
              :aria-controls="'artwork-panel-' + tab.id"
              :tabindex="detailTab === tab.id ? 0 : -1"
              @click="changeDetailTab(tab.id)"
              @keydown="detailTabKey($event, index)"
              ><UiIcon :name="tab.icon" :size="16" />{{ tab.label
              }}<span
                v-if="tab.id === 'notes' ? notesDirty : tab.id === 'ratings' && ratingsDirty"
                class="artwork-dirty-dot"
                aria-hidden="true"
                title="尚未保存"
              ></span
            ></button>
          </div>
          <div class="artwork-detail-scroll">
            <p v-if="busy" class="footnote" role="status">作品清單讀取中，完成後即可保存。</p>
            <p v-if="organizationError" class="notice warning" role="alert">{{
              organizationError
            }}</p>
            <p v-if="organizationMessage" class="notice" role="status">{{ organizationMessage }}</p>
            <section
              id="artwork-panel-notes"
              v-show="detailTab === 'notes'"
              role="tabpanel"
              aria-labelledby="artwork-tab-notes"
              tabindex="0"
            >
              <dl class="artwork-facts">
                <div
                  ><dt><UiIcon name="frame" :size="15" />尺寸</dt
                  ><dd>{{ selected.width }} × {{ selected.height }} <small>px</small></dd></div
                >
                <div
                  ><dt><UiIcon name="grid" :size="15" />像素量</dt
                  ><dd
                    >{{ ((selected.width * selected.height) / 1e6).toFixed(2) }}
                    <small>MP</small></dd
                  ></div
                >
                <div
                  ><dt><UiIcon name="disk" :size="15" />檔案大小</dt
                  ><dd>{{ (selected.size / 1024 / 1024).toFixed(2) }} <small>MiB</small></dd></div
                >
                <div
                  ><dt><UiIcon name="studio" :size="15" />創作方式</dt
                  ><dd>{{ workflowLabel(selected.workflow_id) }}</dd></div
                >
              </dl>
              <section class="organization-panel" aria-label="作品管理">
                <form @submit.prevent="organize(selected, { notes: notesDraft }, '筆記已保存。')"
                  ><label for="artwork-notes">作品筆記</label
                  ><textarea
                    id="artwork-notes"
                    v-model="notesDraft"
                    rows="5"
                    maxlength="10000"
                    :disabled="saving"
                    aria-describedby="artwork-notes-help"
                    placeholder="記下這次實驗的觀察、用途或下次想調整的參數。"
                  ></textarea
                  ><p id="artwork-notes-help" class="footnote"
                    >最多 10,000 字 · {{ notesDirty ? '有尚未保存的變更' : '筆記已同步' }}。</p
                  ><div class="organization-actions"
                    ><button class="primary" :disabled="busy || saving || !notesDirty">{{
                      saving ? '保存中…' : '保存筆記'
                    }}</button
                    ><button type="button" class="secondary" :disabled="saving" @click="reloadNotes"
                      >重新讀取筆記</button
                    ></div
                  ></form
                ><p class="footnote"
                  >修訂 {{ selected.revision }} ·
                  {{
                    selected.organization_updated_at
                      ? new Date(selected.organization_updated_at).toLocaleString()
                      : '尚未整理'
                  }}</p
                ></section
              >
              <p class="footnote">封存後仍可預覽、下載與還原。</p>
            </section>
            <section
              id="artwork-panel-ratings"
              v-show="detailTab === 'ratings'"
              role="tabpanel"
              aria-labelledby="artwork-tab-ratings"
              tabindex="0"
            >
              <section class="organization-panel artwork-rating-panel" aria-label="人工評分"
                ><h3>人工評分</h3
                ><p class="footnote"
                  >1 最低、5 最高；未觀察／不適用請留空。這是個人觀察，不代表模型自動驗證。</p
                ><form
                  @submit.prevent="organize(selected, { ratings: ratingsDraft }, '評分已保存。')"
                  ><label v-for="(label, key) in ratingLabels" :key="key" :for="'rating-' + key"
                    >{{ label
                    }}<select
                      :id="'rating-' + key"
                      :aria-label="label"
                      v-model="ratingsDraft[key]"
                      :disabled="saving"
                      ><option :value="null">未評分／不適用</option
                      ><option v-for="score in 5" :key="score" :value="score"
                        >{{ score }} / 5</option
                      ></select
                    ></label
                  ><p v-if="ratingsDirty" class="footnote">評分有尚未保存變更。</p
                  ><button class="primary" :disabled="busy || saving || !ratingsDirty"
                    >保存評分</button
                  ></form
                ></section
              >
            </section>
            <ArtworkSourcesPanel
              :key="selected.id"
              v-show="detailTab === 'sources'"
              :artwork="selected"
            /> </div
        ></div>
      </div>
    </template>
    <div data-overflow-tooltip-root></div>
  </dialog>
</template>

<style scoped>
.gallery-selectionbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 16px;
  margin: 20px 0 0;
  position: sticky;
  bottom: 10px;
  z-index: 3;
  justify-content: center;
  border: 1px solid var(--border-control);
  border-radius: 12px;
  background: var(--raised);
}
.gallery-selectionbar > span:first-child {
  white-space: nowrap;
}
.gallery-selectionbar button {
  white-space: nowrap;
}
.gallery-comparison-page {
  min-width: 0;
}
.import-panel {
  background: linear-gradient(120deg, var(--asoft), var(--stage));
}
.import-controls,
.artwork-actions {
  display: flex;
  align-items: end;
  gap: 12px;
  flex-wrap: wrap;
}
.import-controls label {
  display: grid;
  gap: 9px;
  font-size: 12px;
  flex: 1;
  min-width: 0;
}
.import-controls select {
  width: 100%;
  padding: 12px;
  border: 1px solid var(--border-control);
  border-radius: 7px;
  background: var(--surface-input);
  color: var(--text-primary);
  font: inherit;
}
.artwork-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}
.artwork-card {
  min-width: 0;
  margin-bottom: 0;
}
.artwork-cover {
  display: grid;
  place-items: center;
  width: 100%;
  height: 230px;
  padding: 0;
  background: var(--stage);
  color: var(--ink3);
  border-radius: 8px;
  overflow: hidden;
}
.artwork-cover img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.artwork-card h2 {
  font-size: 14px;
  overflow-wrap: anywhere;
  margin-top: 18px;
}
.artwork-card p {
  font-size: 11px;
  overflow-wrap: anywhere;
}
.artwork-actions {
  align-items: center;
  margin-top: 18px;
  font-size: 12px;
}
.artwork-actions a {
  color: var(--accent);
}
.missing {
  color: var(--warm);
}
.preview-heading button {
  flex-shrink: 0;
}
.artwork-info h3 {
  font-size: 13px;
  margin-top: 20px;
}
.artwork-info dl {
  display: grid;
  grid-template-columns: 1fr 1.2fr;
  gap: 10px;
}
.artwork-info dt {
  color: var(--ink3);
}
.artwork-info dd {
  margin: 0;
}
.artwork-info details {
  margin-top: 24px;
}
.artwork-info summary {
  cursor: pointer;
}
@media (max-width: 1100px) {
  .artwork-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 700px) {
  .artwork-grid {
    grid-template-columns: 1fr;
  }
  .import-controls label {
    flex-basis: 100%;
  }
}
.organization-panel select {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 10px;
  font: inherit;
}
.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 18px;
}
.card-title h2 {
  margin: 0;
}
.archive-badge,
.favorite-badge {
  font-size: 10px;
  border: 1px solid var(--border-control);
  border-radius: 20px;
  padding: 4px 8px;
  color: var(--accent);
}
.note-excerpt {
  white-space: pre-wrap;
  color: var(--ink2);
  max-height: 100px;
  overflow: hidden;
}
.organization-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 12px;
}
.organization-panel {
  border: 1px solid var(--border-control);
  background: var(--panel);
  border-radius: 10px;
  padding: 16px;
}
.organization-panel h3 {
  margin-top: 0;
}
.organization-panel label {
  display: block;
  margin: 18px 0 10px;
}
.organization-panel textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  padding: 12px;
  resize: vertical;
  line-height: 1.6;
}
.organization-panel .notice {
  padding: 12px;
  margin-bottom: 0;
}
.preview-heading small {
  font-size: 12px;
  font-weight: normal;
  color: var(--text-muted);
}
</style>
