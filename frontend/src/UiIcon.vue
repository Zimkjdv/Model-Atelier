<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ name: string; size?: number }>()
const paths: Record<string, string> = {
  studio:
    '<path d="M10 3c.9 6 2.5 7.7 8 9-5.5 1.3-7.1 3-8 9-1-6-2.6-7.7-8-9 5.4-1.3 7-3 8-9ZM19 2v6m-3-3h6M20 16v4m-2-2h4"/>',
  gallery:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 9"/>',
  experiments:
    '<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/>',
  assets:
    '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18"/>',
  models: '<path d="M12 2 21 7v10l-9 5-9-5V7ZM12 12l9-5M12 12v10M12 12 3 7M8 4.4l8.5 5"/>',
  training: '<path d="M4 17l5-6 4 3 8-9M15 5h6v6M3 4v17h18"/>',
  system: '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8M12 18v3"/>',
  settings:
    '<circle cx="12" cy="12" r="3.4"/><path d="m10 2-.6 2.4-2 .9L5 4.4 2.8 8l1.9 1.8v4.4L2.8 16 5 19.6l2.4-.9 2 .9L10 22h4l.6-2.4 2-.9 2.4.9 2.2-3.6-1.9-1.8V9.8L21.2 8 19 4.4l-2.4.9-2-.9L14 2Z"/>',
  search: '<circle cx="10" cy="10" r="6.8"/><path d="m15 15 5.8 5.8"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  mosaic:
    '<rect x="3" y="3" width="7" height="11" rx="1.6"/><rect x="14" y="3" width="7" height="6" rx="1.6"/><rect x="3" y="18" width="7" height="3" rx="1"/><rect x="14" y="13" width="7" height="8" rx="1.6"/>',
  list: '<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/><path d="M7 7h1m-1 10h1"/>',
  monitor: '<path d="M2 13h5l3-9 4 16 3-10 2 3h3"/>',
  server:
    '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.1M7 17.5h.1M14 6.5h3M14 17.5h3"/>',
  disk: '<path d="m3 13 3-8a2 2 0 0 1 2-1h8a2 2 0 0 1 2 1l3 8M7 16h.1M11 16h.1"/><rect x="3" y="12" width="18" height="8" rx="2"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M9 9h6v6H9Z"/>',
  shield: '<path d="M12 2.5 20 6v5c0 5-3.5 8-8 10.5C7.5 19 4 16 4 11V6ZM9 12l2 2 4-4"/>',
  palette:
    '<path d="M12 3a9 9 0 0 0 0 18c2.8 0 3-2.3 1.7-4-1-1.5-.1-3 1.5-3H17c3 0 4-1.7 4-3.5C21 6.5 17 3 12 3Z"/><path stroke-width="2.7" d="M7.5 12h.1M10 8h.1m4.4 0h.1"/>',
  archive:
    '<rect x="2.5" y="4" width="19" height="4.5" rx="1.4"/><path d="M4 8.5V18q0 2 2 2h12q2 0 2-2V8.5M10 13h4"/>',
  link: '<path d="M9 14.5 15 9m-3.5-2.5 2-2a4.6 4.6 0 1 1 6.5 6.5l-2.5 2.5m-11-3L4 13a4.6 4.6 0 0 0 6.5 6.5l2-2"/>',
  bolt: '<path d="M14.5 2 4 13h7l-1.5 9L20 10.5h-7L14.5 2Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  warning:
    '<path d="M10.3 4a2 2 0 0 1 3.4 0l8.1 14a2 2 0 0 1-1.7 3H3.9a2 2 0 0 1-1.7-3Z"/><path d="M12 9v4m0 4h.01"/>',
  verified: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  save: '<path d="M4 3h12l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 1-2ZM7 3v6h9V3M8 21v-7h8v7"/>',
  frame: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M3 9h5m0 6H3"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  play: '<path d="M7 4q0-2 2-.8l11 7.3q2 1.5 0 3L9 20.8q-2 1.2-2-.8Z"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  document: '<path d="M5 3h9l5 5v13H5ZM14 3v5h5M9 12h6m-6 4h4"/>',
  sun: '<circle cx="12" cy="12" r="4.6"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  moon: '<path d="M20.8 14A9 9 0 1 1 10 3a7.5 7.5 0 0 0 10.8 11Z"/>',
  queue: '<path d="M9 6h12M9 12h12M9 18h12M3 5h2v2H3ZM3 11h2v2H3ZM3 17h2v2H3Z"/>',
  fit: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M7 8h10v8H7Z"/>',
  expand: '<path d="M14 4h6v6M20 4l-7 7M4 14v6h6m-6 0 7-7"/>',
  full: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/>',
  exit: '<path d="M3 8h5V3m13 5h-5V3M8 21v-5H3m18 0h-5v5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  import: '<path d="M3 7V5h7l2 2h9v13H3ZM9 14h6m-3-3v6"/>',
  history: '<path d="M3 11a9 9 0 1 1 2.4 7.3M3 5v6h6M12 7v5l3 2"/>',
  sliders:
    '<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h3m4 0h11M7 4h4v4H7Zm6 6h4v4h-4Zm-7 6h4v4H6Z"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="2.7" d="M8 8h.1M8 16h.1M12 12h.1M16 8h.1M16 16h.1"/>',
}
Object.assign(paths, {
  star: '<path d="m12 2.6 3 6.1 6.8 1-4.9 4.8 1.2 6.7-6.1-3.1-6.1 3.1 1.2-6.7-4.9-4.8 6.8-1Z"/>',
  text: '<path d="M5 6h14M5 12h14M5 18h9"/>',
  redraw: '<path d="M4 12a8 8 0 0114-5l2 2M20 12a8 8 0 01-14 5l-2-2"/>',
  inpaint: '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 3"/>',
  control: '<circle cx="12" cy="6" r="2"/><path d="M12 8v6M8 11h8M12 14l-3 6M12 14l3 6"/>',
  reference:
    '<circle cx="12" cy="12" r="8"/><circle cx="9" cy="10" r="1"/><circle cx="14" cy="9" r="1"/>',
  refresh: '<path d="M20 12a8 8 0 11-2.3-5.7M20 4v5h-5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  external:
    '<path d="M15 3h6v6M10 14 21 3"/><path d="M21 14v5a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h5"/>',
  edit: '<path d="M16 4a2.1 2.1 0 013 3L8 18l-4 1 1-4L16 4zM14 6l3 3"/>',
})
const markup = computed(() => paths[props.name] || paths.studio)
</script>
<template>
  <svg
    :width="size || 22"
    :height="size || 22"
    viewBox="0 0 24 24"
    aria-hidden="true"
    class="ui-icon"
    v-html="markup"
  ></svg>
</template>
<style scoped>
.ui-icon {
  display: block;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
