<script setup lang="ts">
import ModelCover from './ModelCover.vue'
import { modelKey, mark, marksError } from './modelMarks'
const favoritesOnly = ref(false)
import UiIcon from './UiIcon.vue'
import { useStudioPreferences } from './studioPreferences'
import { outputPresets } from './outputPresets'
import PageTabs from './PageTabs.vue'
import ReferenceLibrary from './ReferenceLibrary.vue'
import FluxPlan from './FluxPlan.vue'
import FluxComponentLibrary from './FluxComponentLibrary.vue'
import { computed, nextTick, onMounted, ref } from 'vue'
import ModelValidation from './ModelValidation.vue'
import LoraLibrary from './LoraLibrary.vue'
import ControlLibrary from './ControlLibrary.vue'
import {
  architectures,
  architectureLabel,
  fileHash,
  fileSize,
  metadataTime,
  parseFileSize,
  safeMetadataUrl,
  validArchitecture,
} from './modelMetadata'
import type { Architecture, ModelMetadata } from './modelMetadata'
type Model = ModelMetadata & {
  name: string
  listed: boolean
  notes: string
  source_url: string
  version?: string
}
type Engine = { connected: boolean; url: string; stats?: { system?: { comfyui_version?: string } } }
type Catalog = {
  engine_url: string
  models: Model[]
  selected: string | null
  synced_at: string | null
  sync_error: string | null
}
const emit = defineEmits<{
  entered: []
  settings: []
  create: [architecture: string, name?: string, engineUrl?: string]
}>()
const props = defineProps<{ initialCategory?: string }>()
const category = ref(
  ['flux', 'lora', 'reference'].includes(props.initialCategory || '')
    ? props.initialCategory!
    : 'checkpoint',
)
const display = useStudioPreferences()
const view = computed(() => display.value.models)
const compactCards = computed(() => display.value.uiStyle === 'essential' && view.value === 'cards')
const loraLibrary = ref<InstanceType<typeof LoraLibrary> | null>(null)
const controlLibrary = ref<InstanceType<typeof ControlLibrary> | null>(null)
const referenceLibrary = ref<InstanceType<typeof ReferenceLibrary> | null>(null)
const fluxLibrary = ref<InstanceType<typeof FluxComponentLibrary> | null>(null)
const activeLibrary = computed(
  () =>
    ({
      lora: loraLibrary.value,
      control: controlLibrary.value,
      reference: referenceLibrary.value,
      flux: fluxLibrary.value,
    })[category.value],
)
const syncDisabled = computed(() =>
  category.value === 'checkpoint'
    ? busy.value || editing.value !== null
    : !activeLibrary.value || activeLibrary.value.syncDisabled,
)
function syncCategory() {
  if (syncDisabled.value) return
  if (category.value === 'checkpoint') void load(true)
  else void activeLibrary.value?.sync()
}
const categories = [
  { id: 'checkpoint', icon: 'models', label: 'Checkpoint' },
  { id: 'lora', icon: 'layers', label: 'LoRA' },
  { id: 'control', icon: 'control', label: '結構控制' },
  { id: 'reference', icon: 'reference', label: '元件' },
  { id: 'flux', icon: 'bolt', label: 'FLUX 元件' },
]
function create(model: Model) {
  if (!model.listed || busy.value || !catalog.value) return
  emit('create', model.architecture || 'unknown', model.name, catalog.value.engine_url)
}

const catalog = ref<Catalog | null>(null),
  search = ref(''),
  filter = ref('all')
const busy = ref(false),
  error = ref(''),
  feedback = ref('')
const editing = ref<string | null>(null),
  notes = ref(''),
  source = ref('')
const version = ref(''),
  engine = ref<Engine | null>(null)
const validationName = ref('')
const validationModel = computed(() =>
  catalog.value?.models.find((model) => model.name === validationName.value),
)
const architecture = ref<Architecture>('unknown'),
  sizeBytes = ref(''),
  sha256 = ref('')
const licenseName = ref(''),
  licenseUrl = ref('')
