<script setup lang="ts">
/** 全屏演出：炸弹、王炸的闪光，飞机掠过，顺子连对的名字，春天横幅，地主亮相。不挡操作。 */
import RoleIcon from './RoleIcon.vue'

export interface Fx { key: number; kind: 'bomb' | 'rocket' | 'plane' | 'chain' | 'spring' | 'crown' | 'void'; text: string; note?: string }
defineProps<{ fx: Fx | null }>()
</script>

<template>
  <div class="fx" aria-hidden="true">
    <div v-if="fx" :key="fx.key" class="show" :class="`is-${fx.kind}`">
      <template v-if="fx.kind === 'bomb' || fx.kind === 'rocket'">
        <i class="flash" /><i class="ring" /><i class="ring late" />
        <svg v-if="fx.kind === 'rocket'" class="missile" viewBox="0 0 60 120"><path d="M30 4c13 14 17 32 17 50v26H13V54C13 36 17 18 30 4Z" fill="#f8fafc" /><path d="M30 4c6 6 10 14 13 23H17C20 18 24 10 30 4Z" fill="#e11d48" /><circle cx="30" cy="46" r="7" fill="#38bdf8" stroke="#1e3a8a" stroke-width="3" /><path d="M13 58 2 84l11-5ZM47 58l11 26-11-5Z" fill="#e11d48" /><path d="M20 80h20l-10 36Z" fill="#fbbf24" /><path d="M24 80h12l-6 22Z" fill="#fff7d6" /></svg>
        <svg v-else class="spark" viewBox="-50 -50 100 100"><path d="M0-48 10-20 34-34 22-9 48 0 22 9 34 34 10 20 0 48-10 20-34 34-22 9-48 0-22-9-34-34-10-20Z" fill="#fbbf24" /><path d="M0-28 6-11 20-20 13-5 28 0 13 5 20 20 6 11 0 28-6 11-20 20-13 5-28 0-13-5-20-20-6-11Z" fill="#fff7d6" /></svg>
      </template>
      <svg v-else-if="fx.kind === 'plane'" class="plane" viewBox="0 0 120 60"><path d="M8 30c0-5 8-8 20-8h58c16 0 28 5 28 9s-12 8-28 8H28C16 39 8 35 8 30Z" fill="#e2e8f0" /><path d="M52 24 34 2h12l30 22ZM52 37 34 58h12l30-21Z" fill="#6366f1" /><path d="M14 26 4 10h9l13 14Z" fill="#6366f1" /><path d="M92 25c8 1 14 3 18 6H92Z" fill="#38bdf8" /></svg>
      <span v-else-if="fx.kind === 'spring'" class="petals"><svg v-for="i in 12" :key="i" viewBox="-12 -12 24 24" :style="{ '--i': i, left: `${(i * 37) % 100}%` }"><path v-for="a in 5" :key="a" d="M0 0C-5-3-4-10 0-11 4-10 5-3 0 0Z" fill="#fda4af" :transform="`rotate(${a * 72})`" /><circle r="2" fill="#fde047" /></svg></span>
      <strong class="word"><RoleIcon v-if="fx.kind === 'crown'" landlord />{{ fx.text }}<small v-if="fx.note">{{ fx.note }}</small></strong>
    </div>
  </div>
</template>

