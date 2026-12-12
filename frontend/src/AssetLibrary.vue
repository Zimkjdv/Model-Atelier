<script setup lang="ts">
import WorkspaceIllustration from './WorkspaceIllustration.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { apiJson } from './apiClient'
import { createRequestScope } from './requestScope'
import { fluxImageId } from './fluxExtensions'
import UiIcon from './UiIcon.vue'
import DialogAppearance from './DialogAppearance.vue'
import LibraryLayout from './LibraryLayout.vue'
import { vMasonry } from './masonry'
import { useStudioPreferences } from './studioPreferences'
const display = useStudioPreferences()
const layout = computed(() => display.value.assets)
const emit = defineEmits<{
  use: [id: string, purpose: string]
  dirty: [value: boolean]
  'open-flux-image': []
}>()
const uploadOpen = ref(false)
const failedThumbnails = ref(new Set<string>())
type Purpose = 'unspecified' | 'style' | 'character' | 'composition'
type Asset = {
  id: string
  title: string
  width: number
  height: number
  size: number
  archived: boolean
  purpose: Purpose
  revision: number
  image_available?: boolean
  preprocessing: {
    version: number
    library_version: string
    source_format?: string
    source_size?: number[]
    operations?: string[]
  } | null
}
type Workflow = {
  id: string
  name: string
  implemented: boolean
  image_count: number
  input_requirement: string
  control: string
}
const purposes: Record<Purpose, string> = {
  unspecified: '未指定',
  style: '畫風',
  character: '角色',
  composition: '結構',
}
const purpose = ref<Purpose>('unspecified'),
  filter = ref(''),
  workflows = ref<Workflow[]>([])
const items = ref<Asset[]>([]),
  busy = ref(false),
  error = ref(''),
  message = ref(''),
  archived = ref(false),
  search = ref('')
const editing = ref<string | null>(null),
  title = ref('')
const dialog = ref<HTMLDialogElement | null>(null),
  selected = ref<Asset | null>(null),
  mutating = ref(false)