const engineVersion = computed(() => {
  const value = engine.value?.stats?.system?.comfyui_version
  return engine.value?.connected &&
    engine.value.url === catalog.value?.engine_url &&
    typeof value === 'string' &&
    value.trim()
    ? value
    : '未知'
})
async function refreshEngine() {
  engine.value = null
  try {
    const response = await fetch('/api/engine')
    if (response.ok) engine.value = await response.json()
  } catch {
    /* An unavailable engine has an unknown version. */
  }
}
const visible = computed(() =>
  (catalog.value?.models ?? []).filter(
    (model) =>
      (!favoritesOnly.value ||
        mark(modelKey(catalog.value?.engine_url, 'checkpoint', model)).favorite) &&
      model.name.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()) &&
      (filter.value === 'all' || (filter.value === 'listed' ? model.listed : !model.listed)),
  ),
)
async function request(path: string, method = 'GET', body?: unknown) {
  const response = await fetch('/api/models' + path, {
    method,
    ...(body
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(
      typeof data.detail === 'string' ? data.detail : '資料格式不正確，請檢查來源網址及欄位長度。',
    )
  }
  return response.json() as Promise<Catalog>
}
async function load(sync = false) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  feedback.value = ''
  try {
    const next = await request(sync ? '/sync' : '', sync ? 'POST' : 'GET')
    catalog.value = sync ? await request('') : next
    await refreshEngine()
    if (sync && !catalog.value.sync_error && catalog.value.engine_url === next.engine_url)
      feedback.value = '清單已同步。模型尚未載入 GPU。'
  } catch {
    error.value = '無法讀取模型庫，請確認平台後端已啟動。原有畫面可能已過期。'
  } finally {
    busy.value = false
  }
}
async function edit(model: Model) {
  editing.value = model.name
  notes.value = model.notes
  source.value = model.source_url
  version.value = model.version ?? ''
  architecture.value = validArchitecture(model.architecture)
  sizeBytes.value =
    typeof model.size_bytes === 'number' &&
    Number.isSafeInteger(model.size_bytes) &&
    model.size_bytes > 0
      ? String(model.size_bytes)
      : ''
  sha256.value = fileHash(model.sha256) === '未知' ? '' : (model.sha256 ?? '')
  licenseName.value = model.license_name ?? ''
  licenseUrl.value = model.license_url ?? ''
  feedback.value = ''
  error.value = ''
  await nextTick()
  document.getElementById('version-' + model.name)?.focus()
}
async function update(model: Model, metadata = false) {
  if (busy.value || !catalog.value) return
  busy.value = true
  error.value = ''
  feedback.value = ''
  try {
    const metadataValues = metadata
      ? {
          notes: notes.value,
          source_url: source.value,
          version: version.value,
          architecture: architecture.value,
          size_bytes: parseFileSize(sizeBytes.value),
          sha256: sha256.value.trim().toLowerCase(),
          license_name: licenseName.value,
          license_url: licenseUrl.value,
        }
      : {}
    if (metadata && metadataValues.sha256 && !/^[a-f0-9]{64}$/.test(metadataValues.sha256))
      throw new Error('模型 SHA-256 請填入完整的 64 位十六進位值，或留空表示未知。')
    catalog.value = await request(metadata ? '/metadata' : '/selection', 'PUT', {
      engine_url: catalog.value.engine_url,
      name: model.name,
      ...metadataValues,
    })
    if (metadata) editing.value = null
    feedback.value = metadata ? '模型資料已保存。' : '偏好模型已保存；此操作不會載入或執行模型。'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失敗'
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  emit('entered')
  void load()
})
</script>

<template>
  <div class="library"
    ><p v-if="marksError" role="alert" class="notice warning">{{ marksError }}</p>
    <div class="page-intro"
      ><div
        ><h2><UiIcon name="models" :size="25" class="page-mark" />本機模型</h2
        ><p>每個模型標明架構、輸出尺寸與元件狀態，生成前仍需流程預檢。</p></div
      ><button class="primary" :disabled="syncDisabled" @click="syncCategory"
        ><UiIcon name="refresh" :size="17" />{{
          syncDisabled && (busy || activeLibrary?.syncing)
            ? '處理中…'
            : '同步' + (categories.find((item) => item.id === category)?.label || '') + '清單'
        }}</button
      ></div
    >
    <p v-if="error" role="alert" class="notice warning"
      >{{ error }}
      <button class="secondary" :disabled="busy || editing !== null" @click="load()"
        >重新載入</button
      ></p
    >
    <p v-if="catalog?.sync_error" role="alert" class="notice warning"
      >{{ catalog.sync_error }} 此處顯示的是歷史紀錄，不代表模型目前可用。</p
    >
    <p v-if="feedback" role="status" class="notice success">{{ feedback }}</p>
    <div class="model-browser-tools"
      ><PageTabs id="models" v-model="category" label="模型分類" :items="categories" />
      <div class="view-switch" role="group" aria-label="模型排版"
        ><span>顯示</span
        ><button
          class="secondary"
          :aria-pressed="view === 'list'"
          @click="display.set('models', 'list')"
          ><UiIcon name="list" :size="16" />清單</button
        ><button
          class="secondary"
          :aria-pressed="view === 'cards'"
          @click="display.set('models', 'cards')"
          ><UiIcon name="grid" :size="16" />卡片</button
        ></div
      >
    </div>
    <section
      v-show="category === 'checkpoint'"
      id="models-panel-checkpoint"
      role="tabpanel"
      aria-labelledby="models-tab-checkpoint"
    >
      <div class="library-toolbar model-filter"
        ><label class="search-label"
          ><span class="sr-only">搜尋模型</span
          ><span class="search-control"
            ><UiIcon name="search" :size="17" /><input
              v-model="search"
              type="search"
              placeholder="輸入 checkpoint 檔名" /></span></label
        ><label
          ><span class="sr-only">清單狀態</span
          ><select v-model="filter"
            ><option value="all">全部紀錄</option
            ><option value="listed">最近清單內</option
            ><option value="missing">最近清單未列出</option></select
          ></label
        ><button
          type="button"
          class="secondary favorite-filter"
          :aria-pressed="favoritesOnly"
          @click="favoritesOnly = !favoritesOnly"
          ><UiIcon name="star" :size="16" />只看常用</button
        >
        <button
          v-if="visible.length && (search || favoritesOnly || filter !== 'all')"
          type="button"
          class="text-button"
          @click="
            () => {
              favoritesOnly = false
              search = ''
              filter = 'all'
            }
          "
          >清除篩選</button
        ><span role="status">{{ visible.length }} 個模型</span
        ><button class="secondary" :disabled="busy || editing !== null" @click="load()"
          >重新讀取模型庫</button
        ><button class="secondary" @click="emit('settings')">連線設定</button></div
      ><article v-if="!catalog && busy" class="panel placeholder" role="status"
        ><h2>正在讀取模型紀錄…</h2></article
      >
      <article v-else-if="catalog && !catalog.models.length" class="panel placeholder"
        ><UiIcon name="models" :size="27" class="empty-icon" /><h2>{{
          catalog.synced_at ? 'ComfyUI 尚未列出 checkpoint' : '尚未同步模型清單'
        }}</h2
        ><p
          >先啟動 ComfyUI 並確認其中已登記 checkpoint，<br />再按「同步模型清單」。平台不會自動下載模型。</p
        ><button class="primary" @click="emit('settings')">查看準備方式</button></article
      >
      <article v-else-if="catalog && !visible.length" class="panel placeholder"
        ><UiIcon name="models" :size="27" class="empty-icon" /><h2>沒有符合條件的模型</h2
        ><button
          class="secondary"
          @click="
            () => {
              favoritesOnly = false
              search = ''
              filter = 'all'
            }
          "
          >清除篩選</button
        ></article
      >
      <div v-if="visible.length" class="model-grid" :class="{ 'model-list': view === 'list' }">
        <article
          v-for="model in visible"
          :key="model.name"
          class="panel model-card model-entry"
          :class="{ preferred: catalog?.selected === model.name }"
        >
          <ModelCover
            :identity="modelKey(catalog?.engine_url, 'checkpoint', model)"
            :model="model"
            checkpoint
            ><UiIcon name="models" :size="22" class="model-emblem" /></ModelCover
          ><div class="model-summary model-entry-info"
            ><h2>{{ model.name }}</h2
            ><p class="model-description"
              >{{ model.notes?.trim() || '尚無簡述' }} · {{ fileSize(model.size_bytes) }}</p
            ><p class="footnote">{{ architectureLabel(model.architecture) }}</p>
            <details
              class="model-details"
              :open="editing === model.name || validationName === model.name"
              ><summary><span>來源、授權與檔案資訊</span> · 尺寸建議</summary>
              <p class="footnote"
                >{{ architectureLabel(model.architecture)
                }}{{
                  outputPresets(model.architecture || 'unknown').length
                    ? ' · 寬高需為 ' +
                      (model.architecture === 'flux' ? 16 : 8) +
                      ' 的倍數；下列為尺寸預設示例'
                    : ' · 尚無可用的尺寸預設，請核對登記架構'
                }}</p
              ><div class="model-size-chips"
                ><span v-for="(size, i) in outputPresets(model.architecture || 'unknown')" :key="i"
                  >{{ ['1:1', '3:4', '4:3', '16:9'][i] }} · {{ size[0] }}×{{ size[1] }}</span
                ></div
              >
              <p
                >模型版本：{{ model.version?.trim() || '未知'
                }}<span v-if="model.version?.trim()" class="muted">（使用者登記）</span></p
              >
              <p class="footnote">檔案大小：{{ fileSize(model.size_bytes) }}</p>
              <p v-if="!safeMetadataUrl(model.source_url)" class="footnote">模型來源：未知</p>
              <form
                v-if="editing === model.name"
                class="model-form"
                @submit.prevent="update(model, true)"
              >
                <label :for="'version-' + model.name">模型版本</label
                ><input
                  :id="'version-' + model.name"
                  v-model="version"
                  maxlength="100"
                  placeholder="未填寫時顯示未知"
                />
                <label :for="'architecture-' + model.name">模型架構（使用者登記）</label
                ><select :id="'architecture-' + model.name" v-model="architecture"
                  ><option
                    v-for="option in architectures"
                    :key="option.value"
                    :value="option.value"
                    >{{ option.label }}</option
                  ></select
                >
                <label :for="'size-' + model.name">檔案大小（bytes）</label
                ><input
                  :id="'size-' + model.name"
                  v-model="sizeBytes"
                  inputmode="numeric"
                  maxlength="16"
                  placeholder="正整數；留空表示未知"
                />
                <label :for="'hash-' + model.name">模型檔案 SHA-256</label
                ><input
                  aria-describedby="model-hash-help"
                  :id="'hash-' + model.name"
                  v-model="sha256"
                  maxlength="64"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="完整 64 位十六進位值；留空表示未知"
                /><p id="model-hash-help" class="footnote"
                  >請填完整 64 位十六進位 SHA256；留空為未知，登記不代表已驗證檔案。</p
                >
                <label :for="'source-' + model.name">來源網址</label
                ><input
                  :id="'source-' + model.name"
                  v-model="source"
                  type="url"
                  maxlength="2048"
                  placeholder="https://…"
                />
                <label :for="'license-name-' + model.name">授權名稱／標記</label
                ><input
                  :id="'license-name-' + model.name"
                  v-model="licenseName"
                  maxlength="200"
                  placeholder="依上游登記；留空表示未知"
                />
                <label :for="'license-url-' + model.name">授權條款網址</label
                ><input
                  :id="'license-url-' + model.name"
                  v-model="licenseUrl"
                  type="url"
                  maxlength="2048"
                  placeholder="https://…"
                />
                <label :for="'notes-' + model.name">備註</label
                ><textarea
                  :id="'notes-' + model.name"
                  v-model="notes"
                  maxlength="4000"
                  rows="4"
                  placeholder="版本、用途、授權說明或待驗證事項"
                ></textarea>
                <div class="library-actions"
                  ><button class="primary" :disabled="busy">保存資料</button
                  ><button type="button" class="secondary" :disabled="busy" @click="editing = null"
                    >取消</button
                  ></div
                >
              </form>
              <template v-else>
                <p class="model-notes">{{ model.notes || '尚未加入備註。' }}</p>
                <a
                  v-if="safeMetadataUrl(model.source_url)"
                  :href="safeMetadataUrl(model.source_url)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="source-link"
                  >查看登記來源 ↗</a
                >
                <details class="metadata-details"
                  ><summary>檔案識別與授權資料</summary
                  ><dl>
                    <dt>模型檔案 SHA-256</dt><dd class="file-hash">{{ fileHash(model.sha256) }}</dd>
                    <dt>授權名稱／標記</dt><dd>{{ model.license_name?.trim() || '未知' }}</dd>
                    <dt>授權條款網址</dt
                    ><dd
                      ><a
                        v-if="safeMetadataUrl(model.license_url)"
                        :href="safeMetadataUrl(model.license_url)"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="source-link"
                        >查看登記條款 ↗</a
                      ><span v-else>未知</span></dd
                    >
                    <dt>資料最後更新</dt><dd>{{ metadataTime(model.metadata_updated_at) }}</dd>
                  </dl></details
                >
                <button
                  type="button"
                  class="secondary"
                  @click="validationName = validationName === model.name ? '' : model.name"
                  >{{ validationName === model.name ? '收合驗證紀錄' : '查看流程驗證紀錄' }}</button
                >
                <ModelValidation
                  v-if="validationName === model.name && catalog"
                  :engine-url="catalog.engine_url"
                  :name="model.name"
                  :refresh-key="validationModel?.metadata_updated_at || ''"
                /> </template
              ><div class="library-actions"
                ><button
                  v-if="!compactCards"
                  class="secondary"
                  :disabled="busy || editing !== null"
                  @click="edit(model)"
                  >編輯資料</button
                ><button
                  class="primary"
                  :disabled="
                    busy || !model.listed || editing !== null || catalog?.selected === model.name
                  "
                  @click="update(model)"
                  >{{ catalog?.selected === model.name ? '✓ 偏好模型' : '設為偏好' }}</button
                ></div
              ></details
            ></div
          ><div class="model-card-top model-entry-status"
            ><span
              class="status"
              :class="{ connected: model.listed }"
              title="清單登記狀態；實際生成仍需提交前預檢"
              >{{ model.listed ? '可使用' : '最近清單未列出' }}</span
            ></div
          ><button
            v-if="compactCards"
            type="button"
            class="secondary"
            :disabled="busy || editing !== null"
            @click="edit(model)"
            >編輯資料</button
          >
          <div class="model-footer model-entry-action"
            ><button
              class="secondary"
              :disabled="busy || !model.listed || editing !== null"
              @click="create(model)"
              >套用到創作</button
            ></div
          ></article
        > </div
      ><p class="footnote">同步只會讀取清單，不會下載模型檔。實際生成仍需流程預檢。</p>
      <section
        v-if="display.value.uiStyle === 'essential'"
        class="architecture-links"
        aria-label="其他生成架構"
      >
        <h3>其他生成架構</h3>
        <button
          v-for="(name, key) in { flux: 'FLUX', krea2: 'Krea 2' }"
          :key="key"
          type="button"
          class="secondary"
          :disabled="busy || editing !== null"
          @click="emit('create', key)"
        >
          前往 {{ name }} 創作 <UiIcon name="arrow" :size="16" />
        </button>
      </section>
      <details class="panel library-management"
        ><summary>模型資料與引擎來源</summary
        ><p class="footnote"
          >{{
            catalog?.synced_at
              ? '最後成功同步：' + new Date(catalog.synced_at).toLocaleString()
              : '尚未成功同步'
          }}
          · 清單狀態為同步時的快照。</p
        ><p class="footnote"
          >以下為使用者登記資料，不代表平台已核對對應檔案、完整授權條款或流程相容性。</p
        >
        <details class="panel engine-version"
          ><summary>引擎版本與資料來源</summary>
          <div class="panel-heading"
            ><h2>ComfyUI 執行引擎</h2><span class="chip">版本 {{ engineVersion }}</span></div
          >
          <p
            >版本來源：{{
              engineVersion === '未知'
                ? '尚未取得有效的服務版本回報'
                : '目前連接的 ComfyUI /system_stats 回報'
            }}</p
          >
          <a
            class="source-link"
            href="https://github.com/Comfy-Org/ComfyUI"
            target="_blank"
            rel="noopener noreferrer"
            >官方專案來源：GitHub / Comfy-Org / ComfyUI ↗</a
          >
          <p class="footnote"
            >此為引擎版本，並非 checkpoint 版本。顯示目前服務回報的版本，不以 GitHub
            最新版代替；官方專案連結不表示遠端服務必定使用未修改的官方程式。</p
          >
        </details>
      </details> </section
    ><section
      v-show="category === 'control'"
      id="models-panel-control"
      role="tabpanel"
      aria-labelledby="models-tab-control"
      ><h2 class="sr-only">結構控制模型</h2
      ><ControlLibrary
        ref="controlLibrary"
        :view="view"
        managed
        v-if="catalog"
        :engine-url="catalog.engine_url"
    /></section>
    <section
      v-show="category === 'lora'"
      id="models-panel-lora"
      role="tabpanel"
      aria-labelledby="models-tab-lora"
      ><h2 class="sr-only">LoRA 模型</h2
      ><LoraLibrary
        ref="loraLibrary"
        :view="view"
        managed
        v-if="catalog"
        :engine-url="catalog.engine_url"
        :checkpoints="catalog.models"
        :preferred-checkpoint="catalog.selected" /></section
    ><section
      v-show="category === 'reference'"
      id="models-panel-reference"
      role="tabpanel"
      aria-labelledby="models-tab-reference"
      ><h2 class="sr-only">參考元件</h2
      ><ReferenceLibrary ref="referenceLibrary" :view="view" managed
    /></section>
    <section
      v-show="category === 'flux'"
      id="models-panel-flux"
      role="tabpanel"
      aria-labelledby="models-tab-flux"
      ><h2 class="sr-only">FLUX 元件</h2
      ><FluxComponentLibrary ref="fluxLibrary" :view="view" managed />
      <div class="model-category-actions"
        ><button class="secondary" @click="emit('create', 'flux')">前往 FLUX 創作</button></div
      ><FluxPlan
    /></section>
  </div>
</template>

<style scoped>
.library-intro {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 24px;
  background: linear-gradient(115deg, var(--asoft), var(--stage));
}
.library-intro h2 {
  font-size: 23px;
  margin-top: 20px;
}
.library-intro code {
  color: var(--ink3);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.metadata-details {
  margin-top: 18px;
  font-size: 12px;
}
.metadata-details summary {
  cursor: pointer;
  color: var(--accent);
}
.metadata-details dl {
  display: grid;
  gap: 10px;
  margin-top: 18px;
}
.metadata-details dt {
  color: var(--ink3);
}
.metadata-details dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.file-hash {
  font-family: monospace;
  line-height: 1.7;
}
.model-form input,
.model-form select {
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
}
.library-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.library-toolbar {
  display: flex;
  gap: 20px;
  align-items: end;
  margin-top: 28px;
}
.library-toolbar label {
  display: grid;
  gap: 9px;
  font-size: 12px;
}
.search-label {
  flex: 1;
}
.library-toolbar .muted {
  font-size: 12px;
  padding-bottom: 14px;
  white-space: nowrap;
}
select,
textarea {
  font: inherit;
  background: var(--surface-input);
  color: var(--text-primary);
  border: 1px solid var(--border-control);
  border-radius: 7px;
  padding: 13px;
}
textarea {
  width: 100%;
  resize: vertical;
}
select:focus-visible,
textarea:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
}
.model-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.model-card {
  margin: 0;
  min-width: 0;
}
.model-card.preferred {
  border-color: var(--accent);
}
.model-card-top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.model-card h2 {
  margin-top: 22px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.model-notes {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  min-height: 40px;
}
.model-footer {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  border-top: 1px solid var(--line);
  padding-top: 18px;
  margin-top: 20px;
}
.source-link {
  color: var(--accent);
  font-size: 12px;
}
.model-form {
  display: grid;
  gap: 12px;
  font-size: 12px;
}
.success {
  border-color: var(--line2);
  background: var(--asoft);
  color: var(--accent);
}
@media (max-width: 1000px) {
  .library-intro {
    align-items: start;
    flex-direction: column;
  }
  .model-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 700px) {
  .library-toolbar {
    flex-wrap: wrap;
    gap: 12px;
  }
  .search-label {
    flex-basis: 100%;
  }
  .library-toolbar .muted {
    margin-left: auto;
  }
  .model-footer {
    flex-wrap: wrap;
  }
}
</style>
