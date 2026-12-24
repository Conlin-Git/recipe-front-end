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
        <svg v-if="fx.kind === 'rocket'" class="missile" viewBox="0 0 60 120"><g stroke="#211b16" stroke-width="2.400" stroke-linejoin="round"><path d="M20 80h20l-10 36Z" fill="#f6d365" /><path d="M24 80h12l-6 20Z" fill="#fffdf7" stroke="none" /><path d="M13 58 2 84l11-5ZM47 58l11 26-11-5Z" fill="#d94a2b" /><path d="M30 4c13 14 17 32 17 50v26H13V54C13 36 17 18 30 4Z" fill="#fffdf7" /><path d="M30 4c6 6 10 14 13 23H17C20 18 24 10 30 4Z" fill="#d94a2b" /><circle cx="30" cy="46" r="7" fill="#7fb0d6" /><path d="M13 70h34" stroke="#c4821a" stroke-width="4" /></g></svg>
        <svg v-else class="burst" viewBox="-50 -50 100 100"><path d="M0-48 10-20 34-34 22-9 48 0 22 9 34 34 10 20 0 48-10 20-34 34-22 9-48 0-22-9-34-34-10-20Z" fill="#f6d365" stroke="#211b16" stroke-width="2.400" stroke-linejoin="round" /><path d="M0-28 6-11 20-20 13-5 28 0 13 5 20 20 6 11 0 28-6 11-20 20-13 5-28 0-13-5-20-20-6-11Z" fill="#fff3d0" /></svg>
      </template>
      <svg v-else-if="fx.kind === 'plane'" class="plane" viewBox="0 0 120 60"><g stroke="#211b16" stroke-width="2.200" stroke-linejoin="round"><path d="M52 24 34 2h12l30 22Z" fill="#2d7353" /><path d="M14 26 4 10h9l13 14Z" fill="#d94a2b" /><path d="M8 30c0-5 8-8 20-8h58c16 0 28 5 28 9s-12 8-28 8H28C16 39 8 35 8 30Z" fill="#fffdf7" /><path d="M52 35 34 58h12l30-23Z" fill="#2d7353" /><path d="M92 25c8 1 14 3 18 6H92Z" fill="#7fb0d6" /><path d="M30 31h52" fill="none" stroke="#c4821a" stroke-width="2.600" stroke-dasharray="5 6" stroke-linecap="round" /></g></svg>
      <span v-else-if="fx.kind === 'spring'" class="petals"><svg v-for="i in 12" :key="i" viewBox="-12 -12 24 24" :style="{ '--i': i, left: `${(i * 37) % 100}%` }"><path v-for="a in 5" :key="a" d="M0 0C-5-3-4-10 0-11 4-10 5-3 0 0Z" fill="#f3a3ba" stroke="#211b16" stroke-width=".700" :transform="`rotate(${a * 72})`" /><circle r="2" fill="#f6d365" /></svg></span>
      <strong class="word"><RoleIcon v-if="fx.kind === 'crown'" landlord />{{ fx.text }}<small v-if="fx.note">{{ fx.note }}</small></strong>
    </div>
  </div>
</template>

