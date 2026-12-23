<script setup lang="ts">
/** 角色牌；card 为 null 时是牌背。尺寸由外层宽度决定，文字用 cqw 跟着缩放，窄到看不清时只留点数和名字。 */
import AssetImage from '../../components/games/AssetImage.vue'
import { roleOf } from './data'
import RoleArt from './RoleArt.vue'

defineProps<{ card: number | null; lift?: boolean }>()
</script>

<template>
  <span class="role-card" :class="{ 'card-lift': lift, back: card === null }" :style="card === null ? undefined : { '--tone': roleOf(card).tone }" role="img" :aria-label="card === null ? '牌背' : `${card} 点，${roleOf(card).name}`">
    <template v-if="card !== null">
      <AssetImage class="shot" :src="`loveletter/roles/r${card}`"><template #fallback><RoleArt class="shot" :card="card" /></template></AssetImage>
      <b class="pip">{{ card }}</b>
      <span class="copies" aria-hidden="true"><i v-for="i in roleOf(card).copies" :key="i" /></span>
      <span class="plate"><strong>{{ roleOf(card).name }}</strong><small>{{ roleOf(card).text }}</small></span>
    </template>
    <svg v-else class="shot" viewBox="0 0 360 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="360" height="520" fill="#7d1f35" />
      <g stroke="#a33a50" stroke-width="3" fill="none"><path v-for="i in 9" :key="i" :d="`M${i * 80 - 420} 0l520 520M${780 - i * 80} 0l-520 520`" /></g>
      <rect x="22" y="22" width="316" height="476" rx="26" fill="none" stroke="#e9c987" stroke-width="6" /><rect x="36" y="36" width="288" height="448" rx="18" fill="none" stroke="#e9c987" stroke-opacity=".5" stroke-width="2.5" />
      <rect x="74" y="188" width="212" height="144" rx="12" fill="#f8ecd6" stroke="#c39a5c" stroke-width="5" /><path d="M77 194l103 78 103-78" fill="none" stroke="#c39a5c" stroke-width="5" stroke-linejoin="round" />
      <circle cx="180" cy="270" r="34" fill="#c92f55" stroke="#8e1637" stroke-width="5" /><path d="M180 262c-8-12-25-4-19 11 4 8 12 13 19 19 7-6 15-11 19-19 6-15-11-23-19-11z" fill="#ffdbe5" />
    </svg>
  </span>
</template>

<style scoped>
/* 投影末尾接 --lift-shadow；没有抬起效果的牌里它不存在，用透明值兜底 */
.role-card { position: relative; display: block; overflow: hidden; width: 100%; aspect-ratio: 360 / 520; border: 1px solid #0003; border-radius: 7% / 4.9%; background: #fbf4e6; box-shadow: 0 2px 6px #0004, var(--lift-shadow, 0 0 #0000); container-type: inline-size; user-select: none; -webkit-user-select: none; }
.shot { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; }
.pip { position: absolute; top: 4cqw; left: 4cqw; display: grid; place-items: center; width: 23cqw; height: 23cqw; border: max(1.5px, 1.6cqw) solid #fff6e0; border-radius: 50%; background: var(--tone); color: #fff; font-size: 15cqw; font-weight: 800; line-height: 1; box-shadow: 0 1px 4px #0005; font-variant-numeric: tabular-nums; }
/* 这种牌一共几张 */
.copies { position: absolute; top: 6cqw; right: 6cqw; display: flex; gap: 1.6cqw; padding: 1.8cqw 2.4cqw; border-radius: 9cqw; background: #2b1c1480; } .copies i { width: 3.4cqw; height: 3.4cqw; border-radius: 50%; background: #fff1cf; }
.plate { position: absolute; inset: auto 3.5cqw 3cqw; display: grid; align-content: center; gap: .5cqw; min-height: 47cqw; padding: 3cqw 4cqw 3.4cqw; border: 1px solid color-mix(in srgb, var(--tone) 45%, #d9c49b); border-radius: 5cqw; background: #fdf7eaf2; text-align: center; }
.plate strong { color: var(--tone); font-size: max(13px, 13cqw); font-weight: 800; line-height: 1.25; letter-spacing: .04em; }
.plate small { color: #4a3a2e; font-size: max(11px, 8.4cqw); line-height: 1.38; text-wrap: balance; }
/* 小牌：点数放大，只写名字 */
@container (max-width: 84px) {
  .copies, .plate small { display: none; }
  .plate { min-height: 0; padding: 1cqw 0; } .plate strong { font-size: max(11px, 17cqw); letter-spacing: 0; }
  .pip { width: 32cqw; height: 32cqw; font-size: 22cqw; }
}
@container (max-width: 50px) {
  .plate { display: none; }
  .pip { top: 50%; left: 50%; width: 66cqw; height: 66cqw; font-size: max(11px, 44cqw); translate: -50% -50%; }
}
</style>