<style scoped>
.fx { position: absolute; z-index: 30; inset: 0; overflow: hidden; pointer-events: none; }
.show { position: absolute; inset: 0; display: grid; place-items: center; }
.show > * { grid-area: 1 / 1; }
.word { display: grid; justify-items: center; gap: 4px; padding: 6px 30px 9px; color: #fff; font-size: clamp(30px, 9cqw, 68px); font-weight: 900; letter-spacing: .08em; line-height: 1.25; text-shadow: 0 2px 0 #7c2d12, 0 5px 18px #000a; white-space: nowrap; }
.word small { font-size: 15px; font-weight: 650; letter-spacing: 0; text-shadow: 0 1px 4px #000c; }
.is-chain .word, .is-crown .word, .is-void .word { border-radius: 99px; background: linear-gradient(100deg, #4f46e5, #0891b2); box-shadow: 0 14px 34px -10px #000a; font-size: clamp(19px, 5.5cqw, 32px); letter-spacing: .04em; text-shadow: 0 1px 3px #0008; }
.is-crown .word { grid-auto-flow: column; align-items: center; gap: 9px; background: linear-gradient(100deg, #92400e, #d97706); }
.is-void .word { background: #334155; font-size: clamp(16px, 4.5cqw, 24px); }
.is-plane .word { font-size: clamp(24px, 7cqw, 46px); text-shadow: 0 2px 0 #312e81, 0 5px 16px #000a; }
.is-spring .word { width: 100%; padding-block: 14px; background: linear-gradient(90deg, transparent, #db2777e6 22%, #e11d48e6 78%, transparent); text-shadow: 0 2px 0 #881337, 0 4px 14px #0008; }
.spark { width: min(62cqw, 340px); } .missile { width: min(17cqw, 84px); }
.plane { width: min(40cqw, 230px); filter: drop-shadow(0 12px 12px #0006); }
.petals { position: absolute; inset: 0; } .petals svg { position: absolute; top: -30px; width: 24px; }
.flash, .ring { display: block; }
@media (prefers-reduced-motion: no-preference) {
  .flash { position: absolute; inset: 0; background: radial-gradient(circle, #fff 0, #fbbf24 26%, #ea580ccc 52%, transparent 78%); animation: flash .75s ease-out both; } .is-rocket .flash { background: radial-gradient(circle, #fff 0, #a5b4fc 24%, #6d28d9cc 54%, transparent 80%); animation-duration: 1.1s; }
  .ring { width: 90px; height: 90px; border: 9px solid #fde68a; border-radius: 50%; animation: ring .7s ease-out both; } .late { animation-delay: .13s; } .is-rocket .ring { border-color: #c7d2fe; }
  .spark { animation: spark .9s var(--ease-out) both; } .missile { animation: missile 1.25s cubic-bezier(.5, 0, .7, .4) both; }
  .word { animation: slam 1s var(--ease-out) both; } .is-rocket .word { animation-duration: 1.35s; } .is-spring .word { animation: banner 1.9s ease both; }
  .is-chain .word, .is-crown .word, .is-void .word { animation: popup 1s ease both; } .is-crown .word, .is-void .word { animation-duration: 1.3s; }
  .plane { animation: swoop 1.1s cubic-bezier(.3, .5, .6, .7) both; } .is-plane .word { animation: popup 1.1s ease both; translate: 0 46px; }
  .petals svg { animation: fall 1.9s linear both; animation-delay: calc(var(--i) * 45ms); }
}
@keyframes flash { 0% { opacity: 0; } 12% { opacity: .95; } 100% { opacity: 0; } }
@keyframes ring { from { opacity: 1; transform: scale(.2); } to { opacity: 0; transform: scale(8); border-width: 1px; } }
@keyframes spark { 0% { opacity: 0; transform: scale(.1) rotate(-50deg); } 28% { opacity: 1; transform: scale(1.1) rotate(6deg); } 65% { opacity: .9; transform: scale(1) rotate(10deg); } 100% { opacity: 0; transform: scale(1.25) rotate(16deg); } }
@keyframes missile { 0% { opacity: 0; transform: translateY(60cqh); } 15% { opacity: 1; } 100% { opacity: 1; transform: translateY(-90cqh); } }
@keyframes slam { 0% { opacity: 0; transform: scale(3); } 22% { opacity: 1; transform: scale(.94); } 34% { transform: scale(1.04); } 78% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(1.08); } }
@keyframes banner { 0% { opacity: 0; transform: scaleX(.3); } 18% { opacity: 1; transform: none; } 82% { opacity: 1; transform: none; } 100% { opacity: 0; } }
@keyframes popup { 0% { opacity: 0; transform: translateY(20px) scale(.7); } 20% { opacity: 1; transform: translateY(-3px) scale(1.05); } 32% { transform: none; } 78% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-14px); } }
@keyframes swoop { 0% { opacity: 0; transform: translate(-70cqw, 26px) rotate(-7deg); } 20% { opacity: 1; } 50% { transform: translate(0, -10px) rotate(-3deg); } 85% { opacity: 1; } 100% { opacity: 0; transform: translate(70cqw, -50px) rotate(-10deg); } }
@keyframes fall { to { transform: translate(40px, 110cqh) rotate(320deg); } }
</style>