const nameTooltip = ref<{ id: string; text: string; left: number; top: number } | null>(null)
const nameTooltipElement = ref<HTMLElement | null>(null)
let nameTooltipAnchor: HTMLElement | null = null
let nameTooltipTimer: ReturnType<typeof setTimeout> | undefined
let nameTooltipHovered = false
function hideAssetName() {
  clearTimeout(nameTooltipTimer)
  nameTooltip.value = null
  nameTooltipAnchor = null
  nameTooltipHovered = false
}
function keepAssetName() {
  clearTimeout(nameTooltipTimer)
  nameTooltipHovered = true
}
function leaveAssetName() {
  clearTimeout(nameTooltipTimer)
  nameTooltipTimer = setTimeout(() => {
    if (!nameTooltipHovered && document.activeElement !== nameTooltipAnchor) hideAssetName()
  }, 120)
}
function leaveNameTooltip() {
  nameTooltipHovered = false
  leaveAssetName()
}
async function showAssetName(item: Asset, event: Event) {
  const anchor = event.currentTarget as HTMLElement
  clearTimeout(nameTooltipTimer)
  if (anchor.scrollWidth <= anchor.clientWidth) return hideAssetName()
  nameTooltipAnchor = anchor
  nameTooltipHovered = false
  const bounds = anchor.getBoundingClientRect()
  nameTooltip.value = { id: item.id, text: item.title, left: bounds.left, top: bounds.top }
  await nextTick()
  if (nameTooltip.value?.id !== item.id || !nameTooltipElement.value || !anchor.isConnected) return
  const tooltip = nameTooltipElement.value.getBoundingClientRect()
  nameTooltip.value.left = Math.max(
    12,
    Math.min(bounds.left, window.innerWidth - tooltip.width - 12),
  )
  nameTooltip.value.top =
    bounds.top >= tooltip.height + 20
      ? bounds.top - tooltip.height - 8
      : Math.min(bounds.bottom + 8, window.innerHeight - tooltip.height - 12)
}
function dismissAssetName(event: KeyboardEvent) {
  if (event.key === 'Escape' && nameTooltip.value) {
    event.preventDefault()
    hideAssetName()
  }
}
const destinations = [
  ['unspecified', '圖片重繪'],
  ['inpaint', '局部修補'],
  ['composition', '結構引導'],
  ['style', '畫風參考'],
  ['character', '角色外觀參考'],
  ['flux', 'FLUX VAE 圖生圖'],
] as const
const detailRead = createRequestScope()
const checking = ref(false)
const missing = ref(false)
async function handoff(item: Asset, target: string) {
  if (item.archived || checking.value || editing.value !== null) return
  const request = detailRead.begin()
  checking.value = true
  error.value = ''
  try {
    const current = await api<Asset>('/' + item.id, { signal: request.signal })
    if (!request.isCurrent()) return
    if (current.id !== item.id || current.archived)
      throw new Error('素材已封存或已變更，請重新整理後確認。')
    if (current.image_available === false) throw new Error('素材檔案已遺失，請還原檔案後再帶入。')
    if (item.revision !== current.revision) throw new Error('素材資料已更新，請重新整理後確認。')
    emit('use', item.id, target)
  } catch (e) {
    if (request.isCurrent()) error.value = e instanceof Error ? e.message : '無法確認素材狀態。'
  } finally {
    if (request.isCurrent()) checking.value = false
  }
}
let opener: HTMLElement | null = null
const dirty = computed(() => {
  const item =
    selected.value?.id === editing.value
      ? selected.value
      : items.value.find((item) => item.id === editing.value)
  return !!item && (title.value !== item.title || purpose.value !== item.purpose)
})
watch([dirty, mutating], () => emit('dirty', dirty.value || mutating.value), { flush: 'sync' })
function editAsset(item: Asset) {
  editing.value = item.id
  title.value = item.title
  purpose.value = item.purpose
  if (!selected.value)
    void nextTick(() =>
      document.querySelector<HTMLInputElement>('.asset-card .asset-title-input')?.focus(),
    )
}
function finishCardEdit(id: string) {
  editing.value = null
  void nextTick(() => {
    const cover = document.querySelector<HTMLButtonElement>('[data-asset-cover="' + id + '"]')
    const edit = cover?.closest('.asset-card')?.querySelector<HTMLButtonElement>('.asset-edit')
    ;(edit || cover)?.focus()
  })
}
async function openAsset(item: Asset, event: Event) {
  if (checking.value) return
  if (editing.value && dirty.value && !window.confirm('素材資料尚未保存，確定放棄編輯？')) return
  hideAssetName()
  editing.value = null
  missing.value = false
  selected.value = item
  opener = event.currentTarget as HTMLElement
  error.value = ''
  await nextTick()
  dialog.value?.showModal()
  const read = detailRead.begin()
  try {
    const full = await api<Asset>('/' + item.id, { signal: read.signal })
    if (
      read.isCurrent() &&
      selected.value === item &&
      full.id === item.id &&
      full.revision === item.revision
    )
      selected.value = { ...item, preprocessing: full.preprocessing }
  } catch (e) {
    if (read.isCurrent()) error.value = e instanceof Error ? e.message : '前處理資訊無法讀取。'
  }
}
function closeAsset() {
  if (mutating.value || (dirty.value && !window.confirm('素材資料尚未保存，確定放棄編輯並關閉？')))
    return
  detailRead.cancel()
  checking.value = false
  const id = selected.value?.id
  editing.value = null
  dialog.value?.close()
  selected.value = null
  void nextTick(() => {
    const current = document.querySelector<HTMLButtonElement>('[data-asset-cover="' + id + '"]')
    if (current) current.focus()
    else if (opener?.isConnected) opener.focus()
  })
}
function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value || mutating.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
const hasFilters = computed(() => !!search.value.trim() || !!filter.value)
function clearFilters() {
  if (editing.value || mutating.value) return
  search.value = ''
  filter.value = ''
}
const visible = computed(() => items.value)
watch([items, editing, search, filter, archived], hideAssetName)
const total = ref(0),
  next = ref<string | null>(null),
  previous = ref<string | null>(null)
