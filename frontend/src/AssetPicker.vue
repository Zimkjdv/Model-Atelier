<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { apiJson } from './apiClient'
import { vFieldError } from './generationPreflight'
import { purposeLabel, type ReferenceAsset } from './referenceSettings'
import { createRequestScope } from './requestScope'
import UiIcon from './UiIcon.vue'
type Page = {
  items: ReferenceAsset[]
  total: number
  next_cursor: string | null
  previous_cursor: string | null
}
const props = defineProps<{
  inputId: string
  label?: string
  current: string | null
  selected?: ReferenceAsset
  fieldError?: string
}>()
const emit = defineEmits<{ select: [asset: ReferenceAsset | null]; manage: [] }>()
const dialog = ref<HTMLDialogElement>()
const trigger = ref<HTMLButtonElement>()
const page = ref<Page>()
const candidate = ref<ReferenceAsset | null>()
const search = ref('')
const purpose = ref('')
const opened = ref(false)
const busy = ref(false)
const checking = ref(false)
const error = ref('')
const broken = ref(new Set<string>())
const scope = createRequestScope()
let timer: ReturnType<typeof setTimeout> | undefined
const thumb = (item: ReferenceAsset) => '/api/assets/' + item.id + '/image?thumbnail=true'
function reason(item: ReferenceAsset) {
  if (item.archived) return '已封存'
  if (item.image_available === false || broken.value.has(item.id)) return '圖片無法讀取'
  return ''
}
const unavailable = computed(() =>
  props.selected ? reason(props.selected) : props.current ? '素材不存在或讀取中' : '',
)
async function load(cursor?: string | null) {
  clearTimeout(timer)
  const read = scope.begin()
  busy.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({
      scope: 'active',
      limit: '40',
      q: search.value.trim(),
      purpose: purpose.value,
    })
    if (cursor) params.set('cursor', cursor)
    const result = await apiJson<Page>('library/assets?' + params, { signal: read.signal })
    if (!read.isCurrent()) return
    page.value = result
  } catch (cause) {
    if (read.isCurrent()) error.value = cause instanceof Error ? cause.message : '讀取素材失敗。'
  } finally {
    if (read.isCurrent()) busy.value = false
  }
}
watch(
  [search, purpose],
  () => {
    if (!opened.value) return
    scope.cancel()
    busy.value = true
    page.value = undefined
    clearTimeout(timer)
    timer = setTimeout(() => void load(), 250)
  },
  { flush: 'sync' },
)
async function open() {
  search.value = ''
  purpose.value = ''
  page.value = undefined
  candidate.value = props.selected
  broken.value.clear()
  opened.value = true
  await nextTick()
  if (!opened.value) return
  dialog.value?.showModal()
  void load()
}
function close() {
  clearTimeout(timer)
  scope.cancel()
  checking.value = busy.value = opened.value = false
  dialog.value?.close()
}
function manage() {
  close()
  emit('manage')
}
function reload() {
  broken.value.clear()
  void load()
}
function choose(item: ReferenceAsset | null) {
  candidate.value = item
  error.value = ''
}
function select(asset: ReferenceAsset | null) {
  close()
  emit('select', asset)
  trigger.value?.focus({ preventScroll: true })
}
async function confirm() {
  const choice = candidate.value
  if (busy.value || checking.value || choice === undefined) return
  if (choice === null) return select(null)
  if (reason(choice)) return
  const read = scope.begin()
  checking.value = true
  error.value = ''
  try {
    const current = await apiJson<ReferenceAsset>('assets/' + choice.id, { signal: read.signal })
    if (!read.isCurrent()) return
    if (
      current.id !== choice.id ||
      !current.revision ||
      current.revision !== choice.revision ||
      current.sha256 !== choice.sha256
    )
      throw new Error('素材資料已變更，請更新清單並重新選擇。')
    if (reason(current) || !current.image_available)
      throw new Error(reason(current) || '無法確認素材原圖。')
    select(current)
  } catch (cause) {
    if (read.isCurrent()) {
      candidate.value = undefined
      error.value = cause instanceof Error ? cause.message : '確認失敗，原選取已保留。'
    }
  } finally {
    if (read.isCurrent()) checking.value = false
  }
}
watch(() => props.current, close)
onDeactivated(close)
onBeforeUnmount(() => {
  close()
  scope.dispose()
})
</script>
<template>
  <button
    :id="inputId"
    ref="trigger"
    :aria-label="!current ? label : undefined"
    v-field-error:image_asset_id="fieldError"
    :value="current || ''"
    type="button"
    class="secondary studio-model-card asset-input-card"
    aria-haspopup="dialog"
    @click="open"
  >
    <img
      v-if="selected && !unavailable"
      class="asset-input-thumb"
      :src="thumb(selected)"
      alt=""
      @error="broken.add(selected.id)"
    />
    <UiIcon v-else name="gallery" />
    <span
      >{{ selected?.title || label || '選擇參考圖片'
      }}<small>{{
        unavailable ||
        (selected
          ? purposeLabel(selected.purpose) + ' · ' + selected.width + ' × ' + selected.height
          : '從素材庫選擇或上傳')
      }}</small></span
    >
    <strong>{{ current ? '更換' : '選圖' }}</strong>
  </button>
  <dialog
    v-if="opened"
    ref="dialog"
    class="asset-picker studio-dialog"
    aria-label="選擇參考圖片"
    @cancel.prevent="close"
  >
    <header
      ><h2>選擇參考圖片</h2
      ><button type="button" class="secondary" @click="close">取消</button></header
    >
    <div class="filters">
      <input
        v-model="search"
        type="search"
        aria-label="搜尋素材"
        placeholder="搜尋素材名稱"
        maxlength="200"
        autofocus
        :disabled="checking"
        @keydown.enter.prevent
      />
      <select v-model="purpose" aria-label="素材用途" :disabled="checking"
        ><option value="">全部用途</option>
        <option
          v-for="id in ['style', 'character', 'composition', 'unspecified']"
          :key="id"
          :value="id"
          >{{ purposeLabel(id) }}</option
        >
      </select>
      <button type="button" class="secondary" :disabled="checking" @click="manage()"
        >管理／上傳素材</button
      >
    </div>
    <div class="asset-options" :aria-busy="busy">
      <button
        v-for="item in page?.items"
        :key="item.id"
        :value="item.id"
        type="button"
        class="secondary"
        :disabled="busy || checking || !!reason(item)"
        :aria-pressed="candidate?.id === item.id"
        @click="choose(item)"
      >
        <img
          v-if="!reason(item)"
          loading="lazy"
          :src="thumb(item)"
          alt=""
          @error="broken.add(item.id)"
        />
        <UiIcon v-else name="gallery" />
        <span>{{ item.title }}</span
        ><small>{{
          reason(item) || purposeLabel(item.purpose) + ' · ' + item.width + ' × ' + item.height
        }}</small>
      </button>
      <p v-if="!busy && !page?.items.length">沒有符合條件的素材。</p>
    </div>
    <div class="pages">
      <button
        type="button"
        class="secondary"
        :disabled="checking || busy || !page?.previous_cursor"
        @click="load(page?.previous_cursor)"
        >上一頁</button
      >
      <span role="status">{{ busy ? '讀取中…' : '共 ' + (page?.total || 0) + ' 張' }}</span>
      <button
        type="button"
        class="secondary"
        :disabled="checking || busy || !page?.next_cursor"
        @click="load(page?.next_cursor)"
        >下一頁</button
      >
      <button type="button" class="secondary" :disabled="checking || busy" @click="reload()"
        >更新清單</button
      >
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <footer>
      <span
        >{{
          candidate === null ? '將清除目前選取' : candidate ? '已選 ' + candidate.title : '尚未選擇'
        }}
        {{ candidate && reason(candidate) }}</span
      >
      <button
        v-if="current"
        type="button"
        class="secondary"
        :disabled="checking"
        @click="choose(null)"
        >清除選取</button
      >
      <button
        type="button"
        class="primary"
        :disabled="
          candidate === undefined || checking || busy || !!(candidate && reason(candidate))
        "
        @click="confirm"
        >{{ checking ? '確認中…' : candidate === null ? '確認清除' : '確認選取' }}</button
      >
    </footer>
  </dialog>
