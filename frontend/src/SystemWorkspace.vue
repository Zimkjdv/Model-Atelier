<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import PageTabs from './PageTabs.vue'
import UiIcon from './UiIcon.vue'
import EngineEnvironment from './EngineEnvironment.vue'
import StorageOverview from './StorageOverview.vue'
import StorageCategories from './StorageCategories.vue'
import LocalEnvironmentCheck from './LocalEnvironmentCheck.vue'
import DeploymentStatus from './DeploymentStatus.vue'
import {
  categoryGb,
  gb,
  storageCategoryNames,
  usedPercent,
  type HostSystem,
  type StorageCategory,
  type StorageCategoryReport,
  type StorageReport,
} from './systemTypes'
import {
  engineReportStatus,
  environmentTime,
  type EngineReport,
  type LocalEnvironment,
} from './environmentTypes'
import { useStudioPreferences } from './studioPreferences'
const display = useStudioPreferences()
const props = defineProps<{
  system: HostSystem | null
  engine: EngineReport | null
  selectedUrl: string
  stale: boolean
  busy: boolean
  error: string
}>()
const emit = defineEmits<{ refresh: []; settings: []; paths: [] }>()
const tab = ref('overview'),
  storage = ref<StorageReport | null>(null),
  categories = ref<StorageCategoryReport | null>(null),
  categoryError = ref(false),
  localStatus = ref<LocalEnvironment['status'] | 'error' | null>(null),
  localTime = ref<string | null>(null),
  storageState = ref({ stale: false, error: '' })
