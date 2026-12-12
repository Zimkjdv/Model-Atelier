<script setup lang="ts">
import UiIcon from './UiIcon.vue'
import { computed, onActivated, onDeactivated, ref } from 'vue'
import { useStudioPreferences } from './studioPreferences'
import { revealField } from './generationPreflight'

const props = defineProps<{
  scope: string
  locked: boolean
  inactive?: boolean
  draftLabel?: string
}>()
const emit = defineEmits<{ reset: [] }>()
const display = useStudioPreferences()
const compact = computed(() => display.value.uiStyle === 'essential')
const active = ref(true)
const dialog = ref<HTMLDialogElement>()
const draftTitle = computed(() => props.draftLabel || '草稿與設定交換')
onActivated(() => {
  active.value = true
})
onDeactivated(() => {
  active.value = false
  dialog.value?.close()
})
function reveal(kind: 'tools' | 'validation') {
  const root = dialog.value?.closest('.studio-fields-scroll, .krea-settings-scroll')
  const target = root?.querySelector<HTMLDetailsElement>(
    kind === 'tools' ? '.studio-tools, .krea-drafts' : '.studio-validation',
  )
  if (!target) return
  target.open = true
  revealField(target.querySelector('summary'))
}
function reset() {
  if (props.locked) return
  dialog.value?.close()
  emit('reset')
}
</script>

<template>
  <!-- Switching styles recreates the navigation target. Remount the teleport with it. -->
  <Teleport
    :key="display.value.uiStyle"
    v-if="active && !inactive"
    to="#workflow-tools"
    :disabled="!compact"
  >
    <div class="studio-utility-bar" role="group" aria-label="創作輔助工具">
      <button
        type="button"
        class="secondary"
        :title="draftTitle"
        :aria-label="draftTitle"
        @click="reveal('tools')"
      >
        <UiIcon name="assets" :size="16" /><span v-if="!compact">{{ draftTitle }}</span>
      </button>
      <button
        type="button"
        class="secondary"
        title="相容性與實測"
        aria-label="相容性與實測"
        @click="reveal('validation')"
      >
        <UiIcon name="verified" :size="17" /><span v-if="!compact">相容性與實測</span>
      </button>
      <button
        v-if="compact"
        type="button"
        class="secondary"
        title="還原設定"
        aria-label="還原設定"
        aria-haspopup="dialog"
        :disabled="locked"
        @click="dialog?.showModal()"
      >
        <UiIcon name="refresh" :size="16" />
      </button>
    </div>
  </Teleport>
  <dialog ref="dialog" aria-label="還原目前流程設定" class="reset-settings studio-dialog">
    <h2>還原目前流程設定？</h2>
    <p>將重設{{ scope }}。未保存的變更會遺失。</p>
    <p>其他流程、已保存草稿、素材、成圖、歷史與執行中的任務會保留。</p>
    <footer>
      <button type="button" class="secondary" autofocus @click="dialog?.close()">取消</button>
      <button type="button" class="primary" :disabled="locked" @click="reset">確認還原</button>
    </footer>
  </dialog>
</template>
<style scoped>
.reset-settings {
  width: min(430px, 92vw);
  max-height: 90dvh;
  overflow: auto;
}
.reset-settings h2 {
  margin-top: 0;
  font-size: 18px;
}
.reset-settings footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
#app #workflow-tools .studio-utility-bar {
  display: flex;
  gap: 4px;
  margin: 0;
}
#app #workflow-tools .studio-utility-bar button {
  padding: 0;
  width: 34px;
  min-height: 36px;
}
</style>
