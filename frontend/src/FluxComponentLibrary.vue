<script setup lang="ts">
import ModelCover from './ModelCover.vue'
import { modelKey, mark } from './modelMarks'
const favoritesOnly = ref(false)
import UiIcon from './UiIcon.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { fluxRoles, type FluxCatalog, type FluxComponent } from './fluxSettings'
import {
  fileSize,
  fileHash,
  metadataTime,
  safeMetadataUrl,
  parseFileSize,
  architectures,
  architectureLabel,
} from './modelMetadata'
const props = defineProps<{ view?: string; managed?: boolean }>()
const catalog = ref<FluxCatalog | null>(null),
  busy = ref(false),
  error = ref(''),
  search = ref('')
const editing = ref<{
  category: string
  name: string
  version: string
  source_url: string
  architecture: string
  sha256: string
  size: string
  license_name: string
  license_url: string
  notes: string
} | null>(null)
const groups = [
  { key: 'diffusion_models', label: '主模型' },
  { key: 'text_encoders', label: '文字編碼器（CLIP-L／T5）' },
  { key: 'vae', label: 'VAE' },
]
let ticket = 0,
  abort: AbortController | null = null
async function api(path: string, options?: RequestInit) {
  const response = await fetch('/api/' + path, options),
    value = await response.json()
  if (!response.ok)
    throw new Error(typeof value.detail === 'string' ? value.detail : '請檢查元件資料或引擎設定。')
  return value
}
const entries = computed(() =>
  groups
    .flatMap((group) =>
      (catalog.value?.groups[group.key] || []).map((item) => ({
        category: group.key,
        role: group.label,
        item,
      })),
    )
    .filter(
      ({ category, item }) =>
        (!favoritesOnly.value ||
          mark(modelKey(catalog.value?.engine_url, 'flux' + ':' + category, item)).favorite) &&
        (item.name + item.version + item.notes).toLowerCase().includes(search.value.toLowerCase()),
    ),
)
const total = computed(() =>
  groups.reduce((count, group) => count + (catalog.value?.groups[group.key]?.length || 0), 0),
)
async function load(sync = false) {
  if (busy.value || editing.value) return
  const token = ++ticket
  abort?.abort()
  const controller = new AbortController()
  abort = controller
  busy.value = true
  error.value = ''
  try {
    const settings = await api('settings', { signal: controller.signal })
    const inventory = await api(
      'flux/components' + (sync ? '/sync' : ''),
      sync
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ engine_url: settings.comfy_url }),
            signal: controller.signal,
          }
        : { signal: controller.signal },
    )
    const latest = await api('settings', { signal: controller.signal })
    if (token !== ticket) return
    if (inventory.engine_url !== latest.comfy_url || settings.comfy_url !== latest.comfy_url)
      throw new Error('引擎已變更，請重新讀取元件庫。')
    catalog.value = inventory
    error.value = inventory.sync_error || ''
  } catch (e) {
    if (token === ticket && !(e instanceof DOMException && e.name === 'AbortError'))
      error.value = e instanceof Error ? e.message : '讀取失敗'
  } finally {
    if (token === ticket) busy.value = false
  }
}
function edit(category: string, item: FluxComponent) {
  editing.value = {
    category,
    name: item.name,
    version: item.version || '',
    source_url: item.source_url || '',
    architecture: item.architecture || 'unknown',
    sha256: item.sha256 || '',
    size: item.size_bytes == null ? '' : String(item.size_bytes),
    license_name: item.license_name || '',
    license_url: item.license_url || '',
    notes: item.notes || '',
  }
}
async function save() {
  if (!editing.value || !catalog.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const { size, ...value } = editing.value
    const size_bytes = parseFileSize(size)
    catalog.value = await api('flux/components/metadata', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...value, engine_url: catalog.value.engine_url, size_bytes }),
    })
    editing.value = null
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失敗'
  } finally {
    busy.value = false
  }
}
onMounted(() => void load())
onBeforeUnmount(() => {
  ++ticket
  abort?.abort()
})
const syncDisabled = computed(() => busy.value || !!editing.value)
defineExpose({ sync: () => load(true), syncDisabled, syncing: busy })
</script>
<template>
  <section class="component-library" :class="{ panel: !props.managed }" aria-label="FLUX 元件庫"
    ><div class="component-heading"
      ><h2 v-if="!props.managed">FLUX 分離元件庫</h2
      ><button
        v-if="!props.managed"
        class="secondary"
        :disabled="busy || !!editing"
        @click="load(true)"
        >{{ busy ? '處理中…' : '同步 FLUX 模型清單' }}</button
      ></div
    >
    <p v-if="error" class="notice warning" role="alert">{{ error }}</p>
    <form v-if="editing" class="component-edit" @submit.prevent="save"
      ><fieldset :disabled="busy"
        ><h3>{{ editing.name }}</h3
        ><label
          >元件版本<input
            v-model="editing.version"
            maxlength="100"
            placeholder="未登記即未知" /></label
        ><label
          >元件來源網址<input v-model="editing.source_url" maxlength="2048" type="url" /></label
        ><label
          >登記架構<select v-model="editing.architecture"
            ><option v-for="item in architectures" :key="item.value" :value="item.value">{{
              item.label
            }}</option></select
          ></label
        ><label
          >完整 SHA256<input
            v-model="editing.sha256"
            maxlength="64"
            pattern="[a-fA-F0-9]{64}|" /></label
        ><label>檔案大小 bytes<input v-model="editing.size" inputmode="numeric" /></label
        ><label>授權名稱<input v-model="editing.license_name" maxlength="200" /></label
        ><label>授權網址<input v-model="editing.license_url" maxlength="2048" type="url" /></label
        ><label>元件備註<textarea v-model="editing.notes" maxlength="4000" rows="3" /></label
        ><div class="component-actions"
          ><button class="primary" type="submit">保存元件資料</button
          ><button class="secondary" type="button" @click="editing = null"
            >取消元件編輯</button
          ></div
        ></fieldset
      ></form
    >
    <div class="model-filter"
      ><label class="sr-only" for="flux-component-search">搜尋 FLUX 元件</label
      ><span class="search-control"
        ><UiIcon name="search" :size="17" /><input
          id="flux-component-search"
          v-model="search"
          type="search"
          placeholder="搜尋 FLUX 元件" /></span
      ><button
        type="button"
        class="secondary favorite-filter"
        :aria-pressed="favoritesOnly"
        @click="favoritesOnly = !favoritesOnly"
        ><UiIcon name="star" :size="16" />只看常用</button
      >
      <button
        v-if="entries.length && (search || favoritesOnly)"
        type="button"
        class="text-button"
        @click="
          () => {
            favoritesOnly = false
            search = ''
          }
        "
        >清除篩選</button
      ><span role="status">{{ entries.length }} 個 FLUX 元件</span></div
    ><article v-if="!catalog && busy" class="panel placeholder" role="status"
      ><h3>正在讀取 FLUX 元件…</h3></article
    >
    <article v-else-if="catalog && !total" class="panel placeholder"
      ><UiIcon name="bolt" :size="27" class="empty-icon" /><h3>尚未同步 FLUX 元件清單</h3
      ><p>先準備引擎與既有元件，再同步清單。平台不會自動下載模型檔。</p></article
    >
    <article v-else-if="catalog && !entries.length" class="panel placeholder"
      ><UiIcon name="bolt" :size="27" class="empty-icon" /><h3>沒有符合的 FLUX 元件</h3
      ><button
        class="secondary"
        @click="
          () => {
            favoritesOnly = false
            search = ''
          }
        "
        >清除 FLUX 篩選</button
      ></article
    >
    <div
      v-if="entries.length"
      class="model-collection"
      :class="props.view === 'cards' ? 'collection-cards' : 'collection-list'"
      ><article
        v-for="{ category, role, item } in entries"
        :key="category + ':' + item.name"
        class="component-row panel model-entry"
        ><ModelCover
          :identity="modelKey(catalog?.engine_url, 'flux' + ':' + category, item)"
          :model="item"
          ><UiIcon name="bolt" :size="22" class="model-emblem" /></ModelCover
        ><div class="model-entry-info"
          ><h3>{{ item.name }}</h3
          ><p class="model-description"
            >{{ item.notes?.trim() || '尚無簡述' }} · {{ fileSize(item.size_bytes) }}</p
          ><p>{{ architectureLabel(item.architecture) }} · {{ role }}</p>
          <details class="collection-details"
            ><summary>來源、授權與檔案資訊</summary
            ><dl
              ><dt>版本</dt><dd>{{ item.version || '未知' }}</dd
              ><dt>大小</dt><dd>{{ fileSize(item.size_bytes) }}</dd
              ><dt>SHA256</dt><dd>{{ fileHash(item.sha256) }}</dd
              ><dt>授權</dt
              ><dd
                >{{ item.license_name || '未知' }}
                <a
                  v-if="safeMetadataUrl(item.license_url)"
                  :href="safeMetadataUrl(item.license_url)!"
                  target="_blank"
                  rel="noopener"
                  >查看條款</a
                ></dd
              ><dt>更新時間</dt><dd>{{ metadataTime(item.metadata_updated_at) }}</dd></dl
            >
            <p v-if="safeMetadataUrl(item.source_url)"
              ><a :href="safeMetadataUrl(item.source_url)!" target="_blank" rel="noopener"
                >登記來源 ↗</a
              ></p
            ><p v-else>來源：未知</p><p v-if="item.notes">{{ item.notes }}</p></details
          ></div
        ><div class="model-entry-status"
          ><span
            class="status"
            :class="{ connected: item.listed }"
            title="元件清單登記狀態；不代表四元件配置已驗證"
            >{{ item.listed ? '可使用' : '最近清單未列出' }}</span
          ></div
        ><div class="model-entry-action"
          ><button
            class="secondary"
            :disabled="busy || !!editing"
            :aria-label="'編輯 FLUX 元件：' + item.name"
            @click="edit(category, item)"
            >編輯 FLUX 元件</button
          ></div
        ></article
      ></div
    >
    <p class="footnote"
      >四個生成角色：{{
        fluxRoles.map((role) => role.label).join('、')
      }}。版本、來源、大小及雜湊均為登記資料；沒有版本就顯示未知。</p
    >
    <details class="panel library-management"
      ><summary>引擎來源與登記說明</summary>
      <p class="footnote"
        >來源：{{ catalog?.engine_url || '讀取中' }} ·
        {{
          catalog?.synced_at ? new Date(catalog.synced_at).toLocaleString() : '尚未同步'
        }}。此清單與下方固定下載計畫分開；名稱不代表 FLUX 變體或相容性已驗證。</p
      >
    </details>
  </section>
</template>
<style scoped>
.component-library {
  margin-top: 28px;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 12px;
}
.component-heading,
.component-actions {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}
.component-library h2 {
  font-size: 20px;
}
.component-library h3 {
  font-size: 14px;
  margin: 24px 0 12px;
}
.component-library label {
  display: block;
  margin: 14px 0;
}
.component-library input,
.component-library select,
.component-library textarea {
  width: 100%;
  box-sizing: border-box;
  margin-top: 9px;
  font: inherit;
}
.component-library select,
.component-library textarea {
  background: var(--surface-input);
  color: var(--text-primary);
  border: 1px solid var(--border-control);
  border-radius: 7px;
  padding: 12px;
}
.component-library a {
  color: var(--focus-ring);
}
.component-row {
  border-top: 1px solid var(--border-control);
  padding: 18px 0;
}
.component-edit {
  padding: 16px;
  background: var(--surface-input);
  border: 1px solid var(--border-control);
  border-radius: 8px;
  margin-top: 20px;
}
.component-edit fieldset {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.component-row p {
  line-height: 1.7;
  white-space: pre-wrap;
}
</style>