const reads = createRequestScope()
let timer: ReturnType<typeof setTimeout>
function api<T>(path = '', options?: RequestInit): Promise<T> {
  return apiJson<T>('assets' + path, options)
}
async function load(cursor: string | null = null) {
  if (editing.value) return
  const read = reads.begin()
  busy.value = true
  error.value = ''
  try {
    const query = new URLSearchParams({
      limit: '40',
      q: search.value,
      scope: archived.value ? 'archived' : 'active',
      purpose: filter.value,
    })
    if (cursor) query.set('cursor', cursor)
    const [page, definitions] = await Promise.all([
      apiJson<{
        items: Asset[]
        total: number
        next_cursor: string | null
        previous_cursor: string | null
      }>('library/assets?' + query, { signal: read.signal }),
      apiJson<Workflow[]>('reference-workflows', { signal: read.signal }),
    ])
    if (!read.isCurrent()) return
    workflows.value = definitions
    items.value = page.items
    failedThumbnails.value.clear()
    total.value = page.total
    next.value = page.next_cursor
    previous.value = page.previous_cursor
  } catch (e) {
    if (read.isCurrent()) error.value = e instanceof Error ? e.message : '無法讀取素材'
  } finally {
    if (read.isCurrent()) busy.value = false
  }
}
watch([search, archived, filter], () => {
  clearTimeout(timer)
  reads.cancel()
  busy.value = true
  timer = setTimeout(() => void load(), 250)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  reads.dispose()
  detailRead.dispose()
  window.removeEventListener('beforeunload', beforeUnload)
  window.removeEventListener('keydown', dismissAssetName)
  window.removeEventListener('scroll', hideAssetName, true)
  window.removeEventListener('resize', hideAssetName)
  hideAssetName()
  emit('dirty', false)
})
async function upload(event: Event) {
  const input = event.target as HTMLInputElement,
    file = input.files?.[0]
  if (!file) return
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    if (file.size > 20 * 1024 * 1024) throw new Error('圖片不可超過 20 MiB')
    const item = await api<Asset>('?filename=' + encodeURIComponent(file.name), {
      method: 'POST',
      body: file,
      headers: { 'Content-Type': 'application/octet-stream' },
    })
    archived.value = false
    search.value = ''
    filter.value = ''
    await load()
    message.value = '參考素材已保存，可以回到創作工作台選取。'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '上傳失敗'
  } finally {
    busy.value = false
    input.value = ''
  }
}
async function update(item: Asset, archive = item.archived) {
  if (mutating.value) return
  mutating.value = true
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    const result = await api<Asset>('/' + item.id, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: editing.value === item.id ? title.value : item.title,
        purpose: editing.value === item.id ? purpose.value : item.purpose,
        archived: archive,
        revision: item.revision,
      }),
    })
    items.value = items.value.map((value) => (value.id === result.id ? result : value))
    if (selected.value?.id === result.id) selected.value = result
    editing.value = null
    await load()
    if (!selected.value && archive === item.archived) finishCardEdit(item.id)
    message.value = '素材資料已更新。'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '更新失敗'
  } finally {
    busy.value = false
    mutating.value = false
  }
}
onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  window.addEventListener('keydown', dismissAssetName)
  window.addEventListener('scroll', hideAssetName, true)
  window.addEventListener('resize', hideAssetName)
  void load()
})
</script>

