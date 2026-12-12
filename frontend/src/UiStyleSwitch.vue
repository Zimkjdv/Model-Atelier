<script setup lang="ts">
import { useStudioPreferences } from './studioPreferences'
import UiIcon from './UiIcon.vue'

defineProps<{ compact?: boolean }>()
const display = useStudioPreferences()
const styles = [
  { id: 'essential', label: '簡潔', icon: 'layers' },
  { id: 'advanced', label: '完整', icon: 'sliders' },
] as const
</script>

<template>
  <div class="ui-style-switch" role="group" aria-label="介面風格">
    <button
      v-for="style in styles"
      :key="style.id"
      type="button"
      :aria-label="style.label + '模式'"
      :aria-pressed="display.value.uiStyle === style.id"
      @click="display.set('uiStyle', style.id)"
    >
      <UiIcon v-if="compact" :name="style.icon" :size="15" />
      {{ style.label }}{{ compact ? '' : '模式' }}
    </button>
  </div>
</template>
