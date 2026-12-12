<script setup lang="ts">
import WorkspaceIllustration from './WorkspaceIllustration.vue'
import {
  computed,
  inject,
  nextTick,
  onActivated,
  onDeactivated,
  onBeforeUnmount,
  ref,
  watch,
} from 'vue'
import { api, apiResponse, ApiError } from './apiClient'
import { openResultArtwork, useResultStage, type Output } from './resultStage'
import { jobStatusLabels } from './generationNavigation'
import { studioNavigation } from './studioNavigation'
import { useCanvasZoom } from './useCanvasZoom'
import { useStudioPreferences } from './studioPreferences'
import { createRequestScope } from './requestScope'
import type { Job } from './jobEvents'
import { rememberPreview } from './recentPreviews'
import UiIcon from './UiIcon.vue'
import TextResultActions from './TextResultActions.vue'
const props = withDefaults(
  defineProps<{
    width: number
    height: number
    title?: string
    family?: string
    job?: Job | null
    compact?: boolean
    textWorkbench?: boolean
    krea?: boolean
    seed?: string
    inactive?: boolean
  }>(),
  { title: '文字創作', family: '', job: null },
)
const emit = defineEmits<{ gallery: [id: string]; reuse: [id: string]; imported: [key: string] }>()
const navigation = inject(studioNavigation, null)
const display = useStudioPreferences()
const essential = computed(() => display.value.uiStyle === 'essential')
const openArtwork = inject(openResultArtwork, null)
const stage = useResultStage()
const selected = computed(() =>
  props.job?.id === stage.selection.value.id ? stage.selection.value.index : 0,
)
const outputs = computed(() => stage.manifests.get(props.job?.id ?? '')?.items || [])
const output = computed(() => outputs.value.find((item) => item.index === selected.value))
const key = computed(() => props.job?.id + ':' + selected.value)
const image = ref(''),
  error = ref(''),
  loading = ref(false)
const actual = ref<{ width: number; height: number } | null>(null)
const saving = ref(false)
const confirmFavorite = ref<HTMLDialogElement>()
const actionErrors = ref(new Map<string, string>())
const actionError = computed(() => actionErrors.value.get(key.value))
const favoriteLabel = computed(() =>
  !output.value?.saved ? '匯入並收藏' : output.value.favorite ? '取消收藏' : '收藏作品',
)
const info = ref<HTMLDialogElement>()
const infoOpen = ref(false)
function showInfo() {
  infoOpen.value = true
  info.value?.showModal()
}
const reads = createRequestScope()
const recentPosition = computed(() =>
  stage.entries.value.findIndex(
    (entry) => entry.job.id === props.job?.id && entry.index === selected.value,
  ),
)
const position = computed(() =>
  recentPosition.value < 0
    ? outputs.value.findIndex((item) => item.index === selected.value)
    : recentPosition.value,
)
const sequence = computed(() =>
  recentPosition.value < 0
    ? outputs.value.map((item) => ({ job: props.job!, index: item.index }))
    : stage.entries.value,
)
function move(delta: number) {
  if (position.value < 0) return
  const target = sequence.value[position.value + delta]
  if (target) stage.select(target.job.id, target.index)
}
const canMoveBack = computed(() => position.value > 0)
const canMoveNext = computed(
  () => position.value >= 0 && position.value + 1 < sequence.value.length,
)
const size = computed(
  () =>
    actual.value ||
    (output.value?.width && output.value.height
      ? { width: output.value.width, height: output.value.height }
      : null),
)
const canvas = ref<HTMLElement>()
const viewport = ref<HTMLElement>()
const { scale, pixels, canPan, dragging, start, pan, stop, change, step, canZoomOut, canZoomIn } =
  useCanvasZoom(viewport, actual)
