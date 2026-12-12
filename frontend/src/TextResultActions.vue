<script setup lang="ts">
defineProps<{
  size: { width: number; height: number } | null
  seed?: string | null
  saved: boolean
  busy: boolean
  reuseDisabled?: boolean
}>()
const emit = defineEmits<{ reuse: []; save: []; gallery: [] }>()
</script>

<template>
  <footer class="text-result-actions">
    <div class="text-result-data">
      <span v-if="size">{{ size.width }} × {{ size.height }}</span>
      <span v-if="seed != null"
        >Seed <strong>{{ seed }}</strong></span
      >
    </div>
    <div class="text-result-buttons">
      <button type="button" class="secondary" :disabled="reuseDisabled" @click="emit('reuse')"
        >沿用這張的設定</button
      >
      <button v-if="saved" type="button" class="secondary" @click="emit('gallery')"
        >開啟作品庫</button
      >
      <button v-else type="button" class="secondary" :disabled="busy" @click="emit('save')"
        >匯入作品庫</button
      >
    </div>
  </footer>
</template>

<style scoped>
.text-result-actions,
.text-result-data,
.text-result-buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}
.text-result-actions {
  justify-content: space-between;
  border-top: 1px solid var(--line);
  padding: 0.75rem 1rem;
}
.text-result-data {
  color: var(--text-muted);
  font-size: 0.84rem;
}
.text-result-data strong {
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}
</style>
