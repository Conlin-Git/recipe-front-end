<script setup lang="ts">
/** 一个座位：名牌（名字、筹码、按钮和盲注标记、状态、倒计时）、两张底牌、面前的筹码堆。位置由外层决定。 */
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import Chips from './Chips.vue'
import Face from './Face.vue'

defineProps<{
  seat: number
  name: string
  stack: number
  bet: number
  /** 每张牌的编号，null 是牌背；没有牌时为空数组 */
  cards: Array<string | null>
  /** 庄、小、大 */
  mark: string[]
  tag: { text: string; tone: 'calm' | 'call' | 'bold' | 'hot' | 'gone' | 'win' } | null
  active: boolean
  /** 倒计时：剩余比例和秒数；不限时为 null */
  clock: { ratio: number; seconds: number } | null
  folded: boolean
  out: boolean
  winner: boolean
  /** 正在展示的最佳牌型用到的牌 */
  glow: Set<string>
  /** 亮牌阶段：没用上的牌压暗 */
  judging: boolean
  floats: Array<{ id: number; amount: number }>
  /** 自己的座位：底牌另外大张显示；筹码堆平时由外层放在桌面上，只有手机横屏用这里的 */
  own?: boolean
}>()
const MARK: Record<string, string> = { 庄: '按钮位|每手顺移一位，有人出局时可能多停一手，翻牌后最后行动', 小: '小盲|发牌前先下一半的注', 大: '大盲|发牌前先下一整注，翻牌前最后行动' }
</script>

<template>
  <div class="seat" :class="{ own, on: active, folded: folded && !out, gone: out, winner }" :data-seat="seat" :aria-label="`${name}，${out ? '已出局' : `${stack} 积分`}${tag ? `，${tag.text}` : ''}${bet ? `，本轮已下 ${bet}` : ''}`">
    <div class="plate" :data-plate="seat">
      <span v-if="!own && cards.length" class="held" :data-held="seat"><Face v-for="(c, i) in cards" :key="i" class="slot" :data-slot="i" :card="c" :best="!!c && glow.has(c)" :faded="folded || (judging && !!c && !glow.has(c))" /></span>
      <span class="who"><b class="name">{{ name }}</b><span class="stack num" :data-stack="seat"><RollingNumber :value="stack" /><small v-if="own">积分</small></span></span>
      <FloatingDelta class="rise" :items="floats" />
      <em v-if="tag" :key="tag.text" class="tag" :class="tag.tone">{{ tag.text }}</em>
      <span v-if="mark.length" class="marks"><i v-for="m in mark" :key="m" :class="{ dealer: m === '庄', small: m === '小', big: m === '大' }" :data-tip="MARK[m]">{{ m }}</i></span>
      <template v-if="active && clock"><span class="time" :class="{ late: clock.seconds <= 5 }"><i :style="{ transform: `scaleX(${clock.ratio})` }" /></span><em v-if="!tag" class="tag count num" :class="{ late: clock.seconds <= 5 }">{{ clock.seconds }} 秒</em></template>
    </div>
    <span v-show="bet" class="bet num" :data-bet="seat"><Chips :amount="bet || 1" /><RollingNumber :value="bet" /></span>
  </div>
</template>