const items = [
  { id: 'overview', icon: 'grid', label: '總覽' },
  { id: 'host', icon: 'server', label: '主機與引擎' },
  { id: 'storage', icon: 'disk', label: '儲存與目錄' },
  { id: 'installation', icon: 'download', label: '安裝與部署' },
]
function categoryLabel(category: StorageCategory) {
  const report = categories.value
  const current = report?.scan?.scope.version === report?.scope.version ? report?.scan : null
  const status = current?.categories?.[category]?.status
  const known = report?.known[category]
  if (known) {
    if (known.stale_reason || categoryError.value) return categoryGb(known.bytes) + ' · 已過期'
    if (status === 'partial' || status === 'unavailable')
      return categoryGb(known.bytes) + ' · 上次可靠值'
    return categoryGb(known.bytes)
  }
  if (report?.scope.unavailable.includes(category) || status === 'unavailable') return '無法統計'
  if (status === 'partial') return '掃描不完整'
  return categoryError.value ? '暫無回報' : '尚未統計'
}
const hostOs = computed(() => {
  const raw = props.system?.os || '未知'
  const windows = /^Windows-([^-]+)-(.+)$/.exec(raw)
  return windows
    ? { name: 'Windows ' + windows[1], version: windows[2] }
    : { name: raw, version: '' }
})
const total = computed(() => storage.value?.totals.total ?? null)
const free = computed(() => storage.value?.totals.free ?? null)
const used = computed(() =>
  total.value != null && free.value != null ? Math.max(0, total.value - free.value) : null,
)
const percent = computed(() =>
  total.value && used.value != null ? Math.round((used.value / total.value) * 100) : null,
)
const diagnosis = computed(() =>
  props.engine?.url === props.selectedUrl &&
  props.engine?.diagnostics?.matches_selected_engine !== false
    ? props.engine?.diagnostics
    : null,
)
const engineState = computed(() => engineReportStatus(props.engine, props.selectedUrl))
const environment = computed(() =>
  engineState.value === '已連線' ? diagnosis.value?.system : null,
)
const issues = computed(() => {
  const rows: {
    title: string
    description: string
    action: string
    tab?: string
    target?: string
    settings?: boolean
    warning: boolean
  }[] = []
  if (props.stale || props.system?.gpu_error)
    rows.push({
      title: props.stale ? (props.system ? '主機資料已過期' : '主機資料未知') : 'GPU 查詢失敗',
      description: props.error || props.system?.gpu_error || '保留上次快照，不影響其他本機資訊。',
      action: '查看主機',
      tab: 'host',
      target: 'system-host',
      warning: true,
    })
  if (engineState.value !== '已連線' && (props.engine || !props.busy))
    rows.push({
      title: '引擎' + engineState.value,
      description:
        props.engine?.error ||
        (engineState.value === '離線'
          ? '請確認服務已啟動及位址正確，仍可瀏覽已保存作品。'
          : '未取得選定引擎的有效回報，請確認連線設定。'),
      action: '前往設定',
      settings: true,
      warning: true,
    })
  if (
    categoryError.value ||
    Object.values(categories.value?.known ?? {}).some((value) => value?.stale_reason)
  ) {
    rows.push({
      title: categoryError.value ? '分類容量讀取失敗' : '分類容量已過期',
      description: '請在儲存與目錄確認統計範圍，必要時重新掃描。',
      action: '查看分類',
      target: 'storage-categories',
      tab: 'storage',
      warning: true,
    })
  }
  if (storageState.value.stale)
    rows.push({
      title: '儲存資訊更新失敗',
      description: storageState.value.error,
      action: '更新容量',
      target: 'storage-overview',
      tab: 'storage',
      warning: true,
    })
  for (const volume of storage.value?.volumes || [])
    if (volume.total && volume.free != null && volume.free / volume.total <= 0.1)
      rows.push({
        title: volume.path + ' 容量不足',
        description: '可用空間 ' + gb(volume.free) + '；請先整理此磁碟。',
        action: '管理目錄',
        target: 'storage-paths',
        tab: 'storage',
        warning: true,
      })
  if (localStatus.value === 'not_checked' && props.system?.runtime_kind !== 'container')
    rows.push({
      title: '本機 ComfyUI 安裝尚未檢查',
      description: '只讀取環境資訊，不會生成圖片。',
      action: '檢查安裝',
      tab: 'installation',
      warning: false,
    })
  if (
    props.system?.runtime_kind !== 'container' &&
    (localStatus.value === 'unavailable' ||
      localStatus.value === 'timeout' ||
      localStatus.value === 'error')
  )
    rows.push({
      title:
        localStatus.value === 'error'
          ? localTime.value
            ? '本機檢查快照已過期'
            : '本機檢查狀態未知'
          : '本機安裝需要確認',
      description: '查看檢查結果與原始警告，不影響選定遠端引擎的獨立回報。',
      action: '查看結果',
      tab: 'installation',
      warning: true,
    })
  return rows
})
const pending = computed(
  () =>
    !props.system ||
    !props.engine ||
    !storage.value ||
    storage.value.totals.partial ||
    percent.value == null ||
    !categories.value ||
    Object.keys(storageCategoryNames).some((key) => {
      const category = key as StorageCategory
      const report = categories.value
      const status = report?.scan?.categories?.[category]?.status
      return (
        report?.known[category]?.bytes == null ||
        report.scope.unavailable.includes(category) ||
        status === 'partial' ||
        status === 'unavailable'
      )
    }) ||
    !props.system.ram ||
    usedPercent(props.system.ram) == null ||
    !props.system.gpus[0] ||
    usedPercent(props.system.gpus[0]) == null ||
    !environment.value?.comfyui ||
    !environment.value.pytorch ||
    (props.system.runtime_kind !== 'container' && localStatus.value !== 'available'),
)
const sources = computed(() => [
  { name: '平台主機', time: props.system?.updated_at, stale: props.stale },
  { name: '選定引擎', time: diagnosis.value?.checked_at },
  { name: '磁碟容量', time: storage.value?.checked_at, stale: storageState.value.stale },
  ...Object.entries(storageCategoryNames).map(([key, label]) => {
    const known = categories.value?.known[key as StorageCategory]
    return {
      name: label + '分類',
      time: known?.checked_at,
      stale: categoryError.value || !!known?.stale_reason,
    }
  }),
  ...(props.system?.runtime_kind === 'container'
    ? []
    : [{ name: '本機安裝', time: localTime.value, stale: localStatus.value === 'error' }]),
])
const warnings = computed(() => issues.value.filter((item) => item.warning).length)
async function select(value: string, target?: string) {
  tab.value = value
  await nextTick()
  const el = document.getElementById(target || 'system-panel-' + value)
  el?.scrollIntoView({ block: 'start' })
  el?.focus({ preventScroll: true })
}
</script>
<template>
  <div class="system-workspace">
    <div class="page-intro"
      ><div
        ><h2><UiIcon name="monitor" :size="25" class="page-mark" />系統概覽</h2
        ><p>先看整體是否健康，需要時再展開細節。</p></div
      ><div
        ><span class="muted">{{
          system ? '更新於 ' + new Date(system.updated_at).toLocaleTimeString() : '等待資料'
        }}</span
        ><button class="primary" :disabled="busy" @click="emit('refresh')"
          ><UiIcon name="refresh" :size="18" />{{ busy ? '更新中…' : '重新整理' }}</button
        ></div
      ></div
    >
    <div class="system-verdict" :class="{ warning: warnings }" role="status"
      ><div class="verdict-label"
        ><UiIcon
          :name="warnings ? 'warning' : pending ? 'clock' : 'verified'"
          :size="19"
        /><strong>{{
          warnings ? warnings + ' 項需要處理' : pending ? '資料待確認' : '整體正常'
        }}</strong>
        · {{ issues.length - warnings }} 項尚未檢查</div
      ><button class="text-button" @click="select('overview')"
        >查看項目<UiIcon name="arrow" :size="15" /></button
    ></div>
    <div class="system-summary-cards">
      <section class="system-card" aria-label="主機"
        ><div class="summary-title"
          ><h2><UiIcon name="system" :size="18" />主機</h2
          ><span class="chip">{{
            stale ? (system ? '資料過期' : '未知') : system ? '已取得回報' : '等待資料'
          }}</span></div
        ><div class="summary-kpi">{{
          system?.gpus[0]?.name.replace('NVIDIA GeForce ', '') ||
          (system?.gpu_error ? 'GPU 未取得' : '平台主機')
        }}</div
        ><template
          v-for="metric in [
            { label: '顯存', value: system?.gpus[0] },
            { label: '記憶體', value: system?.ram },
          ]"
          :key="metric.label"
          ><div class="summary-resource"
            ><div
              ><span>{{ metric.label }}</span
              ><strong
                >{{
                  metric.value ? gb(metric.value.used) + ' / ' + gb(metric.value.total) : '未知'
                }}
                ·
                {{
                  metric.value && usedPercent(metric.value) != null
                    ? Math.round(usedPercent(metric.value)!) + '%'
                    : '未知'
                }}</strong
              ></div
            ><div class="usage-track"
              ><span
                :style="{ width: (metric.value ? (usedPercent(metric.value) ?? 0) : 0) + '%' }"
              ></span></div></div></template
        ><button class="summary-link" @click="select('host', 'system-host')"
          >查看主機詳情 →</button
        ></section
      >
      <section class="system-card" aria-label="引擎"
        ><div class="summary-title"
          ><h2><UiIcon name="cpu" :size="18" />引擎</h2
          ><span class="chip" :class="{ warning: engineState !== '已連線' }">{{
            engineState
          }}</span></div
        ><div class="summary-kpi">ComfyUI</div
        ><dl class="summary-facts"
          ><div
            ><dt>版本</dt><dd>{{ environment?.comfyui || '未知' }}</dd></div
          ><div
            ><dt>PyTorch</dt><dd>{{ environment?.pytorch || '未知' }}</dd></div
          ></dl
        ><p class="muted endpoint">{{ selectedUrl || '尚未取得引擎位址' }}</p
        ><button class="summary-link" @click="select('host', 'system-engine')"
          >查看引擎詳情 →</button
        ></section
      >
      <section class="system-card" aria-label="儲存空間"
        ><div class="summary-title"
          ><h2><UiIcon name="disk" :size="18" />儲存空間</h2
          ><span class="chip" :class="{ warning: storageState.stale }">{{
            storageState.stale
              ? storage
                ? '資料過期'
                : '容量未知'
              : storage?.totals.partial
                ? '部分容量未知'
                : percent != null
                  ? '剩餘 ' + (100 - percent) + '%'
                  : '容量未知'
          }}</span></div
        ><div class="summary-kpi"
          >{{ gb(used) }}
          <small>/ {{ gb(total) }} · {{ percent == null ? '未知' : percent + '%' }}</small></div
        ><div
          class="usage-track"
          role="progressbar"
          :aria-valuenow="percent ?? undefined"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="'已用 ' + gb(used) + '，總量 ' + gb(total)"
          ><span :style="{ width: (percent || 0) + '%' }"></span></div
        ><div class="storage-legend"
          ><div v-for="(name, category) in storageCategoryNames" :key="category"
            ><span>{{ name }}</span
            ><strong>{{ categoryLabel(category) }}</strong></div
          ><div><span>其他</span><strong>未知</strong></div></div
        ><p class="footnote">模型與作品按檔案邏輯大小統計。</p
        ><button class="summary-link" @click="select('storage', 'storage-overview')"
          >查看容量與分類掃描 →</button
        ></section
      >
    </div>
    <PageTabs id="system" v-model="tab" label="系統資訊分類" :items="items" />
    <div
      v-show="tab === 'overview'"
      id="system-panel-overview"
      role="tabpanel"
      aria-labelledby="system-tab-overview"
      tabindex="-1"
      ><section class="panel"
        ><h2><UiIcon name="info" :size="18" />需要注意</h2
        ><p v-if="!issues.length">{{
          pending ? '正在確認系統狀態。' : '目前沒有需要處理的項目。'
        }}</p
        ><div v-for="item in issues" :key="item.title" class="attention-row"
          ><span class="chip" :class="{ warning: item.warning }">{{
            item.warning ? '需處理' : '未檢查'
          }}</span
          ><div
            ><strong>{{ item.title }}</strong
            ><p>{{ item.description }}</p></div
          ><button
            class="secondary"
            @click="item.settings ? emit('settings') : select(item.tab || 'overview', item.target)"
            >{{ item.action }}</button
          ></div
        ></section
      ><details class="system-sources" :open="display.value.uiStyle === 'advanced'"
        ><summary><UiIcon name="clock" :size="16" />資料來源與更新時間</summary
        ><p
          >平台主機：系統查詢與 nvidia-smi，每 15 秒更新。引擎：選定 URL 的 ComfyUI
          回報。磁碟容量隨主機快照更新，分類容量需手動掃描。本機安裝需另行檢查。</p
        >
        <dl
          ><div v-for="source in sources" :key="source.name"
            ><dt>{{ source.name }}</dt
            ><dd
              ><time v-if="source.time" :datetime="source.time">{{
                environmentTime(source.time)
              }}</time
              ><span v-else>尚無檢查時間</span
              ><strong v-if="source.stale && source.time"> · 已過期</strong></dd
            ></div
          ></dl
        ></details
      ></div
    >
    <div
      v-show="tab === 'host'"
      id="system-panel-host"
      class="environment-columns"
      role="tabpanel"
      aria-labelledby="system-tab-host"
      tabindex="-1"
      ><section id="system-host" tabindex="-1" class="panel host-panel" aria-label="平台主機"
        ><div class="host-heading"
          ><h2><UiIcon name="system" :size="22" />平台主機</h2
          ><span class="chip" :class="{ warning: stale }">{{
            stale ? '快照已過期' : system ? '每 15 秒更新' : '等待資料'
          }}</span></div
        ><p class="host-source">資料來源：系統查詢與 nvidia-smi</p
        ><p v-if="error" role="alert" class="notice warning">{{ error }}</p
        ><dl v-if="system" class="environment-facts host-facts"
          ><div
            ><dt>主機名稱</dt><dd>{{ system.host }}</dd></div
          ><div
            ><dt>部署範圍</dt
            ><dd>{{ system.runtime_kind === 'container' ? '容器可見資源' : '原生平台' }}</dd></div
          ><div class="host-fact-wide host-os"
            ><dt>作業系統</dt
            ><dd class="host-os-display" :title="system.os"
              ><strong>{{ hostOs.name }}</strong
              ><span v-if="hostOs.version" class="host-os-version"
                ><span>版本</span><code>{{ hostOs.version }}</code></span
              ></dd
            ></div
          ><div
            ><dt>平台 Python</dt><dd>{{ system.python }}</dd></div
          ><div
            ><dt>可用記憶體</dt><dd>{{ gb(system.ram.free) }}</dd></div
          ><div class="host-fact-wide host-data-path"
            ><dt>資料目錄</dt
            ><dd class="host-path-display"
              ><UiIcon name="assets" :size="18" /><code>{{ system.disk.path }}</code></dd
            ></div
          ></dl
        ><p v-else class="muted host-empty">尚未取得主機資訊，請重新整理後再查看。</p
        ><section
          v-for="(gpu, index) in system?.gpus || []"
          :key="gpu.index"
          class="host-gpu"
          :aria-label="'GPU ' + gpu.index"
          ><div class="host-gpu-heading"
            ><span class="host-gpu-index">GPU {{ gpu.index }}</span
            ><h3>{{ gpu.name }}</h3></div
          ><dl class="host-gpu-facts"
            ><div
              ><dt>可用顯存</dt><dd>{{ gb(gpu.free) }}</dd></div
            ><div
              ><dt>驅動版本</dt><dd>{{ gpu.driver || '未知' }}</dd></div
            ></dl
          ><p v-if="index" class="host-gpu-usage"
            >已用 {{ gb(gpu.used) }} / {{ gb(gpu.total) }} ·
            {{ usedPercent(gpu) == null ? '未知' : Math.round(usedPercent(gpu)!) + '%' }}</p
          ></section
        ><p v-if="system && !system.gpus.length && !system.gpu_error" class="muted host-empty"
          >目前沒有可顯示的 GPU 資訊。</p
        ><p v-if="system?.gpu_error" class="notice warning">{{ system.gpu_error }}</p
        ><p class="footnote host-note"
          >此處 RAM 屬於平台主機，不代表引擎 RAM。{{
            system?.runtime_kind === 'container'
              ? '此處是容器可見的 OS、RAM、掛載磁碟與 GPU，並非 Windows 宿主機完整資訊。'
              : '多張 GPU 分別保留名稱、索引與驅動。'
          }}主機顯存／RAM 已用與總量集中於上方摘要。</p
        ></section
      ><EngineEnvironment
        id="system-engine"
        tabindex="-1"
        :hide-summary-versions="display.value.uiStyle === 'essential'"
        :engine="engine"
        :selected-url="selectedUrl"
        @settings="emit('settings')"
    /></div>
    <div
      v-show="tab === 'storage'"
      id="system-panel-storage"
      role="tabpanel"
      aria-labelledby="system-tab-storage"
      tabindex="-1"
      ><StorageOverview
        id="storage-overview"
        tabindex="-1"
        :refresh-key="system?.updated_at"
        @report="storage = $event"
        @state="storageState = $event"
      /><StorageCategories
        id="storage-categories"
        tabindex="-1"
        :visible="tab === 'storage'"
        :engine-url="selectedUrl"
        @report="categories = $event"
        @error="categoryError = $event"
      /><button id="storage-paths" class="secondary" @click="emit('paths')"
        >管理額外模型目錄</button
      ></div
    >
    <div
      v-show="tab === 'installation'"
      id="system-panel-installation"
      role="tabpanel"
      aria-labelledby="system-tab-installation"
      tabindex="-1"
      ><LocalEnvironmentCheck
        v-if="system?.runtime_kind !== 'container'"
        @status="
          (status, time) => {
            localStatus = status
            localTime = time
          }
        " /><article v-else class="panel"
        ><h2>本機 ComfyUI 安裝</h2
        ><p
          >容器無法檢查 Windows 的原生 Python 安裝；請在 Windows
          平台執行本機安裝檢查。選定引擎的回報仍獨立可用。</p
        ></article
      ><DeploymentStatus
    /></div>
  </div>
</template>
<style scoped>
.system-sources dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
  gap: 12px;
  margin: 16px 0;
}
.system-sources dl div {
  padding: 12px 16px;
  background: var(--soft);
  border-radius: 10px;
  font-size: 13px;
}
.system-sources dt {
  color: var(--ink2);
}
.system-sources dd {
  margin: 6px 0 0;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
</style>
