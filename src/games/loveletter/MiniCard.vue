<script setup lang="ts">
/** 弃牌区里的小牌：上面点数、下面角色名；变窄时依次缩成两个字、一个字。 */
import { roleOf } from './data'
import type { Discard } from './rules'

const props = defineProps<{ card: number; how?: Discard['how'] }>()
const WHY = { play: '打出的牌', drop: '被王子弃掉的牌', out: '出局时亮出的手牌' }
/** 女伯爵缩写成「伯爵」「伯」，其余取前一个字 */
const two = () => roleOf(props.card).name.slice(-2)
const one = () => (props.card === 7 ? '伯' : roleOf(props.card).name[0])
</script>

<template>
  <span class="mini" :class="how" :style="{ '--tone': roleOf(card).tone }" :data-tip="`${card} ${roleOf(card).name}|${how ? `${WHY[how]}。` : ''}${roleOf(card).detail}`" role="img" :aria-label="`${card} 点${roleOf(card).name}${how ? `，${WHY[how]}` : ''}`">
    <b>{{ card }}</b><small class="whole">{{ roleOf(card).name }}</small><small class="pair">{{ two() }}</small><small class="tiny">{{ one() }}</small>
  </span>
</template>

<style scoped>
.mini { display: grid; grid-template-rows: 1fr auto; flex: 0 1 var(--mini, 38px); min-width: 19px; overflow: hidden; height: calc(var(--mini, 38px) * 1.12); border: 1px solid var(--ink); border-radius: 6px; background: var(--ivory); box-shadow: 0 1.5px 0 var(--ivory-edge); container-type: inline-size; text-align: center; }
.mini b { display: grid; place-items: center; background: var(--tone); color: var(--ivory); font-size: calc(var(--mini, 38px) * .42); font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
.mini small { overflow: hidden; color: var(--ink); font-size: max(11px, calc(var(--mini, 38px) * .28)); font-weight: 600; line-height: 1.5; white-space: nowrap; }
.mini .whole, .mini .pair { display: none; } .mini .whole { margin-inline: -1px; letter-spacing: -.04em; }
/* 被弃掉、出局亮出的牌不是自己打的：斜纹区分 */
.drop b, .out b { background: repeating-linear-gradient(135deg, var(--tone) 0 5px, color-mix(in srgb, var(--tone) 72%, #fffdf7) 5px 8px); }
[data-theme='dark'] .mini { filter: brightness(.88); }
@container (min-width: 24px) { .mini .pair { display: block; } .mini .tiny { display: none; } }
/* 三个字的女伯爵收紧字距，32px 就放得下 */
@container (min-width: 32px) { .mini .whole { display: block; } .mini .pair { display: none; } }
</style>
