<script setup lang="ts">
import { inject, onDeactivated, ref } from 'vue'
import { studioNavigation } from './studioNavigation'
import { useStudioPreferences } from './studioPreferences'
import UiIcon from './UiIcon.vue'

defineProps<{ embedded?: boolean; model?: string; detail?: string }>()
const emit = defineEmits<{ leave: [] }>()
const display = useStudioPreferences()
const navigation = inject(studioNavigation)!
const current = navigation.architecture
const choices = [
  { id: 'checkpoint', label: 'Checkpoint／SDXL', hint: '支援全部五種創作流程' },
  { id: 'flux', label: 'FLUX.1 [schnell]', hint: '文字、PVC LoRA 或 VAE 重繪' },
  { id: 'krea2', label: 'Krea 2 Turbo', hint: '僅文字創作，取樣固定' },
] as const
const dialog = ref<HTMLDialogElement>()
function close() {
  if (dialog.value instanceof HTMLDialogElement) dialog.value.close()
  emit('leave')
}
onDeactivated(close)
</script>
<template>
  <template v-if="display.value.uiStyle === 'essential'">
    <button
      v-if="!embedded"
      type="button"
      class="secondary studio-model-card"
      aria-haspopup="dialog"
      @click="dialog?.showModal()"
    >
      <UiIcon name="models" />
      <span
        >{{ model }}<small>{{ detail }}</small></span
      ><UiIcon name="arrow" :size="16" />
    </button>
    <component
      :is="embedded ? 'section' : 'dialog'"
      ref="dialog"
      class="architecture-picker studio-dialog"
      aria-label="選擇模型架構"
    >
      <header
        ><strong>模型執行架構</strong
        ><button v-if="!embedded" type="button" class="secondary" @click="close"
          >取消</button
        ></header
      >
      <div role="group" aria-label="模型執行架構">
        <button
          v-for="item in choices"
          :key="item.id"
          type="button"
          class="secondary"
          :aria-pressed="item.id === current"
          :aria-label="item.label"
          :disabled="item.id === current"
          @click="navigation.switchTo(item.id) && close()"
        >
          {{ item.label }}<small>{{ item.hint }}</small>
          <span>{{
            item.id === current ? '使用中' : '前往' + navigation.destination(item.id) + ' →'
          }}</span>
        </button>
      </div>
      <p class="footnote">切換架構會開啟該架構上次的表單，保留目前輸入。</p>
      <slot />
    </component>
  </template>
</template>
<style scoped>
dialog.architecture-picker {
  width: min(640px, 94vw);
  max-height: 90dvh;
  overflow: auto;
}
#app .architecture-picker header {
  padding: 0;
  border: 0;
  height: auto;
  color: var(--ink);
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
[role='group'] {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
  gap: 6px;
}
#app .architecture-picker [role='group'] button {
  display: flex;
  flex-direction: column;
  gap: 5px;
  align-items: flex-start;
  text-align: left;
  white-space: normal;
  padding: 10px;
  font-size: 13px;
}
#app .architecture-picker button[aria-pressed='true'] {
  opacity: 1;
  background: var(--asoft);
  border-color: var(--accent);
  color: var(--accent);
}
small {
  font-size: 12px;
  color: var(--ink2);
  font-weight: 400;
}
[role='group'] span {
  margin-top: auto;
  font-size: 12px;
  color: var(--accent);
}
p {
  margin: 8px 0 0;
}
</style>