<template>
  <p v-if="busy" class="footnote" role="status">正在處理素材，請稍候…</p>
  <div class="page-intro"
    ><div
      ><h2><UiIcon name="assets" :size="25" class="page-mark" />我的素材</h2
      ><p>開啟素材即可選擇六種創作方式。素材不會自動用於訓練。</p></div
    ><button class="primary" @click="uploadOpen = !uploadOpen"
      ><UiIcon name="upload" :size="17" />上傳素材</button
    ></div
  ><article v-show="uploadOpen" class="panel upload-panel"
    ><span class="chip">REFERENCE ASSETS</span><h2>收集創作的起點</h2
    ><p>開啟素材可直接帶入創作。用途標籤僅供整理，不會自動套用畫風或鎖定角色。</p
    ><label class="upload-label"
      ><UiIcon name="upload" :size="21" />選擇圖片<input
        type="file"
        aria-describedby="asset-upload-help"
        accept="image/png,image/jpeg,image/webp"
        :disabled="busy"
        @change="upload" /></label
    ><p id="asset-upload-help" class="footnote"
      >支援單張 PNG、JPEG、WebP，最多 20 MiB、1600
      萬像素。保留原始檔於你的電腦；平台儲存經方向校正、移除中繼資料的 PNG 副本。</p
    ></article
  >
  <p v-if="error" class="notice warning" role="alert">{{ error }}</p
  ><p v-if="message" class="notice" role="status">{{ message }}</p>
  <div class="asset-browser-tools"
    ><label class="asset-search"
      ><span class="sr-only">搜尋素材</span
      ><span class="search-control"
        ><UiIcon name="search" :size="17" /><input
          v-model="search"
          :disabled="editing !== null"
          maxlength="200"
          type="search"
          placeholder="搜尋素材名稱…" /></span
    ></label>
    <div class="purpose-tabs" role="group" aria-label="素材用途">
      <button :aria-pressed="filter === ''" :disabled="editing !== null" @click="filter = ''"
        >全部</button
      >
      <button
        v-for="value in ['style', 'composition', 'character'] as const"
        :key="value"
        :aria-pressed="filter === value"
        :disabled="editing !== null"
        @click="filter = value"
        >{{ purposes[value] }}</button
      >
    </div>
    <LibraryLayout library="assets" />
    <div class="asset-scope"
      ><button
        class="secondary"
        :disabled="busy || editing !== null"
        @click="archived = !archived"
        >{{ archived ? '查看使用中素材' : '查看已封存' }}</button
      ><button class="secondary" :disabled="busy || editing !== null" @click="load()"
        >重新整理</button
      ></div
    >
  </div>
  <article v-if="!visible.length" class="panel placeholder"
    ><WorkspaceIllustration kind="library" /><h2>{{
      busy
        ? '處理中…'
        : hasFilters
          ? '沒有符合的素材'
          : archived
            ? '尚無封存素材'
            : '收集你的第一張參考圖'
    }}</h2
    ><p>{{
      hasFilters
        ? '調整搜尋名稱或用途，或清除目前條件。'
        : archived
          ? '封存的素材會出現在這裡，可隨時還原。'
          : '上傳圖片後即可帶入創作，不會自動用於訓練。'
    }}</p
    ><button
      v-if="hasFilters"
      class="secondary"
      :disabled="busy || editing !== null"
      @click="clearFilters"
      >清除搜尋與用途篩選</button
    ><p v-if="hasFilters" class="footnote">保留目前的{{ archived ? '已封存' : '使用中' }}範圍。</p
    ><button v-else-if="!archived && !busy" class="primary" @click="uploadOpen = true"
      >上傳素材</button
    ></article
  >
  <div
    class="asset-grid"
    v-masonry="layout === 'masonry'"
    :class="{ masonry: layout === 'masonry', 'asset-list': layout === 'list' }"
    ><article v-for="item in visible" :key="item.id" class="panel asset-card"
      ><button
        class="asset-cover"
        :data-asset-cover="item.id"
        :style="layout === 'masonry' ? { aspectRatio: item.width + '/' + item.height } : undefined"
        :aria-label="'查看素材 ' + item.title"
        :disabled="busy || editing !== null"
        @click="openAsset(item, $event)"
        ><img
          v-if="!failedThumbnails.has(item.id)"
          :src="'/api/assets/' + item.id + '/image?thumbnail=true'"
          :alt="item.title"
          loading="lazy"
          @error="failedThumbnails.add(item.id)"
        /><span v-else class="asset-cover-placeholder">縮圖無法顯示</span></button
      ><template v-if="editing === item.id"
        ><label
          >素材名稱<input
            class="asset-title-input"
            v-model="title"
            maxlength="100"
            :disabled="busy" /></label
        ><label
          >素材用途<select v-model="purpose" :disabled="busy"
            ><option v-for="(label, value) in purposes" :key="value" :value="value">{{
              label
            }}</option></select
          ></label
        ><div class="asset-actions"
          ><button class="primary" :disabled="busy || !title.trim()" @click="update(item)"
            >保存素材資料</button
          ><button class="secondary" :disabled="busy" @click="finishCardEdit(item.id)"
            >取消</button
          ></div
        ></template
      ><template v-else
        ><div class="asset-card-heading"
          ><h2
            tabindex="0"
            :aria-describedby="nameTooltip?.id === item.id ? 'asset-name-tooltip' : undefined"
            @mouseenter="showAssetName(item, $event)"
            @mouseleave="leaveAssetName"
            @focus="showAssetName(item, $event)"
            @blur="leaveAssetName"
            >{{ item.title }}</h2
          >
          <button
            v-if="display.value.uiStyle === 'essential'"
            class="icon-action asset-edit"
            type="button"
            title="編輯資料"
            :disabled="busy || editing !== null"
            :aria-label="'編輯素材 ' + item.title"
            @click="editAsset(item)"
          >
            <UiIcon name="edit" :size="16" />
          </button>
          <span v-else class="asset-purpose" :class="item.purpose">{{
            purposes[item.purpose]
          }}</span></div
        ><p :class="{ 'asset-metadata': display.value.uiStyle === 'essential' }">
          <span
            v-if="display.value.uiStyle === 'essential'"
            class="asset-purpose"
            :class="item.purpose"
            >{{ purposes[item.purpose] }}</span
          >
          {{ item.width }} × {{ item.height }} · {{ (item.size / 1024 / 1024).toFixed(2) }} MiB</p
        ><div class="asset-actions"
          ><button
            class="secondary"
            :disabled="busy || editing !== null || item.archived"
            @click="handoff(item, item.purpose)"
            ><UiIcon name="studio" :size="16" />用於創作</button
          ></div
        ><details class="asset-management"
          ><summary><UiIcon name="sliders" :size="15" />素材管理</summary
          ><p class="footnote">{{
            item.preprocessing
              ? '正規化 v' +
                item.preprocessing.version +
                ' · Pillow ' +
                item.preprocessing.library_version
              : '前處理版本未知'
          }}</p>
          <div class="asset-actions"
            ><button
              v-if="display.value.uiStyle !== 'essential'"
              class="secondary"
              :disabled="busy || editing !== null"
              :aria-label="'編輯素材 ' + item.title"
              @click="editAsset(item)"
              >編輯資料</button
            ><button
              class="secondary"
              :disabled="busy || editing !== null"
              @click="update(item, !item.archived)"
              >{{ item.archived ? '還原素材' : '封存素材' }}</button
            ></div
          ></details
        >
      </template></article
    ></div
  >
  <div class="library-footer"
    ><span role="status" class="footnote"
      >{{ archived ? '已封存' : '使用中' }}素材：{{ total }} 張符合，本頁
      {{ visible.length }} 張</span
    >
    <div v-if="previous || next" role="group" aria-label="素材分頁"
      ><button
        class="secondary"
        :disabled="busy || editing !== null || !previous"
        @click="load(previous)"
        >上一頁</button
      ><button class="secondary" :disabled="busy || editing !== null || !next" @click="load(next)"
        >下一頁</button
      ></div
    >
  </div>
  <details class="panel library-management"
    ><summary>素材篩選、整理與流程能力</summary>
    <div class="asset-toolbar"
      ><label
        >參考用途<select v-model="filter" :disabled="editing !== null"
          ><option value="">全部用途</option
          ><option v-for="(label, value) in purposes" :key="value" :value="value">{{
            label
          }}</option></select
        ></label
      ></div
    >
    <details class="panel"
      ><summary>參考流程的輸入需求與支援能力</summary
      ><article v-for="workflow in workflows" :key="workflow.id" :data-workflow-id="workflow.id"
        ><h3
          >{{ workflow.name }} ·
          {{ workflow.implemented ? '已實作，提交仍需引擎驗證' : '尚未整合' }}</h3
        ><p>{{ workflow.input_requirement }} {{ workflow.control }}</p>
        <template v-if="workflow.id === fluxImageId && workflow.implemented">
          <p>圖片輸入 {{ workflow.image_count }} 張</p>
          <div class="actions">
            <button type="button" class="secondary" @click="emit('open-flux-image')"
              >前往 FLUX VAE 圖生圖</button
            >
            <a
              href="https://github.com/Zimkjdv/Model-Atelier/blob/main/docs/models/flux-extensions.md#從介面操作"
              target="_blank"
              rel="noopener noreferrer"
              >固定配置與操作</a
            >
          </div>
        </template></article
      ></details
    >
  </details>
  <dialog
    ref="dialog"
    class="asset-dialog"
    aria-labelledby="asset-detail-title"
    @cancel.prevent="closeAsset"
  >
    <template v-if="selected">
      <div class="asset-detail-heading"
        ><h2 id="asset-detail-title">{{ selected.title }}</h2
        ><div class="asset-detail-tools"
          ><DialogAppearance /><button
            class="secondary"
            :disabled="busy || checking || editing !== null"
            @click="update(selected, !selected.archived)"
            >{{ selected.archived ? '還原素材' : '封存素材' }}</button
          ><button class="secondary" :disabled="mutating" autofocus @click="closeAsset"
            >關閉</button
          ></div
        ></div
      >
      <div class="asset-detail-grid"
        ><div class="asset-detail-image"
          ><div class="asset-detail-canvas"
            ><p v-if="missing" role="alert">素材檔案已遺失或圖片無法讀取，請先還原檔案。</p>
            <img
              v-else
              :src="'/api/assets/' + selected.id + '/image'"
              :alt="selected.title"
              @error="missing = true" /></div
          ><div class="asset-image-footer"
            ><a
              v-if="!missing"
              class="asset-original-link"
              :href="'/api/assets/' + selected.id + '/image'"
              :download="selected.title.replace(/\.[^.]+$/, '') + '.png'"
              title="下載正規化 PNG"
              ><UiIcon name="download" :size="16" />下載 PNG</a
            ><a
              v-if="!missing"
              class="asset-original-link"
              :href="'/api/assets/' + selected.id + '/image'"
              target="_blank"
              rel="noopener"
              title="另開分頁檢視原圖"
              >另開原圖<UiIcon name="external" :size="16" /></a></div
        ></div>
        <div class="asset-detail-info"
          ><div class="asset-detail-labels"
            ><span class="asset-purpose" :class="selected.purpose">{{
              purposes[selected.purpose]
            }}</span
            ><span class="asset-state" :class="{ archived: selected.archived }"
              ><span aria-hidden="true"></span>{{ selected.archived ? '已封存' : '使用中' }}</span
            ></div
          ><dl class="asset-detail-facts"
            ><div class="asset-dimensions"
              ><dt>尺寸</dt
              ><dd
                >{{ selected.width }} <span>×</span> {{ selected.height }} <small>px</small></dd
              ></div
            ><div
              ><dt>像素量</dt
              ><dd
                ><template v-if="selected.width * selected.height < 10000"
                  >{{ (selected.width * selected.height).toLocaleString() }}
                  <small>px</small></template
                ><template v-else
                  >{{ ((selected.width * selected.height) / 1e6).toFixed(2) }}
                  <small>MP</small></template
                ></dd
              ></div
            ><div
              ><dt>檔案大小</dt
              ><dd
                ><template v-if="selected.size < 1024"
                  >{{ selected.size }} <small>B</small></template
                ><template v-else-if="selected.size < 1048576"
                  >{{ (selected.size / 1024).toFixed(1) }} <small>KiB</small></template
                ><template v-else
                  >{{ (selected.size / 1024 / 1024).toFixed(2) }} <small>MiB</small></template
                ></dd
              ></div
            ></dl
          ><details class="asset-technical-details"
            ><summary>前處理資訊</summary
            ><dl
              ><dt>圖片正規化</dt
              ><dd>{{
                selected.preprocessing
                  ? '正規化 v' +
                    selected.preprocessing.version +
                    ' · Pillow ' +
                    selected.preprocessing.library_version
                  : '版本未知'
              }}</dd>
              <dt>素材修訂版</dt><dd>{{ selected.revision }}</dd> <dt>來源格式</dt
              ><dd
                >{{ selected.preprocessing?.source_format || '未知' }}
                {{ selected.preprocessing?.source_size?.join(' × ') }}</dd
              >
              <dt>處理步驟</dt
              ><dd>{{ selected.preprocessing?.operations?.join(' → ') || '未記錄' }}</dd>
              <dt>保存大小</dt><dd>{{ selected.size.toLocaleString() }} bytes</dd></dl
            ></details
          >
          <p v-if="error" class="notice warning" role="alert">{{ error }}</p
          ><p v-if="message" role="status">{{ message }}</p>
          <form
            v-if="editing === selected.id"
            class="asset-detail-edit"
            @submit.prevent="update(selected)"
            ><h3>編輯素材資料</h3
            ><label
              >素材名稱<input
                v-model="title"
                maxlength="100"
                required
                :disabled="mutating" /></label
            ><label
              >素材用途<select v-model="purpose" :disabled="mutating"
                ><option v-for="(label, value) in purposes" :key="value" :value="value">{{
                  label
                }}</option></select
              ></label
            ><div class="asset-actions"
              ><button class="primary" :disabled="mutating || !title.trim()">保存素材資料</button
              ><button type="button" class="secondary" :disabled="mutating" @click="editing = null"
                >取消編輯</button
              ></div
            ></form
          >
          <div v-else class="asset-detail-create"
            ><p v-if="selected.archived" class="footnote">素材已封存，還原後即可帶入創作。</p
            ><div class="asset-actions"
              ><button
                class="primary asset-action-create"
                :disabled="busy || checking || missing || selected.archived"
                @click="handoff(selected, selected.purpose)"
                ><UiIcon name="studio" :size="18" />用於創作</button
              ><button
                class="secondary asset-action-edit"
                :disabled="busy || checking"
                @click="editAsset(selected)"
                ><UiIcon name="edit" :size="18" />編輯素材資料</button
              ></div
            ></div
          >
          <section v-if="!editing" class="asset-shortcuts" aria-label="選擇創作方式">
            <button
              v-for="[target, label] in destinations"
              :key="target"
              type="button"
              class="secondary"
              :disabled="busy || checking || missing || selected.archived"
              @click="handoff(selected, target)"
              >{{ label }}<UiIcon name="arrow" :size="15"
            /></button>
          </section>
          <p class="footnote"
            >用途標籤只用於整理。帶入創作後仍需確認模型與流程，不會自動生成或加入訓練。</p
          >
        </div></div
      >
    </template>
  </dialog>
  <Teleport to="body"
    ><div
      v-if="nameTooltip"
      id="asset-name-tooltip"
      ref="nameTooltipElement"
      role="tooltip"
      class="asset-name-tooltip"
      :style="{ left: nameTooltip.left + 'px', top: nameTooltip.top + 'px' }"
      @mouseenter="keepAssetName"
      @mouseleave="leaveNameTooltip"
      >{{ nameTooltip.text }}</div
    ></Teleport
  >
