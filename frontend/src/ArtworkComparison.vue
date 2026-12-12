<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ratingLabels, type ComparisonArtwork } from './artworkComparison'
const props = defineProps<{ items: ComparisonArtwork[]; quick?: boolean }>()
const emit = defineEmits<{ remove: [id: string]; inspect: [item: ComparisonArtwork]; clear: [] }>()
const missing = ref<string[]>([])
watch(
  () => props.items,
  () => {
    missing.value = []
  },
)
const display = (v: unknown) =>
  v === null || v === undefined || v === ''
    ? '未知／未設定'
    : typeof v === 'string'
      ? v
      : JSON.stringify(v)
const fields = computed(() => {
  const values = [
    ['流程', (v: ComparisonArtwork) => v.workflow_id || null],
    ['原引擎', (v: ComparisonArtwork) => v.engine_url],
    ['模型', (v: ComparisonArtwork) => v.checkpoint],
    ['提交時版本', (v: ComparisonArtwork) => v.model_version],
    [
      '輸出尺寸',
      (v: ComparisonArtwork) => (v.width && v.height ? `${v.width} × ${v.height}` : null),
    ],
    [
      '有序 LoRA／強度',
      (v: ComparisonArtwork) =>
        v.lora_metadata
          ?.map(
            (l) => `${l.name} (${l.version}) model ${l.strength_model} / CLIP ${l.strength_clip}`,
          )
          .join('\n') || (v.lora_metadata ? '無' : null),
    ],
    ...Object.entries({
      seed: 'Seed',
      steps: 'Steps',
      cfg: 'CFG',
      sampler: 'Sampler',
      scheduler: 'Scheduler',
      denoise: 'Denoise',
      prompt: '畫面描述',
      negative_prompt: '負面提示詞',
    }).map(([key, label]) => [
      label,
      (v: ComparisonArtwork) => v.parameters?.[key as keyof ComparisonArtwork['parameters']],
    ]),
  ] as [string, (v: ComparisonArtwork) => unknown][]
  if (props.quick) {
    values.unshift(
      [
        '比較組別',
        (v) =>
          v.experiment_context
            ? [
                v.experiment_context.plan_title,
                v.experiment_context.variant_id,
                v.experiment_context.case_id,
              ].join(' · ')
            : null,
      ],
      [
        '方案變因',
        (v) => {
          const source = v.experiment_context
          if (!source?.axis || source.value == null) return null
          return (
            [source.axis, source.target_lora].filter(Boolean).join(' · ') +
            ' = ' +
            (source.value === '' ? '（空字串）' : source.value)
          )
        },
      ],
    )
  }
  return values.map(([label, get]) => {
    const raw = props.items.map(get)
    const entries = raw.map(display)
    const known = raw.map(
      (value) => value != null && value !== '' && value !== '未知' && value !== 'unknown',
    )
    const distinct = new Set(entries.filter((_, index) => known[index]))
    return {
      label,
      entries,
      known,
      differs: distinct.size > 1,
    }
  })
})
const differences = computed(() =>
  fields.value.filter((field) => field.differs).map((field) => field.label),
)
const title = (item: ComparisonArtwork, i: number) =>
  props.quick ? (i === 0 ? 'A · ' : 'B · ') + item.title : item.title
