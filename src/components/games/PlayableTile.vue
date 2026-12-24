<script setup lang="ts">
/** 可以先摸一把再进游戏的四张卡：试跳、落子、掷骰、拿筹码。只有手感，没有规则。 */
import { Trophy } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { play, vibrate } from '../../design-system/sound'
import { toast } from '../../composables/useToast'
import type { Champion } from '../../api/rooms'
import { championText } from '../../games/boards'
import { playersText, type GameMeta } from '../../games/catalog'
import BentoCard from '../ui/BentoCard.vue'

const props = defineProps<{ game: GameMeta; best?: number; champion?: Champion }>()
const jumping = ref(false)
const stones = ref<Array<'b' | 'w'>>(['b', 'w', 'b'])
const die = ref(6)
const rolling = ref(false)
const GEMS = [['ruby', '红宝石'], ['sapphire', '蓝宝石'], ['emerald', '祖母绿'], ['diamond', '钻石'], ['onyx', '黑玛瑙']] as const
/** 基础版每个点数会触发的建筑 */
const PAYOUT = ['麦田，金币 +1', '牧场，金币 +1', '咖啡馆，向对手收 1', '便利店，金币 +3', '森林，金币 +1', '商业中心，换一座建筑']
const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
const badge = computed(() => ({
  jump: { text: props.best ? `你的最高 ${props.best.toLocaleString()}` : '全站排行榜', tone: '' },
  gomoku: { text: '3 档难度', tone: 'amber' },
  machikoro: { text: '基础 + 港口', tone: 'emerald' },
  splendor: { text: '经典桌游', tone: 'sky' },
})[props.game.id as 'jump' | 'gomoku' | 'machikoro' | 'splendor'])

function jump() { if (jumping.value) return; jumping.value = true; play('pop'); setTimeout(() => { play('combo', 2); vibrate(10) }, 420); setTimeout(() => { jumping.value = false }, 680) }
function place() { stones.value = [...stones.value.slice(-4), stones.value.at(-1) === 'b' ? 'w' : 'b']; play('wood'); vibrate(8) }
function roll() { rolling.value = false; requestAnimationFrame(() => { rolling.value = true }); die.value = 1 + Math.floor(Math.random() * 6); play('dice'); setTimeout(() => play('coin'), 430) }
function gem(i: number) { play('gem', i); toast.success(`拿了 1 枚${GEMS[i]![1]}`) }
</script>

<template>
  <BentoCard :to="`/games/${game.id}`" :cover="`玩${game.name}`" class="tile">
    <div class="top"><div><h3>{{ game.name }}</h3><p>{{ game.tagline }}</p></div><span class="tag pill num" :class="badge.tone">{{ badge.text }}</span></div>
    <div class="demo">
      <template v-if="game.id === 'jump'"><div class="blocks" aria-hidden="true"><span><i class="pawn" :class="{ jumping }" /><b /></span><span><b class="next" /></span></div><button type="button" class="try solid" data-on-card data-silent @click="jump">试跳一下</button></template>
      <template v-else-if="game.id === 'gomoku'"><TransitionGroup name="stone" tag="div" class="stones" aria-hidden="true"><i v-for="(s, i) in stones" :key="`${stones.length}-${i}-${s}`" :class="s" /></TransitionGroup><button type="button" class="try" data-on-card data-silent @click="place">落子试听</button></template>
      <template v-else-if="game.id === 'machikoro'"><div class="dice"><span class="die" :class="{ rolling }" aria-hidden="true"><i v-for="n in 9" :key="n" :class="{ on: PIPS[die - 1]!.includes(n - 1) }" /></span><div><b class="num">掷出 {{ die }} 点</b><small>{{ PAYOUT[die - 1] }}</small></div></div><button type="button" class="try green" data-on-card data-silent @click="roll">掷骰子</button></template>
      <template v-else><div class="gems"><button v-for="(g, i) in GEMS" :key="g[0]" type="button" :class="`gem-${g[0]}`" data-on-card data-silent :aria-label="`试拿${g[1]}`" @click="gem(i)" /></div><small>点筹码试手感</small></template>
    </div>
    <small class="meta">{{ playersText(game.players) }}<template v-if="game.minutes !== '∞'"> · 约 {{ game.minutes }} 分钟</template><template v-if="game.online"> · 可联机</template><span v-if="champion" class="champ"><Trophy :size="13" />{{ championText(champion) }}</span></small>
  </BentoCard>
