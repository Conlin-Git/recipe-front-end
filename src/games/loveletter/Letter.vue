<script setup lang="ts">
/** 赢下整场的那一刻：火漆裂成两半，信封弹开，信自己飞了出去。一秒二放完，停在散尽的样子，不接收点击。 */
/** 裂开时蹦出来的小心：往哪飞（横、纵）、转多少、大小 */
const HEARTS = [[-92, -58, -30, 1], [-54, -104, 12, 0.7], [58, -96, -14, 0.8], [98, -44, 26, 1], [-110, 14, 8, 0.6], [112, 22, -18, 0.65]] as const
const HEART = 'M0 11C-13 2-12-9-5-9q4 0 5 5 1-5 5-5C12-9 13 2 0 11Z'
</script>

<template>
  <div class="ltr" aria-hidden="true">
    <svg viewBox="-150 -190 300 340">
      <g class="ltr-all" stroke="#211b16" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
        <path class="ltr-lid" d="M-110-60 0-140 110-60Z" fill="#e9a99c" /><rect x="-110" y="-60" width="220" height="144" rx="6" fill="#d98d7e" />
        <g class="ltr-page"><g class="ltr-fly"><rect x="-90" y="-52" width="180" height="124" rx="4" fill="#fffaf0" /><path d="M-66-24H66M-66-2H48M-66 20H60" stroke="#e66487" stroke-width="3.400" opacity=".55" /><path :d="HEART" transform="translate(52 48) scale(1.300)" fill="#d94a2b" stroke-width="2" /></g></g>
        <path d="M-110-60 -14 16q14 10 28 0L110-60V78q0 6-6 6H-104q-6 0-6-6Z" fill="#f9dfd6" /><path d="M-108 82-20 12M108 82 20 12" stroke-width="2" opacity=".5" />
        <path class="ltr-flap" d="M-110-60H110L10 24q-10 8-20 0Z" fill="#fdeae2" />
        <path v-for="([x, y, a, k], i) in HEARTS" :key="i" class="ltr-heart" :d="HEART" fill="#e66487" stroke-width="2" :style="{ '--x': `${x}px`, '--y': `${y}px`, '--a': `${a}deg`, '--k': k }" />
        <!-- 两半火漆，中间那道锯齿正好对上 -->
        <g class="ltr-seal-a"><path d="M2-26q-26-4-34 12-8 18 2 32 10 16 28 16l-8-18 10-12-10-14Z" fill="#d94a2b" /><path d="M-18-12q-8 10-2 24" fill="none" stroke="#f0937c" stroke-width="4" /></g>
        <g class="ltr-seal-b"><path d="M2-26 -8-10 2 4l-10 12 8 18q26 4 34-14 8-18 0-32-8-16-24-18Z" fill="#c4421f" /></g>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.ltr { position: absolute; z-index: 22; inset: 0; display: grid; place-items: center; background: radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--canvas) 78%, transparent), transparent 62%); pointer-events: none; animation: ltr-veil 1.2s linear both; }
.ltr svg { width: min(62cqw, 52cqh, 330px); overflow: visible; }
.ltr-all { animation: ltr-in .24s var(--ease-spring) backwards, ltr-out .26s .94s ease-in forwards; }
.ltr-seal-a, .ltr-seal-b { animation: ltr-crack .44s .3s cubic-bezier(.3, 0, .7, 1) both; } .ltr-seal-a { --x: -46px; --a: -64deg; } .ltr-seal-b { --x: 48px; --a: 58deg; }
.ltr-flap { transform-origin: 0 -60px; animation: ltr-shut .13s .4s ease-in both; } .ltr-lid { transform-origin: 0 -60px; animation: ltr-open .15s .53s ease-out both; }
.ltr-page { animation: ltr-rise .3s .56s var(--ease-out) both; } .ltr-fly { animation: ltr-fly .36s .82s cubic-bezier(.5, 0, .8, .6) both; }
.ltr-heart { animation: ltr-heart .7s .32s var(--ease-out) both; }
@keyframes ltr-veil { 0%, 100% { opacity: 0; } 14%, 78% { opacity: 1; } }
@keyframes ltr-in { from { opacity: 0; transform: translateY(26px) scale(.7); } }
@keyframes ltr-out { to { opacity: 0; transform: translateY(24px) scale(.94); } }
@keyframes ltr-crack { 0% { transform: none; } 24% { transform: translateX(calc(var(--x) * .12)) rotate(calc(var(--a) * .08)); } 55% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--x), 74px) rotate(var(--a)); } }
@keyframes ltr-shut { to { transform: scaleY(0); } }
@keyframes ltr-open { from { transform: scaleY(0); } }
@keyframes ltr-rise { to { transform: translateY(-86px); } }
@keyframes ltr-fly { 100% { opacity: 0; transform: translate(190px, -250px) rotate(26deg) scale(.55); } 60% { opacity: 1; } }
@keyframes ltr-heart { 0% { opacity: 0; transform: scale(.2); } 25% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--x), var(--y)) rotate(var(--a)) scale(calc(var(--k) * 1.5)); } }
</style>