</template>

<style scoped>
.asset-cover-placeholder {
  display: grid;
  height: 100%;
  place-items: center;
  color: var(--text-muted);
}
.asset-name-tooltip {
  position: fixed;
  z-index: 1000;
  width: max-content;
  max-width: min(420px, calc(100vw - 24px));
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid var(--line2);
  border-radius: 8px;
  background: var(--raised);
  color: var(--ink);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.6;
  overflow-wrap: anywhere;
  box-shadow: 0 8px 24px #0005;
}
.upload-panel {
  background: linear-gradient(120deg, var(--asoft), var(--stage));
}
.upload-label {
  display: grid;
  gap: 12px;
  font-size: 12px;
  max-width: 420px;
}
.upload-label input {
  font-size: 12px;
}
.asset-toolbar {
  display: flex;
  align-items: end;
  gap: 12px;
  flex-wrap: wrap;
}
.asset-toolbar label {
  flex: 1;
  display: grid;
  gap: 8px;
  font-size: 12px;
}
.asset-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}
.asset-card {
  margin-bottom: 0;
  min-width: 0;
}
.asset-card img {
  width: 100%;
  height: 200px;
  object-fit: contain;
  background: var(--stage);
  border-radius: 8px;
}
.asset-card h2 {
  overflow-wrap: anywhere;
  font-size: 14px;
  margin-top: 20px;
}
.asset-card p {
  font-size: 11px;
}
.asset-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 15px;
}
.asset-card label {
  display: grid;
  gap: 8px;
  font-size: 12px;
  margin-top: 15px;
}
@media (max-width: 1100px) {
  .asset-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 700px) {
  .asset-grid {
    grid-template-columns: 1fr;
  }
  .asset-toolbar label {
    flex-basis: 100%;
  }
}
</style>