<style scoped>
.fx { position: absolute; z-index: 30; inset: 0; overflow: hidden; pointer-events: none; }
.show { position: absolute; inset: 0; display: grid; place-items: center; }
.show > * { grid-area: 1 / 1; }
.word { display: grid; justify-items: center; gap: 4px; padding: 6px 30px 9px; color: var(--ivory); font-size: clamp(30px, 9cqw, 68px); font-weight: 900; letter-spacing: .08em; line-height: 1.25; text-shadow: 2px 2px 0 var(--ink), -2px 2px 0 var(--ink), 2px -2px 0 var(--ink), -2px -2px 0 var(--ink), 0 5px 0 #a63218; white-space: nowrap; }
.word small { font-size: 15px; font-weight: 650; letter-spacing: 0; text-shadow: 1px 1px 0 var(--ink), -1px 1px 0 var(--ink), 1px -1px 0 var(--ink), -1px -1px 0 var(--ink); }
.is-chain .word, .is-crown .word, .is-void .word { border-radius: 99px; background: var(--paint-green); box-shadow: 0 0 0 1.5px var(--ink), 0 4px 0 1.5px #1c4f38; font-size: clamp(19px, 5.5cqw, 32px); letter-spacing: .04em; text-shadow: 0 1.5px 0 #211b1699; }
.is-crown .word { grid-auto-flow: column; align-items: center; gap: 9px; background: var(--paint-gold); box-shadow: 0 0 0 1.5px var(--ink), 0 4px 0 1.5px var(--brass-dark); }
.is-void .word { background: #6b5f52; box-shadow: 0 0 0 1.5px var(--ink), 0 4px 0 1.5px #453a30; font-size: clamp(16px, 4.5cqw, 24px); }
.is-plane .word { font-size: clamp(24px, 7cqw, 46px); text-shadow: 2px 2px 0 var(--ink), -2px 2px 0 var(--ink), 2px -2px 0 var(--ink), -2px -2px 0 var(--ink), 0 4px 0 #1c4f38; }
.is-spring .word { width: 100%; padding-block: 14px; background: linear-gradient(90deg, transparent, #e66487e6 22%, #d94a2be6 78%, transparent); text-shadow: 2px 2px 0 var(--ink), -2px 2px 0 var(--ink), 2px -2px 0 var(--ink), -2px -2px 0 var(--ink); }
.burst { width: min(62cqw, 340px); } .missile { width: min(17cqw, 84px); }
.plane { width: min(40cqw, 230px); filter: drop-shadow(0 12px 8px rgba(38, 28, 16, .3)); }
.petals { position: absolute; inset: 0; } .petals svg { position: absolute; top: -30px; width: 24px; }
.flash, .ring { display: block; }
@media (prefers-reduced-motion: no-preference) {
  .flash { position: absolute; inset: 0; background: radial-gradient(circle, #fffdf7 0, #f6d365 26%, #d94a2bcc 52%, transparent 78%); animation: flash .75s ease-out both; } .is-rocket .flash { background: radial-gradient(circle, #fffdf7 0, #ffd9b0 22%, #c4821acc 46%, #a63218cc 62%, transparent 82%); animation-duration: 1.1s; }
  .ring { width: 90px; height: 90px; border: 9px solid #ffe9a8; border-radius: 50%; animation: ring .7s ease-out both; } .late { animation-delay: .13s; } .is-rocket .ring { border-color: #f6b48c; }
  .burst { animation: burst .9s var(--ease-out) both; } .missile { animation: missile 1.25s cubic-bezier(.5, 0, .7, .4) both; }
  .word { animation: slam 1s var(--ease-out) both; } .is-rocket .word { animation-duration: 1.35s; } .is-spring .word { animation: banner 1.9s ease both; }
  .is-chain .word, .is-crown .word, .is-void .word { animation: popup 1s ease both; } .is-crown .word, .is-void .word { animation-duration: 1.3s; }
  .plane { animation: swoop 1.1s cubic-bezier(.3, .5, .6, .7) both; } .is-plane .word { animation: popup 1.1s ease both; translate: 0 46px; }
  .petals svg { animation: fall 1.9s linear both; animation-delay: calc(var(--i) * 45ms); }
}
@keyframes flash { 0% { opacity: 0; } 12% { opacity: .95; } 100% { opacity: 0; } }
@keyframes ring { from { opacity: 1; transform: scale(.2); } to { opacity: 0; transform: scale(8); border-width: 1px; } }
@keyframes burst { 0% { opacity: 0; transform: scale(.1) rotate(-50deg); } 28% { opacity: 1; transform: scale(1.1) rotate(6deg); } 65% { opacity: .9; transform: scale(1) rotate(10deg); } 100% { opacity: 0; transform: scale(1.25) rotate(16deg); } }
@keyframes missile { 0% { opacity: 0; transform: translateY(60cqh); } 15% { opacity: 1; } 100% { opacity: 1; transform: translateY(-90cqh); } }
@keyframes slam { 0% { opacity: 0; transform: scale(3); } 22% { opacity: 1; transform: scale(.94); } 34% { transform: scale(1.04); } 78% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(1.08); } }
@keyframes banner { 0% { opacity: 0; transform: scaleX(.3); } 18% { opacity: 1; transform: none; } 82% { opacity: 1; transform: none; } 100% { opacity: 0; } }
@keyframes popup { 0% { opacity: 0; transform: translateY(20px) scale(.7); } 20% { opacity: 1; transform: translateY(-3px) scale(1.05); } 32% { transform: none; } 78% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-14px); } }
@keyframes swoop { 0% { opacity: 0; transform: translate(-70cqw, 26px) rotate(-7deg); } 20% { opacity: 1; } 50% { transform: translate(0, -10px) rotate(-3deg); } 85% { opacity: 1; } 100% { opacity: 0; transform: translate(70cqw, -50px) rotate(-10deg); } }
@keyframes fall { to { transform: translate(40px, 110cqh) rotate(320deg); } }
</style>
