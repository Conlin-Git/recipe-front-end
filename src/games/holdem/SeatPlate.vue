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
const MARK: Record<string, string> = { 庄: '按钮位|每手顺移一位，翻牌后最后行动', 小: '小盲|发牌前先下一半的注', 大: '大盲|发牌前先下一整注，翻牌前最后行动' }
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
.seat { width: var(--w); }
.plate { position: relative; display: flex; flex-direction: var(--dir, row); align-items: center; gap: 7px; min-height: var(--h); padding: 6px 9px 6px 7px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: color-mix(in srgb, var(--surface) 94%, transparent); box-shadow: 0 6px 16px -8px #0009; transition: border-color .2s, box-shadow .25s, opacity .25s, background-color .2s; }
.held { flex: none; display: flex; width: calc(var(--mini) * 1.68); }
.slot { flex: none; width: var(--mini); } .slot + .slot { margin-left: calc(var(--mini) * -.32); }
.who { flex: 1; min-width: 0; display: grid; gap: 1px; }
.name { overflow: hidden; color: var(--text); font-size: 12px; font-weight: 550; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
.stack { display: flex; align-items: baseline; gap: 4px; color: var(--text-h); font-size: 15px; font-weight: 750; line-height: 1.2; } .stack small { color: var(--text); font-size: 11px; font-weight: 500; }
.rise { top: 14px; }
.tag { position: absolute; z-index: 2; left: var(--tag-l, auto); right: var(--tag-r, 7px); top: -9px; padding: 0 7px; border-radius: 8px; background: #475569; color: #fff; font-size: 11px; font-style: normal; font-weight: 650; line-height: 16px; white-space: nowrap; box-shadow: 0 1px 3px #0005; }
.tag.call { background: #0369a1; } .tag.bold { background: #b45309; } .tag.hot { background: #be123c; } .tag.gone { background: #64748b; } .tag.win { background: #a16207; }
/* 牌已经收走：状态直接放在原来摆牌的地方，不压名字 */
.seat:not(.own) .plate:not(:has(.held)) .tag.gone { position: static; order: -1; flex: none; line-height: 20px; box-shadow: none; }
.marks { position: absolute; z-index: 2; left: var(--mark-l, auto); right: var(--mark-r, -8px); bottom: -9px; display: flex; gap: 2px; }
.marks i { display: grid; place-items: center; width: 19px; height: 19px; border: 1.5px solid #fff; border-radius: 50%; color: #fff; font-size: 11px; font-style: normal; font-weight: 750; line-height: 1; box-shadow: 0 1px 3px #0006; }
.dealer { border-color: #94a3b8 !important; background: #f8fafc; color: #0f172a !important; } .small { background: #2563eb; } .big { background: #d97706; }
.time { position: absolute; left: 8px; right: 8px; bottom: 2px; height: 3px; border-radius: 2px; background: var(--surface-3); }
.time > i { position: absolute; inset: 0; border-radius: 2px; background: var(--emerald); transform-origin: left; transition: transform .25s linear; } .count { background: #047857; }
.late > i, .count.late { background: #dc2626; }

.on .plate { border-color: #fbbf24; background: var(--surface); box-shadow: 0 0 0 3px #fbbf2455, 0 6px 18px -6px #000a; }
.winner .plate { border-color: #fbbf24; background: color-mix(in srgb, #fbbf24 16%, var(--surface)); box-shadow: 0 0 0 3px #fbbf2477, 0 0 26px #fbbf2466; }
.folded .plate { background: color-mix(in srgb, var(--surface) 84%, transparent); } .folded .who { opacity: .72; }
.gone .plate { border-style: dashed; background: color-mix(in srgb, var(--surface) 74%, transparent); box-shadow: none; } .gone .who { opacity: .72; } .gone .name { text-decoration: line-through; }

.bet { width: max-content; position: absolute; left: var(--bl); top: var(--bt); display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px 0 4px; border: 1px solid #ffffff2e; border-radius: 11px; background: #0b1f18ea; color: #fff; font-size: 13px; font-weight: 700; line-height: 20px; white-space: nowrap; transform: var(--bm); }
.bet :deep(.chip-pile) { font-size: 11px; }
@media (prefers-reduced-motion: no-preference) { .tag:not(.count) { animation: tag-in .28s var(--ease-spring) backwards; } .on:not(.own) .plate { animation: turn 1.300s ease-in-out infinite alternate; } }
@keyframes tag-in { from { opacity: 0; transform: translateY(7px) scale(.8); } }
@keyframes turn { to { box-shadow: 0 0 0 5px #fbbf2433, 0 6px 18px -6px #000a; } }

.own .bet { display: none; }
.own .plate { min-height: 0; padding: 9px 13px 10px; } .own .name { font-size: 13px; } .own .stack { font-size: 21px; }
</style>