function beginPan(event: PointerEvent) {
  canvas.value?.focus({ preventScroll: true })
  start(event)
}
function onCanvasKey(event: KeyboardEvent) {
  if (
    !essential.value ||
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === 229 ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    document.querySelector('dialog[open]') ||
    (event.target instanceof HTMLElement &&
      event.target.closest(
        'input, textarea, select, [contenteditable], [role="menu"], [role="listbox"], canvas',
      ))
  )
    return
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
  event.preventDefault()
  canvas.value?.focus({ preventScroll: true })
  move(event.key === 'ArrowRight' ? 1 : -1)
}
const percent = computed(() => Number((scale.value * 100).toFixed(1)) + '%')
const fullscreen = ref(false)
const fullscreenError = ref(false)
function onFullscreenChange() {
  fullscreen.value = document.fullscreenElement === canvas.value
  canvas.value?.focus({ preventScroll: true })
}
async function toggleFullscreen() {
  fullscreenError.value = false
  try {
    if (document.fullscreenElement === canvas.value) await document.exitFullscreen()
    else await canvas.value?.requestFullscreen()
  } catch {
    fullscreenError.value = true
  }
}
function release() {
  stop()
  confirmFavorite.value?.close()
  info.value?.close()
  fullscreenError.value = false
  if (image.value) URL.revokeObjectURL(image.value)
  image.value = ''
  actual.value = null
}
let deactivated = false
async function load() {
  const request = reads.begin()
  const job = props.job,
    index = selected.value
  release()
  error.value = ''
  loading.value = false
  if (deactivated || props.inactive || job?.status !== 'completed') return
  loading.value = true
  try {
    const items = await stage.read(job)
    if (!request.isCurrent()) return
    if (!items.some((item) => item.index === index)) throw new Error('此任務沒有指定的結果圖片。')
    const response = await apiResponse(`jobs/${job.id}/results/${index}/image`, {
      signal: request.signal,
    })
    const blob = await response.blob()
    if (request.isCurrent()) image.value = URL.createObjectURL(blob)
  } catch (cause) {
    if (request.isCurrent() && !request.signal.aborted)
      error.value = cause instanceof Error ? cause.message : '結果讀取失敗。'
  } finally {
    if (request.isCurrent()) loading.value = false
  }
}
watch(
  [key, () => props.job?.status, () => props.job?.revision, () => props.inactive],
  () => void load(),
  { immediate: true },
)
onBeforeUnmount(() => {
  reads.dispose()
  release()
})
onDeactivated(() => {
  deactivated = true
  fullscreen.value = false
  reads.cancel()
  release()
})
onActivated(() => {
  if (deactivated) {
    deactivated = false
    void load()
  }
})
function imageFailed(event: Event) {
  if ((event.target as HTMLImageElement).src !== image.value) return
  error.value = '圖片無法解碼'
  release()
}
let lastDisplayedJob = ''
function loaded(event: Event) {
  const img = event.target as HTMLImageElement
  if (img.src !== image.value || !props.job) return
  actual.value = { width: img.naturalWidth, height: img.naturalHeight }
  rememberPreview(key.value, img)
  if (props.textWorkbench && props.job.id !== lastDisplayedJob) {
    lastDisplayedJob = props.job.id
    const stage = img.closest<HTMLElement>('.studio-stage')
    if (stage) stage.scrollTop = 0
  }
}
type Artwork = {
  id: string
  job_id: string
  revision: number
  favorite: boolean
  source?: { filename: string }
  image_available: boolean
  thumbnail_available: boolean
}
function updateArtwork(id: string, source: Output, item: Artwork) {
  if (
    item.job_id !== id ||
    (item.source && item.source.filename !== source.filename) ||
    (source.artwork_id && source.artwork_id !== item.id)
  )
    throw new Error('作品資料與選取的結果不同，請重新讀取。')
  const target = stage.manifests.get(id)?.items.find((entry) => entry.index === source.index)
  if (!target || target.filename !== source.filename || (target.revision ?? -1) > item.revision)
    return
  Object.assign(target, {
    artwork_id: item.id,
    saved: true,
    local_available: item.image_available,
    thumbnail_available: item.thumbnail_available,
    favorite: item.favorite,
    revision: item.revision,
  })
}
async function saveOutput(action: 'import' | 'favorite' | 'unfavorite') {
  const id = props.job?.id,
    source = output.value,
    original = key.value
  if (!id || saving.value) return false
  if (!source) {
    actionErrors.value.set(original, '結果資料尚未就緒，請先重新讀取結果。')
    return false
  }
  saving.value = true
  actionErrors.value.delete(original)
  let imported = false
  try {
    let artworkId = source.artwork_id,
      revision = source.revision,
      favorite = source.favorite
    if (!source.saved) {
      const result = await api<{
        imported: Artwork[]
        existing: Artwork[]
        errors: { message: string }[]
      }>('jobs/' + id + '/artworks?index=' + source.index, 'POST')
      const item = result.imported[0] || result.existing[0]
      if (!item) throw new Error(result.errors[0]?.message || '作品匯入失敗。')
      updateArtwork(id, source, item)
      emit('imported', original)
      imported = true
      artworkId = item.id
      revision = item.revision
      favorite = item.favorite
    } else if (action === 'import' && !source.local_available)
      throw new Error('作品庫原圖遺失，請檢查備份。')
    if (action === 'import' || favorite === (action === 'favorite')) return true
    if (!artworkId || revision == null) throw new Error('無法確認作品版本，請重新讀取。')
    const path = 'artworks/' + artworkId
    try {
      const item = await api<Artwork>(path + '/organization', 'PATCH', {
        revision,
        favorite: action === 'favorite',
      })
      updateArtwork(id, source, item)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        const current = await api<Artwork>(path).catch(() => null)
        if (current?.id === artworkId && current.job_id === id) updateArtwork(id, source, current)
      }
      throw cause
    }
    return true
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : '操作失敗。'
    actionErrors.value.set(
      original,
      (imported ? '已匯入作品庫，收藏未確認。請核對星號狀態，若尚未收藏可再按一次。' : '') + reason,
    )
    return false
  } finally {
    saving.value = false
  }
}
function importImage() {
  return saveOutput('import')
}
defineExpose({ importImage, gallery })
function toggleFavorite() {
  if (!output.value || saving.value) return
  if (!output.value.saved) confirmFavorite.value?.showModal()
  else void saveOutput(output.value.favorite ? 'unfavorite' : 'favorite')
}
function confirmImport() {
  if (!confirmFavorite.value?.open) return
  confirmFavorite.value.close()
  void saveOutput('favorite')
}
function gallery() {
  if (!props.job) return
  if (output.value?.artwork_id && openArtwork) openArtwork(props.job.id, output.value.artwork_id)
  else emit('gallery', props.job.id)
}
</script>
<template>
  <section
    class="studio-preview"
    aria-label="創作畫布"
    :style="{ '--canvas-ratio': (size?.width || width) / (size?.height || height) }"
  >
    <div class="stage-heading"
      ><strong><UiIcon name="gallery" :size="18" />成圖預覽</strong
      ><div v-if="!essential || !job" class="comparison-chips"
        ><span>{{ title }}</span
        ><span v-if="family">{{ family }}</span
        ><span
          v-if="job"
          class="result-origin"
          :class="{ saved: output?.saved && output.local_available }"
          >{{
            output?.saved
              ? output.local_available
                ? '已存入作品庫'
                : '作品庫原圖遺失'
              : '任務結果'
          }}</span
        ><span v-if="compact && job">{{
          job.status === 'completed'
            ? '已完成'
            : job.status === 'running'
              ? '生成中'
              : job.status === 'queued'
                ? '排隊中'
                : '尚未完成'
        }}</span></div
      ><div v-if="!krea || !actual" class="stage-dimensions"
        >{{ size ? size.width + ' × ' + size.height : job ? '尺寸待讀取' : width + ' × ' + height
        }}<span v-if="compact && job" :title="job.id"> · 任務 {{ job.id.slice(0, 8) }}</span></div
      >
      <div v-if="actual && output && job" class="canvas-actions" role="group" aria-label="成圖工具">
        <button
          type="button"
          class="icon-action"
          title="成圖資訊"
          aria-label="成圖資訊"
          aria-haspopup="dialog"
          @click="showInfo"
          ><UiIcon name="info" :size="18"
        /></button>
        <button
          type="button"
          class="icon-action result-favorite"
          :aria-pressed="!!output.favorite"
          :title="favoriteLabel"
          :aria-label="favoriteLabel"
          :aria-haspopup="!output.saved ? 'dialog' : undefined"
          :disabled="saving"
          @click="toggleFavorite"
          ><UiIcon name="star" :size="18"
        /></button>
        <a
          :href="image"
          class="icon-action download-result"
          :download="output.filename"
          aria-label="下載目前原圖"
          title="下載目前原圖"
          ><UiIcon name="download" :size="18"
        /></a>
        <button
          v-if="essential && textWorkbench && !krea"
          type="button"
          class="icon-action"
          aria-label="沿用這張的設定"
          title="沿用這張的設定"
          @click="emit('reuse', job.id)"
          ><UiIcon name="refresh" :size="18"
        /></button>
        <button
          v-if="!compact && !krea && (essential || !textWorkbench)"
          type="button"
          class="secondary canvas-import"
          :disabled="saving"
          @click="output.saved ? gallery() : importImage()"
        >
          <UiIcon :name="output.saved ? 'gallery' : 'import'" :size="16" />{{
            output.saved ? '開啟作品庫' : essential ? '保存這張' : '匯入作品庫'
          }}
        </button>
      </div>
    </div>
    <dialog
      v-if="job && output && !output.saved"
      ref="confirmFavorite"
      class="result-info favorite-confirm"
      aria-label="匯入並收藏"
    >
      <h2>匯入並收藏這張圖？</h2>
      <p>將第 {{ selected + 1 }} 張原圖存入作品庫並加上星號。</p>
      <p class="footnote">{{ output.filename }} · 任務 {{ job.id }}</p>
      <footer>
        <button type="button" class="secondary" autofocus @click="confirmFavorite?.close()"
          >取消</button
        >
        <button type="button" class="primary" :disabled="saving" @click="confirmImport"
          >匯入並收藏</button
        >
      </footer>
    </dialog>
    <dialog
      v-if="job && output"
      ref="info"
      class="result-info"
      aria-label="成圖資訊"
      @close="infoOpen = false"
    >
      <header
        ><h2>成圖資訊</h2
        ><button type="button" class="secondary" @click="info?.close()">關閉</button></header
      >
      <dl v-if="infoOpen">
        <dt>任務</dt><dd>{{ job.id }}</dd> <dt>結果</dt
        ><dd>{{ selected + 1 }} / {{ outputs.length }} · {{ output.filename }}</dd> <dt>模型</dt
        ><dd>{{ job.checkpoint }}</dd> <dt>流程</dt><dd>{{ job.workflow_id || title }}</dd>
        <dt>尺寸</dt><dd>{{ size?.width }} × {{ size?.height }}</dd> <dt>Seed</dt
        ><dd>{{ output.seed ?? seed ?? '未記錄' }}</dd> <dt>建立時間</dt
        ><dd>{{ new Date(job.created_at).toLocaleString() }}</dd> <dt>儲存狀態</dt
        ><dd>{{
          output.saved
            ? output.local_available
              ? '已存入作品庫'
              : '作品庫原圖遺失，目前讀取引擎結果'
            : '僅預覽，尚未匯入作品庫'
        }}</dd>
      </dl>
    </dialog>
    <div v-if="job && ((!compact && !essential) || outputs.length > 1)" class="stage-result-meta"
      ><span v-if="!compact && !essential" class="result-identifier">任務 {{ job.id }}</span
      ><label v-if="outputs.length > 1"
        >結果<select
          :value="selected"
          @change="stage.select(job.id, Number(($event.target as HTMLSelectElement).value))"
          ><option v-for="item in outputs" :key="item.index" :value="item.index"
            >{{ item.index + 1 }} · {{ item.filename }}</option
          ></select
        ></label
      ></div
    >
    <div
      v-if="job?.status === 'completed'"
      ref="canvas"
      role="group"
      aria-label="成圖畫布"
      :tabindex="essential ? 0 : undefined"
      :aria-keyshortcuts="essential ? 'ArrowLeft ArrowRight' : undefined"
      @keydown="onCanvasKey"
      class="result-canvas"
      @fullscreenchange="onFullscreenChange"
    >
      <button
        v-if="essential"
        type="button"
        class="icon-action result-step previous"
        aria-label="上一張"
        title="上一張"
        :disabled="!canMoveBack"
        @click="move(-1)"
        ><UiIcon name="arrow" :size="18"
      /></button>
      <button
        v-if="essential"
        type="button"
        class="icon-action result-step next"
        aria-label="下一張"
        title="下一張"
        :disabled="!canMoveNext"
        @click="move(1)"
        ><UiIcon name="arrow" :size="18"
      /></button>
      <div
        v-if="image"
        ref="viewport"
        class="result-viewport"
        :class="{ pannable: canPan, dragging }"
        @pointerdown="beginPan"
        @pointermove="pan"
        @pointerup="stop"
        @pointercancel="stop"
        @lostpointercapture="stop"
        @dblclick="change(scale === 1 ? null : 1)"
      >
        <img
          :key="image"
          :style="pixels"
          draggable="false"
          :src="image"
          :alt="krea ? 'Krea 2 生成結果' : '所選任務的生成結果'"
          @load="loaded"
          @error="imageFailed"
        />
      </div>
      <div v-else class="empty-canvas result-wait">
        <template v-if="error"
          ><p role="alert">{{ error }}</p
          ><button type="button" class="secondary" @click="load()">重新讀取結果</button></template
        >
        <span v-else role="status">{{ loading ? '正在讀取結果圖片…' : '結果待讀取' }}</span>
      </div>
      <div v-if="actual && scale" class="result-tools" role="group" aria-label="預覽縮放">
        <button
          type="button"
          class="icon-action"
          title="縮小"
          aria-label="縮小"
          :disabled="!canZoomOut"
          @click="step(-1)"
          ><UiIcon name="minus" :size="17"
        /></button>
        <button
          type="button"
          class="text-button actual-size"
          title="原寸（100%）"
          :aria-label="'原寸，目前倍率 ' + percent"
          @click="change(1)"
          >{{ percent }}</button
        >
        <button
          type="button"
          class="icon-action"
          title="放大"
          aria-label="放大"
          :disabled="!canZoomIn"
          @click="step(1)"
          ><UiIcon name="plus" :size="17"
        /></button>
        <button
          type="button"
          class="icon-action"
          title="符合畫布"
          aria-label="符合畫布"
          @click="change(null)"
          ><UiIcon name="fit" :size="17"
        /></button>
        <button
          type="button"
          class="icon-action"
          :title="fullscreen ? '退出全螢幕' : '全螢幕'"
          :aria-label="fullscreen ? '退出全螢幕' : '全螢幕'"
          @click="toggleFullscreen"
          ><UiIcon :name="fullscreen ? 'exit' : 'full'" :size="17"
        /></button>
      </div>
      <span v-if="fullscreenError" role="status">無法開啟全螢幕，仍可在畫布縮放。</span>
    </div>
    <div
      v-else
      class="empty-canvas"
      :style="{ aspectRatio: size ? size.width + ' / ' + size.height : width + ' / ' + height }"
      ><template v-if="job"
        ><span>{{
          job.status === 'running'
            ? '生成中'
            : job.status === 'queued'
              ? '等待引擎生成'
              : jobStatusLabels[job.status] || '此任務尚無完成結果'
        }}</span
        ><p v-if="job.status === 'running' && job.progress?.percent != null"
          >{{ job.progress.percent }}%</p
        ><p v-if="job.error">{{ job.error }}</p></template
      ><template v-else
        ><WorkspaceIllustration kind="canvas" /><span>準備下一張作品</span
        ><p>設定好後按「生成圖片」。</p>
        <div v-if="navigation && essential" class="empty-actions">
          <button v-if="!compact" type="button" class="secondary" @click="navigation.recipes"
            ><UiIcon name="layers" :size="16" />選擇起始配方</button
          >
          <button type="button" class="secondary" @click="navigation.assets"
            ><UiIcon name="assets" :size="16" />前往參考素材</button
          >
        </div></template
      ></div
    >
    <p v-if="actionError" class="notice warning" role="alert">{{ actionError }}</p>
    <TextResultActions
      v-if="textWorkbench && (!essential || krea) && actual && job?.status === 'completed'"
      :size="size"
      :seed="output?.seed ?? seed"
      :saved="!!output?.saved"
      :busy="saving"
      :reuse-disabled="krea && !seed"
      @reuse="emit('reuse', job.id)"
      @gallery="gallery"
      @save="importImage"
    />
    <p
      v-if="
        job?.status === 'completed' &&
        (!textWorkbench || error || (output?.saved && !output.local_available))
      "
      class="stage-caption"
    >
      {{
        output?.saved
          ? output.local_available
            ? error
              ? '已匯入作品庫，暫時無法顯示。'
              : '顯示已保存原圖，可離線讀取。'
            : error
              ? '作品庫原圖遺失，無法讀取引擎結果，請檢查備份。'
              : '作品庫原圖遺失，目前讀取原引擎結果，請檢查備份。'
          : error
            ? '未能讀取結果，請重試或檢查原引擎。'
            : '僅預覽原引擎結果，尚未保存到作品庫。'
      }}
      <button
        v-if="essential && !compact && outputs.length > 1"
        type="button"
        class="secondary"
        @click="emit('gallery', job.id)"
        >管理整批</button
      >
      <button
        v-else-if="!compact && (!image || error || (!essential && !output?.saved))"
        type="button"
        class="secondary"
        @click="gallery"
        >{{ output?.saved ? '前往作品庫' : '前往作品庫匯入' }}</button
      >
    </p>
    <p v-else-if="!job || job.status !== 'completed'" class="stage-caption"
      >預覽依實際輸出尺寸顯示，不同模型的結果比例可能不同。</p
    >
  </section>
</template>