</script>
<template>
  <section
    v-if="items.length"
    class="panel comparison"
    :class="{ quick }"
    aria-label="作品並排比較"
  >
    <div class="comparison-heading"
      ><h2 v-if="quick">作品 A 與 B</h2><h2 v-else>作品比較 · {{ items.length }} / 4</h2
      ><button class="secondary" @click="emit('clear')">清空比較選擇</button></div
    >
    <p v-if="items.length >= 2" class="footnote difference-summary"
      >差異摘要 · {{ differences.join('、') || '沒有可確認的差異' }}。未知欄位不列入差異。</p
    >
    <p v-if="!quick" id="artwork-comparison-help" class="footnote"
      >原圖等高完整顯示；不同輸出尺寸不代表相同 latent
      尺寸。可跨模型比較，結果是人工觀察。篩選作品不會清除選擇，窄視窗可橫向捲動。按 Tab
      選取比較區後，可以左右方向鍵捲動。</p
    >
    <p v-if="items.length < 2" role="status">再選一張作品即可查看差異。</p>
    <div
      class="comparison-scroll"
      tabindex="0"
      role="region"
      aria-label="原圖與參數橫向比較"
      :aria-describedby="quick ? undefined : 'artwork-comparison-help'"
      ><div
        class="comparison-images"
        :style="{
          gridTemplateColumns: `repeat(${items.length}, minmax(${quick ? 0 : 240}px, 1fr))`,
        }"
      >
        <article v-for="(item, i) in items" :key="item.id"
          ><h3>{{ title(item, i) }}</h3
          ><img
            v-if="item.image_available && !missing.includes(item.id)"
            :src="`/api/artworks/${item.id}/image`"
            :alt="item.title"
            @error="missing.push(item.id)"
          /><p v-else class="notice warning">原圖不可用；參數及評分仍保留。</p>
          <div v-if="differences.length" class="image-differences">
            <span
              v-for="field in fields.filter((field) => field.differs && field.known[i])"
              :key="field.label"
              :title="field.entries[i]"
              >{{ field.label }} · {{ field.entries[i] }}</span
            >
          </div>
          <dl
            ><template v-for="(label, key) in ratingLabels" :key="key"
              ><dt>{{ label }}</dt
              ><dd>{{
                item.ratings[key] === null ? '未評分／不適用' : item.ratings[key] + ' / 5'
              }}</dd></template
            ></dl
          >
          <button
            class="secondary"
            :aria-label="'預覽及評分：' + item.title"
            @click="emit('inspect', item)"
            >預覽及評分</button
          ><button
            class="secondary"
            v-if="!quick"
            :aria-label="'移出比較：' + item.title"
            @click="emit('remove', item.id)"
            >移出比較</button
          >
        </article> </div
      ><table
        ><caption>完整參數差異；「不同」以文字標示</caption
        ><thead
          ><tr
            ><th>欄位</th
            ><th v-for="(item, i) in items" :key="item.id">{{ title(item, i) }}</th></tr
          ></thead
        ><tbody
          ><tr v-for="field in fields" :key="field.label" :class="{ difference: field.differs }"
            ><th>{{ field.label }}{{ field.differs ? '（不同）' : '' }}</th
            ><td v-for="(value, i) in field.entries" :key="i">{{ value }}</td></tr
          ></tbody
        ></table
      ></div
    >
  </section>
</template>
<style scoped>
.image-differences {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 10px 0;
}
.image-differences span {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border-radius: 6px;
  color: var(--accent);
  background: var(--asoft);
  padding: 4px 7px;
  font-size: 12px;
}

.comparison {
  margin: 24px 0;
  min-width: 0;
}
.comparison-heading {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.comparison-scroll {
  overflow-x: auto;
}
.comparison-scroll:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 4px;
}
.comparison-images {
  display: grid;
  gap: 16px;
  margin: 18px 0;
}
.comparison-images article {
  min-width: 0;
  overflow-wrap: anywhere;
}
.comparison-images h3 {
  font-size: 13px;
}
.comparison-images img {
  width: 100%;
  height: 260px;
  object-fit: contain;
  background: var(--surface-input);
}
dl {
  display: grid;
  grid-template-columns: 1fr auto;
  font-size: 12px;
  gap: 8px;
}
dd {
  margin: 0;
}
button {
  margin: 4px 8px 4px 0;
}
table {
  width: 100%;
  min-width: 600px;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 12px;
}
caption {
  text-align: left;
  padding: 14px 0;
}
th,
td {
  text-align: left;
  padding: 12px;
  border-bottom: 1px solid var(--border-control);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  vertical-align: top;
}
th {
  color: var(--text-notice);
}
.quick .comparison-images article {
  display: grid;
  grid-template-rows: subgrid;
  grid-row: span 2;
}
.quick .comparison-images img {
  height: clamp(140px, 32vw, 390px);
  border-radius: 8px;
}
.quick table {
  min-width: 0;
}
.quick th:first-child {
  width: 22%;
}
.quick .difference {
  background: var(--asoft);
}
.quick .difference th {
  color: var(--accent);
}
@media (max-width: 600px) {
  .quick td,
  .quick th {
    padding: 8px 4px;
  }
  .quick .comparison-images {
    gap: 8px;
  }
}
</style>
