<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { api } from './apiClient'
import { createRequestScope } from './requestScope'
import { changeMark, mark, type Model } from './modelMarks'
import { coverUrl } from './modelCoverUrl'
import UiIcon from './UiIcon.vue'
const props = defineProps<{ identity: string; model: Model; checkpoint?: boolean }>()
const preference = computed(() => mark(props.identity))
const url = computed(() => coverUrl(props.identity, props.model, !!props.checkpoint))
const failed = ref(false)
watch(url, () => {
  failed.value = false
})
const dialog = ref<HTMLDialogElement>()
const reads = createRequestScope()
type Item = { id: string; title: string; thumbnail_available: boolean; image_available: boolean }
const options = ref<Item[]>([]),
  query = ref(''),
  error = ref(''),
  loading = ref(false)
const next = ref<string | null>(null)
async function search(cursor: string | null = null) {
  const request = reads.begin()
  loading.value = true
  error.value = ''
  if (!cursor) {
    options.value = []
    next.value = null
  }
  const params = new URLSearchParams({ scope: 'all', limit: '24', q: query.value })
  if (cursor) params.set('cursor', cursor)
  try {
    const result = await api<{ items: Item[]; next_cursor: string | null }>(
      'library/artworks?' + params,
      'GET',
      undefined,
      request.signal,
    )
    if (!request.isCurrent()) return
    options.value.push(...result.items)
    next.value = result.next_cursor
  } catch (e) {
    if (request.isCurrent()) error.value = e instanceof Error ? e.message : '作品讀取失敗'
  } finally {
    if (request.isCurrent()) loading.value = false
  }
}
function open() {
  query.value = ''
  dialog.value?.showModal()
  void search()
}
function choose(cover?: string) {
  changeMark(props.identity, { cover })
  failed.value = false
  dialog.value?.close()
}
watch(
  () => props.identity,
  () => dialog.value?.close(),
)
onBeforeUnmount(reads.dispose)
</script>
<template>
  <div class="model-cover">
    <button
      type="button"
      class="cover-image"
      :aria-label="'設定封面 ' + model.name"
      title="從作品庫設定封面"
      aria-haspopup="dialog"
      @click="open"
    >
      <img
        v-if="url && !failed"
        :key="url"
        :src="url"
        alt=""
        loading="lazy"
        @error="failed = true"
      />
      <slot v-else />
      <span>設定封面</span>
    </button>
    <button
      class="icon-action mark-model"
      type="button"
      :aria-label="(preference.favorite ? '取消收藏 ' : '收藏模型 ') + model.name"
      :title="preference.favorite ? '取消收藏' : '收藏模型'"
      :aria-pressed="!!preference.favorite"
      @click="changeMark(identity, { favorite: !preference.favorite })"
      ><UiIcon name="star" :size="18"
    /></button>
    <dialog ref="dialog" class="cover-dialog" aria-label="從作品庫設定封面" @close="reads.cancel()">
      <header
        ><h2>從作品庫設定封面</h2
        ><button type="button" class="secondary" @click="dialog?.close()">取消</button></header
      >
      <p>{{ model.name }}</p>
      <form @submit.prevent="search()"
        ><input type="search" v-model="query" aria-label="搜尋作品" placeholder="搜尋作品" /><button
          class="secondary"
          >搜尋</button
        >
        <button v-if="url" type="button" class="secondary" @click="choose('')">移除封面</button>
        <button
          v-if="preference.cover !== undefined && checkpoint"
          type="button"
          class="secondary"
          @click="choose()"
          >恢復預設</button
        >
      </form>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else-if="loading" role="status">正在讀取作品…</p>
      <p v-else-if="!options.length">沒有符合的作品</p>
      <div class="cover-options">
        <button
          type="button"
          v-for="item in options"
          :key="item.id"
          class="secondary"
          :disabled="!item.image_available || !item.thumbnail_available"
          :aria-pressed="preference.cover === item.id"
          @click="choose(item.id)"
        >
          <img
            v-if="item.image_available && item.thumbnail_available"
            :src="'/api/artworks/' + item.id + '/image?thumbnail=true'"
            loading="lazy"
            alt=""
            @error="item.thumbnail_available = false"
          /><span v-else>缺少圖片</span>{{ item.title }}
        </button></div
      >
      <button v-if="next" class="secondary" :disabled="loading" @click="search(next)"
        >載入更多作品</button
      >
    </dialog></div
  >
</template>
