<script setup lang="ts">
/**
 * 一条探险线：从上往下叠（手机横屏时从左往右），每张都露出牌头，最后一张完整露出。
 * 位置和字号全按给它的高度算：牌少时按固定间距，牌多了自动收紧、字跟着变小，十二张全放上也读得清。押注卡少占一点，把地方留给数字。
 */
import { computed } from 'vue'
import LostCard from './LostCard.vue'
import { isWager, LONG, type Survey } from './rules'

const props = defineProps<{
  survey?: Survey
  cards: number[]
  /** 对手的线贴着中间的弃牌堆往外排 */
  foe?: boolean
  /** 正飞过来的牌先占好位置，落地再显示 */
  hidden?: number | null
  /** 最近一手打出的牌 */
  fresh?: number | null
  /** 在末尾留一个虚线位，提示选中的牌可以放这里 */
  ghost?: boolean
}>()
const items = computed(() => {
  let at = 0
  // 押注张数在倍数徽章上也看得到，线长了就让它们再挤一点
  const wager = props.cards.length < LONG ? 0.7 : 0.4
  return [...props.cards, ...(props.ghost ? [null] : [])].map((card) => {
    const item = { card, at }
    at += card !== null && isWager(card) ? wager : 1
    return item
  })
})
const total = computed(() => items.value.at(-1)?.at ?? 0)
</script>

<template>
  <span class="line-stack" :class="{ foe }" :style="{ '--t': total || 1 }">
    <span v-for="(item, i) in items" :key="item.card ?? 'ghost'" class="slot" :class="{ vacant: item.card === null, unseen: item.card !== null && item.card === hidden, fresh: item.card !== null && item.card === fresh }" :data-slot="item.card ?? undefined" :style="{ '--p': foe ? total - item.at : item.at, zIndex: i }">
      <LostCard v-if="item.card !== null" :card="item.card" :shift="survey?.card === item.card ? survey.shift : undefined" /><slot v-else name="ghost" />
    </span>
  </span>
</template>

<style scoped>
.line-stack { position: relative; display: block; width: 100%; height: 100%; font-size: clamp(11.500px, (100cqh - 24px) / var(--t) * 1.12, var(--line-num)); --head: 1.04em; --size: clamp(24px, 100% - var(--t) * var(--strip), var(--card-h)); }
.slot { position: absolute; top: min(var(--p) * var(--gap), var(--p) * (100% - var(--size)) / var(--t)); left: 50%; width: min(100%, var(--card-w)); height: var(--size); translate: -50% 0; transition: top .3s var(--ease-out), bottom .3s var(--ease-out), left .3s var(--ease-out), right .3s var(--ease-out); }
.foe .slot { top: auto; bottom: min(var(--p) * var(--gap), var(--p) * (100% - var(--size)) / var(--t)); }
.unseen { visibility: hidden; }
.fresh::after { content: ''; position: absolute; z-index: 3; inset: -2px; border: 2px solid var(--accent); border-radius: 9px; pointer-events: none; }
.vacant { display: grid; place-items: center; border: 2px dashed var(--brass); border-radius: 8px; background: color-mix(in srgb, var(--brass) 16%, var(--surface)); color: var(--amber); }
/* 手机横屏：整张牌桌改成横排，线从左往右叠 */
@container lostcities (max-height: 430px) and (min-aspect-ratio: 5/4) {
  .line-stack { font-size: clamp(11.500px, (100cqw - 24px) / var(--t) * 1.35, var(--line-num)); --size: clamp(22px, 100% - var(--t) * var(--strip), var(--card-w)); }
  .slot { top: 0; left: min(var(--p) * var(--gap), var(--p) * (100% - var(--size)) / var(--t)); width: var(--size); height: 100%; translate: none; }
  .foe .slot { left: auto; right: min(var(--p) * var(--gap), var(--p) * (100% - var(--size)) / var(--t)); bottom: auto; }
}
</style>
