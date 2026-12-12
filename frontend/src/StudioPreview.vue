<script setup lang="ts">
import WorkspaceIllustration from './WorkspaceIllustration.vue'
import { computed, nextTick, onActivated, onDeactivated, onBeforeUnmount, ref, watch } from 'vue'
import { api, apiJson } from './apiClient'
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
  }>(),
  { title: '文字創作', family: '', job: null },
)
const emit = defineEmits<{ gallery: [id: string]; reuse: [id: string] }>()
type Output = {
  index: number
  filename: string
  saved: boolean
  local_available: boolean
  width: number | null
  height: number | null
  seed?: string | null
}
const outputs = ref<Output[]>([]),
  selected = ref(0),
  image = ref(''),
  error = ref(''),
  loading = ref(false)
const actual = ref<{ width: number; height: number } | null>(null)
const importing = ref(false)
const reads = createRequestScope()
const output = computed(() => outputs.value.find((item) => item.index === selected.value))
const size = computed(
  () =>
    actual.value ||
    (output.value?.width && output.value.height
      ? { width: output.value.width, height: output.value.height }
      : null),
)
const canvas = ref<HTMLElement>()
const viewport = ref<HTMLElement>()
const zoom = ref(1)
const fullscreen = ref(false)
const fullscreenError = ref(false)
function onFullscreenChange() {
  fullscreen.value = document.fullscreenElement === canvas.value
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
function changeZoom(value: number) {
  const area = viewport.value
  if (!area) return
  const x = (area.scrollLeft + area.clientWidth / 2) / area.scrollWidth
  const y = (area.scrollTop + area.clientHeight / 2) / area.scrollHeight
  zoom.value = Math.max(1, Math.min(5, value))
  nextTick(() => {
    area.scrollLeft = area.scrollWidth * x - area.clientWidth / 2
    area.scrollTop = area.scrollHeight * y - area.clientHeight / 2
  })
}
function release() {
  zoom.value = 1
  fullscreen.value = false
  fullscreenError.value = false
  if (image.value) URL.revokeObjectURL(image.value)
  image.value = ''
  actual.value = null
}
async function load(manifest = true) {
  const request = reads.begin(),
    job = props.job
  release()
  error.value = ''
  loading.value = false
  if (manifest) {
    outputs.value = []
    selected.value = 0
  }
  if (!job || job.status !== 'completed') return
  loading.value = true
  try {
    if (manifest) {
      const result = await apiJson<{ items: Output[] }>('jobs/' + job.id + '/results', {
        signal: request.signal,
      })
      if (!request.isCurrent()) return
      outputs.value = result.items
    }
    if (!output.value) throw new Error('此任務沒有可顯示的結果圖片。')
    const response = await fetch(`/api/jobs/${job.id}/results/${selected.value}/image`, {
      signal: request.signal,
    })
    if (!response.ok) {
      const value = await response.json().catch(() => ({}))
      throw new Error(value.detail || '結果圖片無法讀取。')
    }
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
  () => [props.job?.id, props.job?.status, props.job?.revision],
  () => void load(),
  { immediate: true },
)
onBeforeUnmount(() => {
  reads.dispose()
  release()
})
let deactivated = false
onDeactivated(() => {
  deactivated = true
  reads.cancel()
  release()
})
onActivated(() => {
  if (deactivated) {
    deactivated = false
    void load()
  }
})
function imageFailed() {
  error.value = '圖片無法解碼'
  release()
}
let lastDisplayedJob = ''
function loaded(event: Event) {
  const img = event.target as HTMLImageElement
  actual.value = { width: img.naturalWidth, height: img.naturalHeight }
  if (props.textWorkbench && props.job && selected.value === 0) rememberPreview(props.job.id, img)
  if (props.textWorkbench && props.job && props.job.id !== lastDisplayedJob) {
    lastDisplayedJob = props.job.id
    const stage = img.closest<HTMLElement>('.studio-stage')
    if (stage) stage.scrollTop = 0
  }
}
async function importImage() {
  const id = props.job?.id
  const source = output.value
  if (!id || !source || importing.value) return
  importing.value = true
  error.value = ''
  try {
    const result = await api<{
      imported: unknown[]
      existing: unknown[]
      errors: { message: string }[]
    }>('jobs/' + id + '/artworks', 'POST')
    if (!result.imported.length && !result.existing.length)
      throw new Error(result.errors[0]?.message || '作品匯入失敗。')
    if (props.job?.id === id) {
      source.saved = true
      if (result.imported.length) source.local_available = true
    }
  } catch (cause) {
    if (props.job?.id === id)
      error.value = cause instanceof Error ? cause.message : '作品匯入失敗。'
  } finally {
    importing.value = false
  }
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
      ><div class="comparison-chips"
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
      ><div class="stage-dimensions"
        >{{ size ? size.width + ' × ' + size.height : job ? '尺寸待讀取' : width + ' × ' + height
        }}<span v-if="compact && job" :title="job.id"> · 任務 {{ job.id.slice(0, 8) }}</span></div
      ><a
        v-if="image && output"
        :href="image"
        class="icon-action download-result"
        :download="output.filename"
        aria-label="下載目前原圖"
        title="下載目前原圖"
        ><UiIcon name="download" :size="18" /></a
    ></div>
    <div v-if="job && (!compact || outputs.length > 1)" class="stage-result-meta"
      ><span v-if="!compact" class="result-identifier">任務 {{ job.id }}</span
      ><label v-if="outputs.length > 1"
        >結果<select v-model="selected" :disabled="loading" @change="load(false)"
          ><option v-for="item in outputs" :key="item.index" :value="item.index"
            >{{ item.index + 1 }} · {{ item.filename }}</option
          ></select
        ></label
      ></div
    >
    <div v-if="image" ref="canvas" class="result-canvas" @fullscreenchange="onFullscreenChange">
      <div
        ref="viewport"
        class="result-viewport"
        :style="{ '--zoom': zoom }"
        :tabindex="zoom > 1 ? 0 : undefined"
      >
        <img :src="image" alt="所選任務的生成結果" @load="loaded" @error="imageFailed" />
      </div>
      <div class="result-tools" role="group" aria-label="預覽縮放">
        <button
          type="button"
          class="icon-action"
          title="縮小"
          aria-label="縮小"
          :disabled="zoom <= 1"
          @click="changeZoom(zoom - 0.25)"
          ><UiIcon name="minus" :size="17"
        /></button>
        <span aria-live="polite">{{ Math.round(zoom * 100) }}%</span>
        <button
          type="button"
          class="icon-action"
          title="放大"
          aria-label="放大"
          :disabled="zoom >= 5"
          @click="changeZoom(zoom + 0.25)"
          ><UiIcon name="plus" :size="17"
        /></button>
        <button
          type="button"
          class="icon-action"
          title="符合畫布"
          aria-label="符合畫布"
          @click="changeZoom(1)"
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
      ><template v-if="loading"><span role="status">正在讀取結果圖片…</span></template
      ><template v-else-if="error"
        ><p role="alert">{{ error }}</p
        ><button class="secondary" @click="load()">重新讀取結果</button></template
      ><template v-else-if="job"
        ><span>{{
          job.status === 'completed'
            ? '結果待讀取'
            : job.status === 'running'
              ? '生成中'
              : job.status === 'queued'
                ? '等待引擎生成'
                : '此任務尚無完成結果'
        }}</span
        ><p v-if="job.progress?.percent != null">{{ job.progress.percent }}%</p
        ><p v-if="job.error">{{ job.error }}</p></template
      ><template v-else
        ><WorkspaceIllustration kind="canvas" /><span>準備下一張作品</span
        ><p>設定好後按「生成圖片」。</p></template
      ></div
    >
    <TextResultActions
      v-if="textWorkbench && image && job?.status === 'completed'"
      :size="size"
      :seed="output?.seed"
      :saved="!!output?.saved"
      :busy="importing"
      @reuse="emit('reuse', job.id)"
      @gallery="emit('gallery', job.id)"
      @save="importImage"
    />
    <p v-if="textWorkbench && image && error" class="notice warning" role="alert">{{ error }}</p>
    <p v-else-if="job?.status === 'completed' && !(textWorkbench && image)" class="stage-caption"
      >{{
        output?.saved
          ? output.local_available
            ? '顯示已保存原圖，可離線讀取。'
            : '作品庫原圖遺失；目前讀取原引擎結果，請檢查備份。'
          : '僅預覽原引擎結果；尚未保存到作品庫。'
      }}<button v-if="!compact" class="secondary" @click="emit('gallery', job!.id)">{{
        output?.saved ? '前往作品庫' : '前往作品庫匯入'
      }}</button></p
    >
    <p v-else-if="!(textWorkbench && image)" class="stage-caption"
      >預覽依實際輸出尺寸顯示，不同模型的結果比例可能不同。</p
    >
  </section>
</template>