<style scoped>
/* 暖木铭牌：墨线、木纹、一层木头厚度；深色下换成压暗的胡桃木 */
.seat { --wood-1: #f0d3a0; --wood-2: #dcae6c; --grain: #8c623922; --edge: #8c6239; --on-wood: #211b16; --on-wood-2: #5f4327; width: var(--w); }
[data-theme='dark'] .seat { --wood-1: #7a5839; --wood-2: #5d4127; --grain: #1f130a40; --edge: #2b1c10; --on-wood: #fbf1dd; --on-wood-2: #e0c8a2; }
.plate { position: relative; display: flex; flex-direction: var(--dir, row); align-items: center; gap: 7px; min-height: var(--h); padding: 6px 9px 6px 7px; border: 1.5px solid var(--ink); border-radius: 13px; background: repeating-linear-gradient(177deg, var(--grain) 0 1.2px, transparent 1.2px 6px, var(--grain) 6px 7px, transparent 7px 13px), linear-gradient(168deg, var(--wood-1), var(--wood-2)); box-shadow: 0 3px 0 var(--edge), 0 8px 12px -6px #211b1680; transition: border-color .2s, box-shadow .25s, opacity .25s, filter .2s; }
.held { flex: none; display: flex; width: calc(var(--mini) * 1.68); }
.slot { flex: none; width: var(--mini); } .slot + .slot { margin-left: calc(var(--mini) * -.32); }
.who { flex: 1; min-width: 0; display: grid; gap: 1px; }
.name { overflow: hidden; color: var(--on-wood-2); font-size: 12px; font-weight: 600; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
.stack { display: flex; align-items: baseline; gap: 4px; color: var(--on-wood); font-size: 15px; font-weight: 750; line-height: 1.2; } .stack small { color: var(--on-wood-2); font-size: 11px; font-weight: 500; }
.rise { top: 14px; }
.tag { position: absolute; z-index: 2; left: var(--tag-l, auto); right: var(--tag-r, 7px); top: -9px; padding: 0 7px; border-radius: 8px; background: #6b5f52; color: var(--ivory); font-size: 11px; font-style: normal; font-weight: 650; line-height: 16px; white-space: nowrap; box-shadow: 0 0 0 1.2px var(--ink); }
.tag.call { background: #2d6699; } .tag.bold { background: #99630f; } .tag.hot { background: #c03a1d; } .tag.gone { background: #857868; } .tag.win { background: var(--gold); color: var(--ink); }
/* 牌已经收走：状态直接放在原来摆牌的地方，不压名字 */
.seat:not(.own) .plate:not(:has(.held)) .tag.gone { position: static; order: -1; flex: none; line-height: 20px; box-shadow: none; }
.marks { position: absolute; z-index: 2; left: var(--mark-l, auto); right: var(--mark-r, -8px); bottom: -9px; display: flex; gap: 2px; }
.marks i { display: grid; place-items: center; width: 19px; height: 19px; border: 1.5px solid var(--ivory); border-radius: 50%; color: var(--ivory); font-size: 11px; font-style: normal; font-weight: 750; line-height: 1; box-shadow: 0 0 0 1.2px var(--ink), 0 2px 0 1px var(--ink); }
.dealer { border-color: var(--ivory-edge) !important; background: var(--ivory); color: var(--ink) !important; } .small { background: #2d6699; } .big { background: #b87415; }
.time { position: absolute; left: 8px; right: 8px; bottom: 2px; height: 3px; border-radius: 2px; background: #211b1640; }
.time > i { position: absolute; inset: 0; border-radius: 2px; background: var(--paint-green); transform-origin: left; transition: transform .25s linear; } .count { background: #2d7353; }
.late > i, .count.late { background: #c03a1d; }

.on .plate { box-shadow: 0 3px 0 var(--edge), 0 0 0 3px var(--gold), 0 4px 0 3px var(--paint-gold); }
.winner .plate { --wood-1: #ffe9a8; --wood-2: #f0c04e; --on-wood: #211b16; --on-wood-2: #5f4327; box-shadow: 0 3px 0 var(--edge), 0 0 0 3px var(--gold), 0 0 22px #f6d36599; }
.folded .plate { filter: saturate(.55) brightness(.94); } .folded .who { opacity: .78; }
.gone .plate { border-style: dashed; filter: saturate(.3); opacity: .8; box-shadow: none; } .gone .who { opacity: .72; } .gone .name { text-decoration: line-through; }

.bet { width: max-content; position: absolute; left: var(--bl); top: var(--bt); display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px 0 4px; border: 1px solid #fffdf733; border-radius: 11px; background: #211b16e6; color: var(--ivory); font-size: 13px; font-weight: 700; line-height: 20px; white-space: nowrap; transform: var(--bm); }
.bet :deep(.chip-pile) { font-size: 11px; }
@media (prefers-reduced-motion: no-preference) { .tag:not(.count) { animation: tag-in .28s var(--ease-spring) backwards; } .on:not(.own) .plate { animation: turn 1.300s ease-in-out infinite alternate; } }
@keyframes tag-in { from { opacity: 0; transform: translateY(7px) scale(.8); } }
@keyframes turn { to { box-shadow: 0 3px 0 var(--edge), 0 0 0 5px #f6d36573, 0 4px 0 3px #c4821a00; } }

.own .bet { display: none; }
.own .plate { min-height: 0; padding: 9px 13px 10px; } .own .name { font-size: 13px; } .own .stack { font-size: 21px; }
/* 密桌的注额放在自己的名牌下沿内，状态贴上沿。 */
@container hd (max-height: 610px) {
  .seat:not(.own) .tag { top: -3px; line-height: 14px; }
  .seat:not(.own) .bet { top: calc(100% - 8px); height: 17px; padding: 0 4px; font-size: 12px; }
}
</style>
