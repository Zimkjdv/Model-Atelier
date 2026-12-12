<script setup lang="ts">
import type { Job } from './jobEvents'
import { jobStatusLabels } from './generationNavigation'
defineProps<{ latest?: Job; shown?: Job | null; pending: boolean }>()
</script>

<template>
  <small
    v-if="pending || (latest && latest.status !== 'completed')"
    class="result-status"
    role="status"
  >
    <template v-if="shown?.status === 'completed'">預覽 {{ shown.id.slice(0, 8) }} · </template>
    <template v-if="pending">提交待確認</template>
    <template v-else-if="latest"
      >最新任務 {{ latest.id.slice(0, 8) }} {{ jobStatusLabels[latest.status] || latest.status
      }}<template v-if="latest.status === 'running' && latest.progress?.percent != null">
        {{ ' ' + latest.progress.percent }}%</template
      ></template
    >
  </small>
</template>
<style scoped>
.result-status {
  color: var(--ink2);
  font-size: 12px;
  font-weight: 500;
  overflow-wrap: anywhere;
}
</style>
