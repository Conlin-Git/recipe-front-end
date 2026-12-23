<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getToday, type TodayInfo } from '../../api/life'
import BentoCard from '../../components/ui/BentoCard.vue'

const today = ref<TodayInfo | null>(null)
onMounted(async () => { try { today.value = await getToday() } catch { /* 摘要取不到时显示静态文案 */ } })
const TILES = [2, 0, 1, 2]
const BEAT = [0, 2, 4, 1, 3, 0, 2, 4]
const FACE = ['01111110', '11111111', '12111121', '11111111', '13111131', '11333311', '01111110']
const SHADES = ['none', '#e3b23c', '#2a2118', '#e11d48']
</script>

<template>
  <div class="page">
    <h1 class="page-title">生活</h1>
    <h2>吃</h2>
    <div class="grid">
      <BentoCard to="/life/fridge" hue="var(--hue-life)" class="wide"><div><h3>冰箱清道夫</h3><p>点几样剩下的食材，看看能凑出什么菜。</p></div>
        <svg viewBox="0 0 150 120" aria-hidden="true"><rect x="38" y="6" width="74" height="108" rx="12" fill="#9cc3d8" /><rect x="44" y="12" width="62" height="34" rx="7" fill="#e6f2f8" /><rect x="44" y="52" width="62" height="56" rx="7" fill="#e6f2f8" /><path d="M100 22v14M100 62v22" stroke="#6f9db5" stroke-width="4" stroke-linecap="round" /><circle cx="60" cy="90" r="9" fill="#d9482f" /><rect x="72" y="78" width="14" height="22" rx="5" fill="#5a9e57" /><path d="M52 34c6-14 22-14 28 0Z" fill="#e3b23c" /></svg></BentoCard>
      <BentoCard :to="{ path: '/life/fridge', query: { tab: 'slot' } }" hue="var(--hue-life)"><div><h3>今天吃什么</h3><p>拉一下杆，交给手气。</p></div>
        <svg viewBox="0 0 150 90" aria-hidden="true"><rect x="16" y="12" width="104" height="66" rx="14" fill="#4f46e5" /><g fill="#fffdf6"><rect x="26" y="26" width="26" height="38" rx="5" /><rect x="55" y="26" width="26" height="38" rx="5" /><rect x="84" y="26" width="26" height="38" rx="5" /></g><g fill="#2a1a12" font-size="17" font-weight="700" text-anchor="middle"><text x="39" y="51">鱼</text><text x="68" y="51">香</text><text x="97" y="51">肉</text></g><g class="lever"><path d="M128 56V26" stroke="#9a9fa8" stroke-width="5" stroke-linecap="round" /><circle cx="128" cy="22" r="9" fill="#d9482f" /></g></svg></BentoCard>
      <BentoCard to="/life/wordle" hue="var(--hue-life)"><div><h3>猜猜这道菜</h3><p>{{ today?.wordle_done ? '今天已经猜过，明天再来。' : '每日一题，看食材猜菜名。' }}</p></div>
        <div class="tiles" aria-hidden="true"><i v-for="(t, i) in TILES" :key="i" :class="`t${t}`" /></div></BentoCard>
      <BentoCard to="/life/checkins" class="checkins"><div><h3>美食打卡</h3><p>做完拍张照、打个分，看看亲友怎么改良同一道菜。</p></div>
        <div class="plates" aria-hidden="true"><i /><i /><i /></div></BentoCard>
    </div>
    <h2>聊</h2>
    <div class="grid one"><BentoCard to="/life/wall" hue="var(--hue-party)" class="wall"><div><h3>冰箱贴</h3><p>{{ today?.note || '给家人朋友留张便条。' }}</p></div><div class="notes" aria-hidden="true"><i /><i /><i /><i /></div></BentoCard></div>
    <h2>玩</h2>
    <div class="grid four">
      <BentoCard to="/life/ambience" hue="var(--hue-toys)"><div><h3>白噪音调音台</h3><p>雨声、壁炉、海浪，配一个番茄钟。</p></div><div class="faders" aria-hidden="true"><i v-for="(v, i) in [70, 35, 0, 55, 20]" :key="i" :style="{ '--v': `${v}%` }" /></div></BentoCard>
      <BentoCard to="/life/beat" hue="var(--hue-toys)"><div><h3>8-bit 节拍器</h3><p>点亮格子写旋律，一条链接发给朋友。</p></div><div class="beats" aria-hidden="true"><i v-for="n in 40" :key="n" :class="{ on: BEAT[(n - 1) % 8] === Math.floor((n - 1) / 8) }" /></div></BentoCard>
      <BentoCard to="/life/typing" hue="var(--hue-toys)"><div><h3>打字竞技场</h3><p>古诗词和代码，看看自己手速。</p></div><div class="keys" aria-hidden="true"><i v-for="k in 'QWERTY'" :key="k">{{ k }}</i></div></BentoCard>
      <BentoCard to="/life/pixel" hue="var(--hue-toys)"><div><h3>像素画板</h3><p>画一张，或把照片变成 8-bit 头像。</p></div><svg viewBox="0 0 8 7" class="pixels" aria-hidden="true" shape-rendering="crispEdges"><template v-for="(row, y) in FACE" :key="y"><rect v-for="(c, x) in row" :key="x" :x="x" :y="y" width="1" height="1" :fill="SHADES[Number(c)]" /></template></svg></BentoCard>
    </div>
  </div>