</template>

<style scoped>
.tile { display: flex; flex-direction: column; justify-content: space-between; gap: 20px; }
.top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
h3 { font-size: 16px; } p { margin-top: 5px; font-size: 13.5px; line-height: 1.65; }
.demo { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 92px; padding: 16px 20px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2); }
.demo small, .meta { font-size: 12.5px; }
.try { flex: none; min-height: 38px; padding: 0 17px; border: 1px solid var(--border-strong); border-radius: 9px; background: var(--surface); color: var(--text-h); font-size: 12.5px; font-weight: 600; transition: transform .28s var(--ease-spring); } .try:active { transform: scale(.94); }
.solid { border-color: transparent; background: var(--accent-solid); color: #fff; } .green { border-color: transparent; background: #059669; color: #fff; }
.blocks { display: flex; align-items: flex-end; gap: 26px; padding-left: 6px; } .blocks span { position: relative; display: grid; justify-items: center; }
.blocks b { width: 50px; height: 19px; border-radius: 6px; background: var(--text-faint); } .blocks .next { border: 1px solid var(--accent-border); background: var(--accent-bg); }
.pawn { width: 19px; height: 30px; margin-bottom: 3px; border-radius: 99px 99px 6px 6px; background: var(--brand-grad); box-shadow: var(--shadow-1); } .jumping { animation: jump .65s var(--ease-out); }
@keyframes jump { 20% { transform: translate(0, 4px) scale(1.18, .72); } 55% { transform: translate(40px, -26px) rotate(180deg) scaleY(1.05); } 85% { transform: translate(76px, 2px) rotate(360deg) scaleY(.84); } 100% { transform: translate(76px, 0) rotate(360deg); } }
.stones { display: flex; gap: 10px; } .stones i { width: 25px; height: 25px; border-radius: 50%; box-shadow: 0 2px 5px #0005; } .stones .b { background: radial-gradient(circle at 34% 28%, #64748b, #0f172a 62%); } .stones .w { background: radial-gradient(circle at 34% 28%, #fff, #cbd5e1); }
.stone-enter-active { transition: transform .28s var(--ease-spring), opacity .15s; } .stone-enter-from { opacity: 0; transform: scale(1.7); } .stone-leave-active { display: none; }
.dice { display: flex; align-items: center; gap: 16px; } .dice b { display: block; font-size: 13.5px; color: var(--text-h); }
.die { flex: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; width: 40px; height: 40px; padding: 7px; border-radius: 11px; background: #fff; box-shadow: var(--shadow-1), inset 0 -2px 0 #0f172a14; } .die i { border-radius: 50%; } .die .on { background: #0f172a; }
.rolling { animation: roll .42s var(--ease-spring); } @keyframes roll { 30% { transform: rotate(-22deg) scale(1.18) translateY(-6px); } 65% { transform: rotate(18deg) scale(.94); } }
.gems { display: flex; gap: 11px; } .gems button { width: 30px; height: 30px; padding: 0; border: 2.5px dashed #ffffffb0; border-radius: 50%; box-shadow: 0 2px 6px #0004; transition: transform .28s var(--ease-spring); } .gems button:active { transform: translateY(-5px) scale(1.08); } .gem-ruby { background: #ef4444; } .gem-sapphire { background: #3b82f6; } .gem-emerald { background: #10b981; } .gem-diamond { background: #e2e8f0; border-color: #94a3b8 !important; } .gem-onyx { background: #334155; }
@media (hover: hover) { .try:hover, .gems button:hover { transform: translateY(-1px); } }
@media (pointer: coarse) { .try { min-height: 40px; } .gems button { position: relative; } .gems button::after { content: ''; position: absolute; inset: -8px -5px; } }
@media (max-width: 640px) { .demo { padding: 15px 16px; } .gems { gap: 8px; } }
</style>
