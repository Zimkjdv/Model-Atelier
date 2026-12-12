<script setup lang="ts">
defineProps<{ kind: 'comparison' | 'dataset' | 'canvas' | 'library' | 'mask' | 'structure' }>()
</script>
<template>
  <svg
    class="workspace-art"
    :class="'art-' + kind"
    viewBox="0 0 196 112"
    aria-hidden="true"
    fill="none"
    stroke-linejoin="round"
    stroke-linecap="round"
  >
    <path d="M16 94H180M8 94h2m177 0h3" stroke="var(--line2)" />
    <ellipse cx="98" cy="91" rx="68" ry="7" fill="currentColor" opacity=".09" />
    <g v-if="kind === 'comparison'">
      <g transform="rotate(-8 65 55)">
        <rect x="28" y="20" width="74" height="66" rx="8" class="paper" />
        <rect x="34" y="26" width="62" height="48" rx="4" class="sky" />
        <circle cx="53" cy="42" r="7" fill="var(--warm)" />
        <path
          d="M34 61 45 53 54 59 72 39 96 62v9a3 3 0 0 1-3 3H37a3 3 0 0 1-3-3Z"
          fill="currentColor"
          opacity=".5"
        />
        <path
          d="M34 64 52 57l12 7 13-8 19 8v7a3 3 0 0 1-3 3H37a3 3 0 0 1-3-3Z"
          fill="currentColor"
        />
        <path d="M35 80h14m5 0h4" class="hairline" />
      </g>
      <g transform="rotate(7 132 55)">
        <rect x="94" y="19" width="74" height="66" rx="8" class="paper" />
        <rect x="100" y="25" width="62" height="48" rx="4" class="sky" />
        <path d="M118 34a8 8 0 1 0 8 11 9 9 0 0 1-8-11Z" fill="currentColor" />
        <path
          d="m100 60 11-8 9 6 18-20 24 23v9a3 3 0 0 1-3 3h-56a3 3 0 0 1-3-3Z"
          fill="var(--ok)"
          opacity=".46"
        />
        <path d="m100 63 18-7 12 7 13-8 19 8v7a3 3 0 0 1-3 3h-56a3 3 0 0 1-3-3Z" fill="var(--ok)" />
        <path d="M101 79h14m5 0h4" class="hairline" />
      </g>
      <circle cx="97" cy="59" r="15" fill="var(--panel)" stroke="currentColor" />
      <path d="M87 59h20m-15-5-5 5 5 5m10-10 5 5-5 5" class="ink" />
    </g>
    <g v-else-if="kind === 'dataset' || kind === 'library'">
      <path d="M51 87 47 37q0-6 6-6h22l8 7h57q6 0 6 6v43Z" class="paper" />
      <g transform="rotate(-12 88 47)">
        <rect x="62" y="17" width="57" height="57" rx="6" class="paper" />
        <path d="M69 26h43v28H69Z" class="sky" />
        <circle cx="79" cy="34" r="4" fill="var(--warm)" />
        <path d="M69 50 83 39l8 6 9-12 12 12v9H69Z" fill="currentColor" />
      </g>
      <g transform="rotate(10 118 40)">
        <rect x="96" y="12" width="41" height="52" rx="5" class="paper" />
        <path d="M105 23h13m-13 8h23m-23 7h18m-18 7h22" class="ink" opacity=".65" />
      </g>
      <path d="M50 51h35l7-7h55q6 0 5 6l-5 33q-1 7-8 7H58q-8 0-9-7l-5-25q-1-7 6-7Z" class="paper" />
      <path d="M50 51h35l7-7h55q6 0 5 6l-5 33q-1 7-8 7H58q-8 0-9-7l-5-25q-1-7 6-7Z" class="sky" />
      <path d="M60 64h16m-15 7h9" class="ink" />
      <g v-if="kind === 'dataset'">
        <circle cx="138" cy="78" r="15" fill="var(--panel)" stroke="var(--ok)" stroke-width="2" />
        <path d="M138 86V71m-6 6 6-6 6 6" stroke="var(--ok)" stroke-width="2" />
      </g>
      <g v-else>
        <circle cx="134" cy="70" r="15" class="paper" />
        <path d="m145 81 11 11" stroke="currentColor" stroke-width="4" />
      </g>
    </g>
    <g v-else>
      <path d="M47 38V23h16m70 0h16v15m0 36v15h-16m-70 0H47V74" class="ink" opacity=".6" />
      <rect x="55" y="31" width="86" height="50" rx="5" class="paper" />
      <path d="M56 66 80 50l16 11 21-20 23 20v14q0 5-4 5H60q-4 0-4-5Z" class="sky" />
      <path
        d="M56 72 82 58l19 11 18-11 21 9v9q0 4-4 4H60q-4 0-4-4Z"
        fill="currentColor"
        opacity=".52"
      />
      <circle cx="74" cy="43" r="5" fill="var(--warm)" />
      <g v-if="kind === 'structure'" stroke="var(--ok)" stroke-width="2" fill="var(--stage)">
        <path d="m87 70 30-28 23 20" fill="none" />
        <circle cx="87" cy="70" r="4" />
        <circle cx="117" cy="42" r="4" />
        <circle cx="140" cy="62" r="4" />
      </g>
      <g v-else-if="kind === 'mask'" class="paper">
        <path d="m119 76 28-32q6-6 11 0 3 4-1 8l-32 30Z" />
        <path d="M125 82q-3 13-24 8c10-2 3-16 18-14Z" fill="var(--ok)" />
      </g>
      <path
        v-else
        d="M123 21c-1 12-4 15-16 16 12 1 15 4 16 16 1-12 4-15 16-16-12-1-15-4-16-16Z"
        fill="currentColor"
        stroke="var(--panel)"
        stroke-width="2"
      />
    </g>
    <path d="M25 55v10m-5-5h10m123-51v10m-5-5h10" class="ink" />
    <circle cx="174" cy="67" r="2" fill="var(--ok)" />
    <circle cx="44" cy="12" r="2" fill="var(--warm)" />
  </svg>
</template>
<style scoped>
.workspace-art {
  display: block;
  margin: 0 auto;
  flex: none;
  width: 172px;
  max-width: 80%;
  height: auto;
  color: var(--accent);
}
.ink,
.paper,
.hairline {
  stroke: currentColor;
  stroke-width: 1.8;
}
.hairline {
  opacity: 0.6;
}
.paper {
  fill: var(--raised);
}
.sky {
  fill: currentColor;
  opacity: 0.2;
}
.art-mask,
.art-structure,
.art-canvas {
  width: 138px;
  max-height: 30%;
}
</style>
