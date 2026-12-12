<script setup lang="ts">
import { useStudioPreferences } from './studioPreferences'
import UiIcon from './UiIcon.vue'
defineProps<{ library: 'artworks' | 'assets' }>()
const display = useStudioPreferences()
const options = [
  { id: 'masonry', icon: 'mosaic', label: '瀑布流' },
  { id: 'fixed', icon: 'grid', label: '固定' },
  { id: 'list', icon: 'list', label: '清單' },
] as const
</script>
<template>
  <div
    class="view-switch library-layout"
    role="group"
    :aria-label="library === 'artworks' ? '作品排版' : '素材排版'"
  >
    <button
      v-for="option in options"
      :key="option.id"
      type="button"
      class="secondary"
      :aria-pressed="display.value[library] === option.id"
      @click="display.set(library, option.id)"
    >
      <UiIcon :name="option.icon" :size="16" />{{ option.label }}
    </button>
  </div>
</template>
