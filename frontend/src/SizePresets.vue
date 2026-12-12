<script setup lang="ts">
import { useStudioPreferences } from './studioPreferences'
import { computed } from 'vue'
import { outputPresets } from './outputPresets'
import { revealField } from './generationPreflight'
function customize(event: MouseEvent) {
  revealField(
    (event.currentTarget as HTMLElement)
      .closest('form')
      ?.querySelector<HTMLElement>('[data-preflight-field="width"]'),
  )
}
const props = defineProps<{ width: number; height: number; family?: string; disabled?: boolean }>()
const emit = defineEmits<{ select: [width: number, height: number] }>()
const sizes = computed(() => {
  const presets = outputPresets(props.family || 'sdxl')
  return presets.length ? presets : outputPresets('sdxl')
})
const labels = ['1:1', '3:4', '4:3', '16:9']
const display = useStudioPreferences()
const compact = computed(() => display.value.uiStyle === 'essential')
const preset = computed(() =>
  sizes.value.findIndex(([w, h]) => props.width === w && props.height === h),
)
</script>
<template>
  <p class="size-presets-label"
    >輸出尺寸<small v-if="compact">{{ width }} × {{ height }} 像素</small></p
  ><div class="size-presets" role="group" aria-label="輸出尺寸比例"
    ><button
      v-for="(size, i) in sizes"
      :key="labels[i]"
      type="button"
      :disabled="disabled"
      :title="size[0] + ' × ' + size[1] + ' 像素'"
      :aria-pressed="width === size[0] && height === size[1]"
      @click="emit('select', size[0]!, size[1]!)"
      ><i aria-hidden="true" :style="{ aspectRatio: labels[i]!.replace(':', ' / ') }"></i
      >{{ labels[i] }}</button
    ></div
  ><p class="size-summary"
    ><span
      ><template v-if="!compact">{{ width }} × {{ height }} 像素 · </template>
      {{ ((width * height) / 1000000).toFixed(2) }} MP ·
      {{ preset === -1 ? '自訂' : labels[preset] }}</span
    ><button type="button" class="text-button" :disabled="disabled" @click="customize"
      >自訂尺寸</button
    ></p
  >
</template>
<style scoped>
.size-presets-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.size-presets-label small {
  font-size: 12px;
  color: var(--ink2);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}
</style>
