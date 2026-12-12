<script setup lang="ts" generic="T extends { id: string; title: string; revision: number }">
const props = defineProps<{
  records: T[]
  locked: boolean
  canSave: boolean
  workflow?: (record: T) => string
}>()
const emit = defineEmits<{ save: [copy: boolean]; load: [record: T] }>()
function load(select: HTMLSelectElement) {
  const record = props.records.find((item) => item.id === select.value)
  select.value = ''
  if (record) emit('load', record)
}
</script>

<template>
  <div class="draft-shortcuts">
    <slot />
    <button
      class="secondary"
      type="button"
      :disabled="locked || !canSave"
      @click="emit('save', false)"
      >保存目前草稿</button
    >
    <button
      class="secondary"
      type="button"
      :disabled="locked || !canSave"
      @click="emit('save', true)"
      >另存副本</button
    >
    <label
      >載入草稿<select
        :disabled="locked || !records.length"
        @change="load($event.target as HTMLSelectElement)"
      >
        <option value="">選擇已保存草稿</option>
        <option v-for="row in records" :key="row.id" :value="row.id"
          >{{ row.title }} · {{ workflow ? workflow(row) + ' · ' : '' }}修訂
          {{ row.revision }}</option
        >
      </select></label
    >
  </div>
</template>