</template>
<style scoped>
#app .asset-picker header {
  height: auto;
  padding: 0 0 10px;
  color: var(--ink);
}

.asset-input-thumb {
  width: 44px;
  height: 44px;
  object-fit: cover;
  border-radius: 8px;
}
.asset-input-card strong {
  font-size: 12px;
  color: var(--accent);
}
.asset-picker {
  width: min(810px, 94vw);
  max-height: 91dvh;
  overflow: auto;
}
.asset-picker[open] {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto auto minmax(120px, 1fr) auto;
}
header,
.pages,
.filters,
footer {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
header,
footer {
  justify-content: space-between;
}
h2,
p {
  margin: 0;
}
h2 {
  font-size: 18px;
}
#app .asset-picker .filters :is(input, select) {
  width: auto;
  min-width: 120px;
  margin: 0;
  flex: 1;
}
#app .asset-picker .filters input {
  flex: 2;
}
.asset-options {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(135px, 100%), 1fr));
  align-content: start;
  grid-auto-rows: max-content;
  gap: 8px;
  max-height: 49vh;
  overflow: auto;
  padding: 4px;
}
#app .asset-options button {
  display: flex;
  flex-direction: column;
  gap: 5px;
  align-items: stretch;
  min-width: 0;
  text-align: left;
  padding: 6px;
}
#app .asset-options button[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--asoft);
}
.asset-options img {
  border-radius: 7px;
  height: 108px;
  flex: none;
  width: 100%;
  object-fit: contain;
  background: var(--stage);
}
.asset-options span,
footer span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
footer span {
  flex: 1;
  min-width: 96px;
}
small,
.pages span {
  font-size: 12px;
  color: var(--ink2);
}
[role='alert'] {
  color: var(--warm);
}
</style>