</template>

<style scoped>
h2 { margin: 36px 0 14px; font-size: 17px; color: var(--text); font-weight: 600; }
h3 { font-size: 18px; } .bento p { margin-top: 7px; font-size: 13.5px; line-height: 1.65; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.grid { display: grid; grid-template-columns: 1.35fr 1fr 1fr; gap: 20px; } .one { grid-template-columns: 1fr; } .four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.bento { display: flex; flex-direction: column; justify-content: space-between; gap: 22px; min-height: 222px; }
.bento > svg { align-self: flex-end; height: 96px; width: auto; }
.wide { flex-direction: row; } .wide > svg { height: 140px; margin: auto 0 -6px; } .wide > div { flex: 1; }
.lever { transform-origin: 128px 58px; transition: transform .34s var(--ease-spring); }
.tiles { display: flex; gap: 7px; } .tiles i { width: 40px; height: 40px; border-radius: 11px; background: var(--surface-3); transition: transform .34s var(--ease-spring); } .tiles .t2 { background: #2f8f5b; } .tiles .t1 { background: #c58a12; }
.checkins { grid-column: 1 / -1; flex-direction: row; align-items: center; min-height: 128px; } .checkins > div:first-child { flex: 1; min-width: 0; }
.plates { display: flex; } .plates i { width: 66px; height: 66px; margin-left: -12px; border: 5px solid #fff; border-radius: 50%; background: radial-gradient(circle at 40% 36%, #f7b267, #d9622b 70%); box-shadow: 0 0 0 1px var(--border-strong), var(--shadow-1); transition: transform .34s var(--ease-spring); } .plates i:nth-child(2) { background: radial-gradient(circle at 40% 36%, #b7e07a, #4f9a45 70%); } .plates i:nth-child(3) { background: radial-gradient(circle at 40% 36%, #ffe08a, #d9a21b 70%); }
.wall { flex-direction: row; align-items: center; min-height: 136px; } .wall > div:first-child { flex: 1; min-width: 0; }
.notes { display: flex; } .notes i { width: 62px; height: 62px; margin-left: -10px; border-radius: 3px 3px 15px 3px; background: #ffe27a; box-shadow: var(--shadow-1); transform: rotate(-6deg); transition: transform .34s var(--ease-spring); } .notes i:nth-child(2) { background: #ffb8d2; transform: rotate(5deg) translateY(-8px); } .notes i:nth-child(3) { background: #aee0f5; transform: rotate(-3deg) translateY(6px); } .notes i:nth-child(4) { background: #c3ecb0; transform: rotate(7deg); }
.faders { display: flex; gap: 8px; height: 76px; } .faders i { position: relative; overflow: hidden; width: 24px; border-radius: 9px; background: var(--surface-3); } .faders i::after { content: ''; position: absolute; inset: auto 0 0; height: var(--v); background: var(--hue-toys); transition: height .34s var(--ease-spring); }
.beats { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; max-width: 176px; } .beats i { aspect-ratio: 1; border-radius: 4px; background: var(--surface-3); } .beats .on { background: var(--hue-toys); }
.keys { display: flex; gap: 5px; } .keys i { display: grid; place-items: center; width: 31px; height: 33px; border-radius: 8px; border: 1px solid var(--border); border-bottom-width: 4px; background: var(--surface-2); color: var(--text-h); font: 600 14px var(--mono); transition: transform .3s var(--ease-spring); }
.pixels { height: 84px !important; }
@media (hover: hover) { .bento:hover .lever { transform: scaleY(-.6); } .bento:hover .tiles i:nth-child(even) { transform: translateY(-6px); } .bento:hover .plates i { transform: translateY(-4px) rotate(-8deg); } .bento:hover .notes i:nth-child(odd) { transform: rotate(-12deg) translateY(-4px); } .bento:hover .faders i:nth-child(odd)::after { height: calc(100% - var(--v)); } .bento:hover .keys i:nth-child(3n + 1) { transform: translateY(3px); } }
@media (max-width: 1000px) { .grid:not(.one) { grid-template-columns: repeat(2, minmax(0, 1fr)); } .wide { grid-column: span 2; min-height: 150px; } }
@media (max-width: 640px) { .grid { gap: 14px; } .bento { min-height: 196px; } .bento > svg { height: 74px; } .wide { min-height: 132px; } .wide > svg { height: 112px; } h3 { font-size: 16.5px; } .bento p { font-size: 13px; line-height: 1.45; } .tiles i { width: 30px; height: 30px; border-radius: 8px; } .wall, .checkins { min-height: 100px; } .plates i { width: 48px; height: 48px; } .notes i { width: 46px; height: 46px; } .keys i { width: 22px; height: 26px; font-size: 11px; } .faders { height: 58px; } .faders i { width: 20px; } .pixels { height: 64px !important; } }
</style>
