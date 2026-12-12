<script setup lang="ts">
import { inject, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { api } from './apiClient'
import { createRequestScope } from './requestScope'
import type { ComparisonArtwork } from './artworkComparison'
import ArtworkComparison from './ArtworkComparison.vue'
import { openResultArtwork } from './resultStage'
import DialogAppearance from './DialogAppearance.vue'
import UiIcon from './UiIcon.vue'
const props = defineProps<{ active?: boolean }>()
type Option = Pick<ComparisonArtwork, 'id' | 'title' | 'checkpoint'> & {
  thumbnail_available: boolean
  archived: boolean
}
const openArtwork = inject(openResultArtwork, null)
const pair = ref<ComparisonArtwork[]>([])
const draft = ref<ComparisonArtwork[]>([])
const picker = ref<HTMLDialogElement>()
const query = ref('')
const options = ref<Option[]>([])
const more = ref<string | null>(null)
let search = ''
const busy = ref(false)
const error = ref('')
const reads = createRequestScope()
function cancel() {
  reads.cancel()
  busy.value = false
  picker.value?.close()
}
onBeforeUnmount(reads.dispose)
onDeactivated(cancel)
watch(
  () => props.active,
  (value) => {
    if (value === false) cancel()
  },
)
async function read(item?: Option, cursor?: string | null) {
  if (item && (busy.value || draft.value.some((v) => v.id === item.id))) return
  const request = reads.begin()
  busy.value = true
  error.value = ''
  try {
    if (item) {
      const detail = await api<ComparisonArtwork>(
        'artworks/' + item.id,
        'GET',
        undefined,
        request.signal,
      )
      if (!request.isCurrent()) return
      if (detail.id !== item.id) throw new Error('作品資料不符，請重新搜尋。')
      draft.value.push(detail)
      if (draft.value.length === 2) {
        pair.value = [...draft.value]
        cancel()
      }
    } else {
      if (!cursor) {
        search = query.value
        options.value = []
        more.value = null
      }
      const params = new URLSearchParams({ scope: 'all', limit: '24', q: search })
      if (cursor) params.set('cursor', cursor)
      const page = await api<{ items: Option[]; next_cursor: string | null }>(
        'library/artworks?' + params,
        'GET',
        undefined,
        request.signal,
      )
      if (!request.isCurrent()) return
      options.value.push(...page.items)
      more.value = page.next_cursor
    }
  } catch (e) {
    if (request.isCurrent()) error.value = e instanceof Error ? e.message : '作品讀取失敗。'
  } finally {
    if (request.isCurrent()) busy.value = false
  }
}
function open() {
  draft.value = []
  query.value = ''
  picker.value?.showModal()
  void read()
}
</script>
<template>
  <section class="quick-compare" aria-label="快速比較">
    <div class="quick-start">
      <div><h2>快速比較</h2><p>從作品庫選兩張原圖，查看模型與參數差異。</p></div>
      <button class="secondary" aria-haspopup="dialog" @click="open"
        ><UiIcon name="gallery" :size="17" />{{
          pair.length ? '重新選擇作品' : '選擇兩張作品'
        }}</button
      >
    </div>
    <ArtworkComparison
      v-if="pair.length"
      :items="pair"
      quick
      @inspect="(item) => openArtwork?.(item.job_id, item.id)"
      @clear="pair = []"
    />
    <dialog ref="picker" aria-label="選擇兩張作品" @cancel="cancel">
      <header
        ><h2>選擇兩張作品</h2><DialogAppearance /><button class="secondary" @click="cancel"
          >取消</button
        ></header
      >
      <form @submit.prevent="read()">
        <input
          autofocus
          type="search"
          v-model="query"
          aria-label="搜尋比較作品"
          placeholder="搜尋作品名稱、模型、筆記"
        />
        <button class="secondary" type="submit">搜尋</button></form
      >
      <div class="chosen" role="status"
        ><strong>{{
          draft.length ? 'A · ' + draft[0].title + '　請選擇 B' : '請先選擇作品 A'
        }}</strong>
        <button v-if="draft.length" class="secondary" :disabled="busy" @click="draft = []"
          >重選 A</button
        ></div
      >
      <p v-if="error" class="notice warning" role="alert">{{ error }}</p>
      <p v-else-if="busy" role="status">讀取中…</p>
      <p v-else-if="!options.length">找不到作品，請更換關鍵字或先匯入作品。</p>
      <div class="choices">
        <button
          class="secondary"
          v-for="item in options"
          :key="item.id"
          :aria-label="'選擇作品 ' + item.title"
          :aria-pressed="draft[0]?.id === item.id"
          :aria-disabled="busy || draft[0]?.id === item.id"
          @click="read(item)"
        >
          <img
            v-if="item.thumbnail_available"
            :src="'/api/artworks/' + item.id + '/image?thumbnail=true'"
            loading="lazy"
            alt=""
            @error="item.thumbnail_available = false"
          />
          <span v-else>無縮圖</span>
          <strong>{{ item.title }}</strong
          ><small>{{ item.archived ? '已封存 · ' : '' }}{{ item.checkpoint || '模型未知' }}</small>
        </button></div
      >
      <button v-if="more" class="secondary" :disabled="busy" @click="read(undefined, more)"
        >載入更多作品</button
      >
    </dialog>
  </section>
</template>
<style scoped>
.quick-compare {
  margin: 0 0 18px;
  min-width: 0;
}
.quick-start,
header,
form,
.chosen {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.quick-start {
  border: 1px solid var(--line);
  background: var(--soft);
  border-radius: 14px;
  padding: 16px 20px;
}
.quick-start p,
.chosen {
  font-size: 13px;
  color: var(--ink2);
  margin: 6px 0 0;
}
dialog {
  width: min(820px, 93vw);
  max-height: 85dvh;
  padding: 20px;
  background: var(--panel);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 16px;
}
dialog::backdrop {
  background: #0009;
}
form {
  margin: 16px 0;
}
form input {
  flex: 1;
  min-width: 120px;
}
.chosen {
  overflow-wrap: anywhere;
}
.choices {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(130px, 100%), 1fr));
  gap: 10px;
  margin: 16px 0;
}
.quick-compare .choices button {
  height: auto;
  display: grid;
  align-content: start;
  white-space: normal;
  overflow-wrap: anywhere;
  gap: 6px;
  padding: 8px;
  text-align: left;
  min-width: 0;
}
.choices button[aria-pressed='true'] {
  outline: 2px solid var(--accent);
}
.choices img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: contain;
  border-radius: 7px;
  background: var(--stage);
}
.choices small {
  color: var(--ink2);
}
</style>
