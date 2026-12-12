<script setup lang="ts">
import { useStudioPreferences } from './studioPreferences'
import UiIcon from './UiIcon.vue'
import { nextTick, ref } from 'vue'
import TrainingDatasets from './TrainingDatasets.vue'
import TrainingControl from './TrainingControl.vue'
const emit = defineEmits<{ dirty: [value: boolean]; experiments: [] }>()
const stage = ref(0)
const display = useStudioPreferences()
const bundleId = ref('')
const guidance = [
  '逐張核對圖片、標註和來源，保存後才更新審查進度。',
  '核對已保存的修訂與缺項，匯出時只包含訓練候選。',
  '選定資料包和參數，準備完成後再決定是否開始。',
  '查看執行進度與日誌，完成後可驗證產物或開啟報告。',
]
function prepareBundle(id: string) {
  bundleId.value = id
  selectStage(2)
}
const control = ref<{ openHistory: () => Promise<void> } | null>(null)
const stages = ['審查資料', '匯出資料包', '準備訓練', '執行與產物']
const subtitles = ['補齊描述與來源', '建立固定版本', '凍結設定', '追蹤結果']
const tab = ref('datasets'),
  dirty = ref(false)
function changed(value: boolean) {
  dirty.value = value
  emit('dirty', value)
}
function selectStage(index: number) {
  const value = index < 2 ? 'datasets' : 'control'
  if (value === tab.value) {
    stage.value = index
    return
  }
  if (dirty.value && !window.confirm('訓練工作區尚有未保存內容或正在處理，確定切換？')) return
  if (index < 2) bundleId.value = ''
  stage.value = index
  tab.value = value
}
async function openHistory() {
  selectStage(3)
  if (stage.value !== 3) return
  await nextTick()
  await control.value?.openHistory()
}
</script>
<template>
  <div class="page-intro"
    ><div
      ><h2><UiIcon name="training" :size="25" class="page-mark" />訓練流程</h2
      ><p v-if="display.value.uiStyle === 'essential'"
        >第 {{ stage + 1 }} / 4 步 · {{ guidance[stage] }}</p
      ><p v-else>核對資料修訂、訓練參數、執行紀錄與產物來源。</p></div
    ><button class="secondary" @click="openHistory"
      ><UiIcon name="history" :size="17" />查看歷史報告</button
    ></div
  ><div class="training-tabs" role="group" aria-label="訓練階段"
    ><button
      v-for="(label, index) in stages"
      :key="label"
      type="button"
      :aria-pressed="stage === index"
      :aria-label="index + 1 + ' ' + label + ' ' + subtitles[index]"
      @click="selectStage(index)"
      ><span class="step-number">{{ index + 1 }}</span
      ><span
        >{{ label }}<small>{{ subtitles[index] }}</small></span
      ></button
    ></div
  ><TrainingDatasets
    v-if="tab === 'datasets'"
    :stage="stage"
    @dirty="changed"
    @review="selectStage(0)"
    @prepare="prepareBundle"
  /><TrainingControl
    ref="control"
    :initial-export="bundleId"
    v-else
    :stage="stage"
    @dirty="changed"
    @experiments="emit('experiments')"
  />
</template>
<style scoped>
.training-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 20px;
}
.training-tabs button[aria-pressed='true'] {
  outline: 2px solid var(--accent);
}
</style>
