<script setup lang="ts">
import { computed, onDeactivated, ref, watch } from 'vue'
import { generationDefaults } from './creationSettings'
import { vFieldError } from './generationPreflight'
import type { ReferenceAsset } from './referenceSettings'
import ImageInput from './ImageInput.vue'

const props = defineProps<{
  source?: ReferenceAsset
  width: number
  height: number
  bounds?: { min: number; max: number }
  error?: string
}>()
const denoise = defineModel<number>('denoise', { required: true })
const resize = defineModel<'fit' | 'stretch'>('resize', { required: true })
const dialog = ref<HTMLDialogElement>()
const editing = ref(false)
const pending = ref(resize.value)
const min = computed(() => Math.max(0, props.bounds?.min ?? 0))
const max = computed(() => Math.min(1, props.bounds?.max ?? 1))
const percent = (value: number) => Number((value * 100).toPrecision(15))
const baseline = computed(() =>
  Math.min(max.value, Math.max(min.value, generationDefaults.denoise)),
)
function update(event: Event) {
  const value = (event.target as HTMLInputElement).valueAsNumber
  denoise.value = value / 100
}
function open() {
  editing.value = true
  pending.value = resize.value
  dialog.value?.showModal()
}
function close() {
  dialog.value?.close()
  editing.value = false
}
function apply() {
  resize.value = pending.value
  close()
}
onDeactivated(close)
watch([() => props.source?.id, () => props.width, () => props.height, resize], close)
</script>
<template>
  <div class="repaint-controls">
    <div class="strength-header">
      <label for="repaint-percent">重繪強度</label>
      <button
        type="button"
        class="text-button"
        aria-label="還原重繪強度"
        :title="'還原為 ' + percent(baseline) + '%'"
        @click="denoise = baseline"
        >還原</button
      >
      <input
        id="repaint-percent"
        v-field-error:denoise="error"
        type="number"
        :value="Number.isFinite(denoise) ? percent(denoise) : ''"
        :min="percent(min)"
        :max="percent(max)"
        step="any"
        required
        @input="update"
      />
      <span>%</span>
    </div>
    <input
      aria-label="重繪強度滑桿"
      type="range"
      :min="percent(min)"
      :max="percent(max)"
      step="any"
      :value="percent(denoise)"
      @input="update"
    />
    <button type="button" class="secondary resize-trigger" aria-haspopup="dialog" @click="open"
      >圖片重繪設定<small
        >{{ resize === 'fit' ? '等比補白' : '拉伸' }} · {{ width }} × {{ height }} ›</small
      ></button
    >
  </div>
  <dialog
    ref="dialog"
    class="studio-dialog repaint-dialog"
    aria-label="圖片重繪設定"
    @cancel.prevent="close"
  >
    <h2>圖片重繪設定</h2>
    <ImageInput
      v-if="editing"
      part="preview"
      :model-value="source?.id ?? null"
      :assets="source ? [source] : []"
      :width="width"
      :height="height"
      :denoise="denoise"
      v-model:resize="pending"
    />
    <footer
      ><button type="button" class="secondary" @click="close">取消</button
      ><button type="button" class="primary" @click="apply">套用設定</button></footer
    >
  </dialog>
</template>
<style scoped>
.repaint-controls {
  margin-bottom: 16px;
}
.strength-header {
  display: grid;
  align-items: center;
  gap: 6px;
  grid-template-columns: 1fr auto 88px auto;
  font-size: 13px;
}
#app .atelier-shell .strength-header :is(input, label) {
  margin: 0;
  min-height: 0;
}
#app .atelier-shell .strength-header input {
  padding: 6px 8px;
  text-align: right;
}
.strength-header :deep(.field-error) {
  grid-row: 2;
  grid-column: 1/-1;
}
#app .atelier-shell .repaint-controls input[type='range'] {
  padding: 0;
  min-height: 22px;
  width: 100%;
  margin: 4px 0 8px;
  accent-color: var(--accent);
  cursor: pointer;
}
#app .atelier-shell .resize-trigger {
  width: 100%;
  justify-content: space-between;
  font-size: 13px;
}
small {
  color: var(--ink2);
}
.repaint-dialog {
  width: min(470px, 94vw);
  max-height: 90dvh;
  overflow: auto;
}
h2 {
  margin: 0;
  font-size: 18px;
}
footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
}
</style>
