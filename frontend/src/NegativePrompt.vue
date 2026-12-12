<script setup lang="ts">
import UiIcon from './UiIcon.vue'
import { vFieldError } from './generationPreflight'
defineProps<{ inputId: string; error?: string }>()
const value = defineModel<string>({ required: true })
</script>

<template>
  <details class="studio-option">
    <summary>
      <UiIcon name="minus" :size="16" />負面提示詞
      <small>{{ value.trim() ? '已設定' : '未設定' }}</small>
    </summary>
    <label :for="inputId"
      >負面提示詞 <small>{{ value.length }} / 20000</small></label
    >
    <textarea
      v-field-error:negative_prompt="error"
      :id="inputId"
      v-model="value"
      maxlength="20000"
      rows="3"
      placeholder="描述希望避免的畫面特徵…"
    />
  </details>
</template>
