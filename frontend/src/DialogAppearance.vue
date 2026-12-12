<script setup lang="ts">
import UiStyleSwitch from './UiStyleSwitch.vue'
import UiIcon from './UiIcon.vue'
import { useStudioPreferences } from './studioPreferences'
const display = useStudioPreferences()
</script>
<template>
  <div class="dialog-appearance">
    <UiStyleSwitch compact />
    <button
      type="button"
      class="secondary"
      :aria-label="display.value.theme === 'dark' ? '切換至淺色' : '切換至深色'"
      :title="display.value.theme === 'dark' ? '切換至淺色' : '切換至深色'"
      @click="display.set('theme', display.value.theme === 'dark' ? 'light' : 'dark')"
    >
      <UiIcon :name="display.value.theme === 'dark' ? 'sun' : 'moon'" :size="16" />
    </button>
  </div>
</template>
<style scoped>
.dialog-appearance {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
#app .atelier-shell .dialog-appearance > button {
  padding: 6px;
  min-width: 32px;
  min-height: 32px;
  display: grid;
  place-items: center;
}
</style>
