<script setup lang="ts">
/** 支票：横版票据，左边是撕票线。宽度跟随父级，窄的时候只留金额。 */
import { computed } from 'vue'

const props = defineProps<{ value: number }>()
const tone = computed(() => (props.value >= 13 ? 'gold' : props.value >= 9 ? 'sakura' : props.value >= 5 ? 'matcha' : 'plain'))
</script>

<template>
  <span class="cheque-card" :class="tone" role="img" :aria-label="`支票 ${value} 万`">
    <span class="stub" aria-hidden="true" />
    <small class="bank" aria-hidden="true">购房支票</small>
    <b class="amount">{{ value }}<small>万</small></b>
    <svg class="sign" viewBox="0 0 60 16" aria-hidden="true"><path d="M2 14h56" stroke="currentColor" stroke-width=".8" opacity=".5" /><path d="M6 11c4-9 8-10 7-4s-3 6 1 2 6-6 6-1 4 1 7-2 3 5 7 1 5-5 7-1 6 1 12-3" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" /></svg>
  </span>
</template>

<style scoped>
.cheque-card {
  position: relative; display: grid; place-items: center; width: 100%; aspect-ratio: 1.86; overflow: hidden; border-radius: max(3px, 3%); container-type: inline-size; color: var(--pen);
  background: repeating-radial-gradient(circle at 78% 130%, transparent 0 5px, color-mix(in srgb, var(--tint) 34%, transparent) 5px 6px), linear-gradient(120deg, var(--paper), color-mix(in srgb, var(--tint) 32%, var(--paper)));
  box-shadow: inset 0 0 0 1.5px #211b16, inset 0 0 0 max(3px, 3.5cqw) #fffdf799, 0 2.5px 0 var(--ivory-edge), 0 4px 7px -2px #21181059;
}
.stub { position: absolute; inset: 0 auto 0 0; width: 11%; border-right: 1.5px dashed color-mix(in srgb, var(--pen) 55%, transparent); background: color-mix(in srgb, var(--tint) 70%, transparent); }
.amount { position: relative; padding-left: 11%; font-size: clamp(15px, 30cqw, 40px); font-weight: 800; line-height: 1; letter-spacing: -.03em; white-space: nowrap; font-variant-numeric: tabular-nums; }
.amount small { margin-left: .08em; font-size: max(11px, .42em); font-weight: 700; letter-spacing: 0; }
.bank, .sign { display: none; }
@container (min-width: 88px) {
  .bank { position: absolute; left: 17%; top: 7%; display: block; font-size: max(11px, 8.5cqw); font-weight: 650; line-height: 1.3; letter-spacing: .08em; }
  .sign { position: absolute; right: 6%; bottom: 5%; display: block; width: 24%; opacity: .75; }
  .amount { padding-top: 3%; font-size: clamp(22px, 26cqw, 40px); }
}
.plain { --paper: #faf4e6; --tint: #c2b49a; --pen: #4f4336; }
.matcha { --paper: #eef5e0; --tint: #9cc78c; --pen: #1c4f38; }
.sakura { --paper: #fff0f0; --tint: #f0a6b8; --pen: #7d1f3a; }
.gold { --paper: #fff4d0; --tint: #eebb4d; --pen: #7a2c10; }
[data-theme='dark'] .cheque-card { filter: brightness(.88); }
</style>
