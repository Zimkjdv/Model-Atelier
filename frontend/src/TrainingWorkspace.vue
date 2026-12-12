<script setup lang="ts">
import UiIcon from './UiIcon.vue'
import { nextTick, ref } from 'vue'
import TrainingDatasets from './TrainingDatasets.vue'
import TrainingControl from './TrainingControl.vue'
const emit = defineEmits<{ dirty: [value: boolean]; experiments: [] }>()
const stage = ref(0)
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
      ><p>從資料品質開始，每個階段都清楚說明下一步。</p></div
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
  /><TrainingControl
    ref="control"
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
