<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { Job } from './jobEvents'

const props = defineProps<{ job: Job; busy: boolean }>()
const emit = defineEmits<{ cancel: []; stop: [] }>()
const confirming = ref(false)
const trigger = ref<HTMLButtonElement>()
const keep = ref<HTMLButtonElement>()

async function toggleConfirmation(show: boolean) {
  confirming.value = show
  await nextTick()
  const target = show ? keep : trigger
  target.value?.focus()
}

// A live transition from queued to running must never transfer the confirmation.
watch([() => props.job.id, () => props.job.status], () => {
  confirming.value = false
})
function confirmAction() {
  if (!confirming.value || props.busy) return
  confirming.value = false
  if (props.job.status === 'queued') emit('cancel')
  else if (props.job.status === 'running') emit('stop')
}
</script>
<template>
  <template v-if="job.status === 'queued' || job.status === 'running'">
    <button
      v-if="!confirming"
      ref="trigger"
      type="button"
      class="secondary"
      :disabled="busy"
      @click="toggleConfirmation(true)"
    >
      {{ job.status === 'queued' ? '取消排隊' : '停止此任務' }}
    </button>
    <div v-else class="notice" :class="{ warning: job.status === 'running' }">
      <p v-if="job.status === 'queued'"
        >只移除這個任務的排隊項目。若它已開始執行，平台會保留任務並提示最新狀態。</p
      >
      <p v-else
        >只停止這個任務。需原引擎具備已驗證的指定任務停止能力。若已完成會保留結果，停止請求仍需歷史確認。</p
      >
      <div class="confirmation-actions"
        ><button
          ref="keep"
          type="button"
          class="secondary"
          :disabled="busy"
          @click="toggleConfirmation(false)"
        >
          {{ job.status === 'queued' ? '保留任務' : '繼續生成' }}
        </button>
        <button type="button" class="secondary" :disabled="busy" @click="confirmAction">
          {{ job.status === 'queued' ? '確認取消此任務' : '確認停止此任務' }}
        </button>
      </div>
    </div>
  </template>
  <button
    v-else-if="['cancelling', 'cancel_unknown'].includes(job.status)"
    type="button"
    class="secondary"
    :disabled="busy"
    @click="emit('cancel')"
    >確認取消結果</button
  >
  <button
    v-else-if="['stopping', 'stop_unknown'].includes(job.status)"
    type="button"
    class="secondary"
    :disabled="busy"
    @click="emit('stop')"
    >確認停止結果</button
  >
</template>
<style scoped>
.confirmation-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
