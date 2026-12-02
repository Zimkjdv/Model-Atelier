<script setup lang="ts">
import { simpleExampleFor } from './simpleExamples'
import { computed, ref } from 'vue'
import type { SimpleTemplateId } from './simpleCreation'
import SimpleExampleImage from './SimpleExampleImage.vue'

const props = defineProps<{ id: SimpleTemplateId; version: number; modified: boolean }>()
const example = computed(() => simpleExampleFor(props.id, props.version))
const open = ref(false)

function onToggle(event: Event) {
  open.value = (event.currentTarget as HTMLDetailsElement).open
}
</script>
<template>
  <details v-if="example" class="simple-example" @toggle="onToggle">
    <summary>真實範例、完整配方與觀察</summary>
    <figure>
      <a
        :href="example.image"
        target="_blank"
        rel="noopener"
        :aria-label="'開啟 ' + id + ' 範例原圖'"
      >
        <SimpleExampleImage v-if="open" :src="example.image" :alt="id + ' 原配方實際生成成果'" />
      </a>
      <figcaption
        >原配方 v{{ example.template_version }} · 固定 Seed
        {{ example.seed || '9007199254740993' }}</figcaption
      >
    </figure>
    <p>{{ example.environment }}</p>
    <ul
      ><li v-for="note in example.observations" :key="note">{{ note }}</li></ul
    >
    <p v-if="modified" role="status">目前設定已修改；此範例只對應原配方。</p>
    <p class="footnote"
      >這是固定環境的一張成果，不保證目前環境、其他 Seed
      或題材有相同結果，也不代表指定角色或作者畫風通過。</p
    >
    <a :href="example.download" :download="id + '-example-v' + version + '.json'"
      >下載完整配方與實測紀錄（JSON）</a
    >
    <p class="footnote"
      >紀錄保留精確 Seed、原
      workflow、元件雜湊、版本及逐圖觀察；請用目前配方按鈕載入，不將此紀錄當成一般設定交換檔匯入。</p
    >
  </details>
</template>
<style scoped>
.simple-example {
  margin: 18px 0;
  overflow-wrap: anywhere;
}
figure {
  margin: 16px 0;
}
figcaption {
  font-size: 12px;
  color: var(--ink2);
}
</style>
