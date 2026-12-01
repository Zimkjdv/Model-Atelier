<script setup lang="ts">
import { jobStatusLabels } from './generationNavigation'
import type { Job } from './jobEvents'

defineProps<{ job?: Job | null; waiting?: string }>()
</script>

<template>
  <div class="text-workbench-status" role="status">
    <span>
      {{ waiting || (job ? jobStatusLabels[job.status] || job.status : '尚無任務') }}
      <template v-if="job?.status === 'running' && job.progress?.percent != null">
        · {{ job.progress.percent }}%
      </template>
    </span>
    <slot />
  </div>
</template>

<style scoped>
.text-workbench-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  color: var(--text-muted);
  font-size: 0.84rem;
}
</style>
