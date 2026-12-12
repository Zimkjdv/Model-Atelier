<script setup lang="ts">
import { nextTick, onActivated, onDeactivated, ref, watch } from 'vue'
import type { Job } from './jobEvents'
import { recentPreviews } from './recentPreviews'
import { useResultStage } from './resultStage'
import UiIcon from './UiIcon.vue'

const props = defineProps<{ jobs: Job[]; activeId?: string; collapsed?: boolean }>()
const { selection, entries, populate, select } = useResultStage()
const strip = ref<HTMLElement>()
const failed = ref(new Set<string>())
let active = true
function refresh() {
  if (active) populate(props.jobs, props.activeId)
}
watch(() => props.jobs, refresh, { immediate: true })
onDeactivated(() => {
  active = false
})
onActivated(() => {
  if (!active) {
    active = true
    failed.value.clear()
    refresh()
  }
})
function selected(id: string, index: number) {
  return props.activeId === id && (selection.value.id === id ? selection.value.index : 0) === index
}
watch([() => props.activeId, () => props.collapsed, selection, entries], async () => {
  await nextTick()
  const area = strip.value
  const button = area?.querySelector('button[aria-pressed="true"]')
  if (!area || !button) return
  const tile = button.getBoundingClientRect(),
    view = area.getBoundingClientRect()
  if (tile.left < view.left || tile.right > view.right)
    area.scrollLeft += tile.left + tile.width / 2 - view.left - view.width / 2
})
</script>
<template>
  <!-- Keep the stage populated for keyboard and arrow navigation when the strip is folded. -->
  <div v-if="!collapsed" ref="strip" class="recent-results" role="group" aria-label="近期生成">
    <button
      v-for="{ job, index, output } in entries"
      :key="job.id + ':' + index"
      type="button"
      :title="
        [job.checkpoint, output?.filename, new Date(job.created_at).toLocaleString(), job.id]
          .filter(Boolean)
          .join(' · ')
      "
      :aria-label="'預覽任務 ' + job.id + ' · 第 ' + (index + 1) + ' 張'"
      :aria-pressed="selected(job.id, index)"
      @click="select(job.id, index)"
    >
      <img
        v-if="output?.artwork_id && output.thumbnail_available && !failed.has(output.artwork_id)"
        :src="'/api/artworks/' + output.artwork_id + '/image?thumbnail=true'"
        alt=""
        loading="lazy"
        @error="failed.add(output.artwork_id)"
      />
      <img
        v-else-if="recentPreviews.has(job.id + ':' + index)"
        :src="recentPreviews.get(job.id + ':' + index)"
        alt=""
      />
      <template v-else
        ><UiIcon name="gallery" :size="18" /><span
          >{{ job.id.slice(0, 8) }} · {{ index + 1 }}</span
        ></template
      >
    </button>
  </div>
</template>
