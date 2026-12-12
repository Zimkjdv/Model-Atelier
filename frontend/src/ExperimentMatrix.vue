<script setup lang="ts">
import { computed } from 'vue'
import type { ComparisonPlan } from './experimentSettings'
import { useStudioPreferences } from './studioPreferences'
const props = defineProps<{ plan: ComparisonPlan }>()
const display = useStudioPreferences()
const labels: Record<string, string> = {
  checkpoint: '模型',
  seed: 'Seed',
  steps: 'Steps',
  cfg: 'CFG',
  sampler_name: 'Sampler',
  scheduler: 'Scheduler',
  denoise: 'Denoise',
  prompt: '正向提示詞',
  negative_prompt: '負面提示詞',
  lora_strength_model: 'LoRA 模型強度',
  lora_strength_clip: 'LoRA CLIP 強度',
}
const axis = computed(() => labels[props.plan.axis] || props.plan.axis)
const fixed = computed(() => {
  const { variants, axis } = props.plan
  const first = variants[0].settings
  return (['checkpoint', 'seed', 'steps', 'cfg', 'sampler_name', 'scheduler', 'denoise'] as const)
    .filter((key) => key !== axis && variants.every((v) => v.settings[key] === first[key]))
    .map((key) => labels[key] + ' ' + first[key])
})
</script>
<template>
  <section class="panel comparison-summary" aria-label="目前比較方案">
    <h2>{{ plan.title }}</h2>
    <div class="comparison-chips"
      ><span>變因 · {{ axis }} {{ plan.target_lora }}</span
      ><span>{{ plan.variants.length }} 組</span
      ><span>{{ plan.baseline.width }} × {{ plan.baseline.height }}</span
      ><span v-for="value in fixed" :key="value">固定 {{ value }}</span></div
    >
    <details :open="display.value.uiStyle === 'advanced'">
      <summary>固定條件與參數矩陣</summary>
      <p>{{ plan.workflow_id }} · {{ plan.baseline.engine_url }} · 每組 1 張</p>
      <p v-if="plan.baseline.image_asset_id"
        >來源素材 {{ plan.baseline.image_asset_id }} ·
        {{ plan.baseline.reference_resize === 'fit' ? '等比補白' : '拉伸' }}</p
      >
      <div class="matrix-scroll" role="region" tabindex="0" aria-label="參數矩陣">
        <table>
          <thead
            ><tr
              ><th>組別／案例</th><th>變因 · {{ axis }}</th
              ><th>模型</th><th>Seed</th><th>Steps / CFG / Denoise</th><th>取樣器／排程器</th></tr
            ></thead
          >
          <tbody
            ><tr v-for="v in plan.variants" :key="v.id">
              <th scope="row">{{ v.id }}<br />{{ v.case_id }}</th>
              <td>{{ v.value === '' ? '（空字串）' : v.value }}</td
              ><td>{{ v.settings.checkpoint }}</td
              ><td>{{ v.settings.seed }}</td
              ><td>{{ v.settings.steps }} / {{ v.settings.cfg }} / {{ v.settings.denoise }}</td
              ><td>{{ v.settings.sampler_name }} / {{ v.settings.scheduler }}</td>
            </tr></tbody
          >
        </table></div
      >
      <details v-for="v in plan.variants" :key="v.id"
        ><summary>{{ v.id }} · 提示詞與 LoRA</summary> <p>正向提示詞　{{ v.settings.prompt }}</p
        ><p>負面提示詞　{{ v.settings.negative_prompt || '（空字串）' }}</p>
        <p v-if="!v.settings.loras.length">未使用 LoRA</p>
        <p v-for="(l, i) in v.settings.loras" :key="i"
          >{{ i + 1 }} · {{ l.name }} {{ l.enabled ? '啟用' : '停用' }} · MODEL
          {{ l.strength_model }} / CLIP {{ l.strength_clip }}</p
        >
      </details>
    </details>
  </section>
</template>
<style scoped>
.comparison-summary {
  min-width: 0;
  overflow-wrap: anywhere;
}
details {
  margin-top: 14px;
  font-size: 13px;
}
summary {
  cursor: pointer;
  color: var(--ink);
}
p {
  white-space: pre-wrap;
  color: var(--ink2);
}
.matrix-scroll {
  overflow: auto;
}
table {
  border-collapse: collapse;
  table-layout: fixed;
  width: 100%;
  min-width: 800px;
}
td,
th {
  padding: 10px;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid var(--line);
  white-space: pre-wrap;
}
td:first-of-type {
  background: var(--asoft);
  font-weight: 600;
}
</style>
