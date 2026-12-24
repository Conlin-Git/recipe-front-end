<script setup lang="ts">
/** 角色牌；card 为 null 时是牌背。尺寸由外层宽度决定，文字用 cqw 跟着缩放，窄到看不清时只留点数和名字。 */
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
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
    <CardBack v-else class="shot" seal="信" tone="#d9647f" />
  </span>
</template>

<style scoped>
/* 投影末尾接 --lift-shadow；没有抬起效果的牌里它不存在，用透明值兜底 */
.role-card { position: relative; display: block; overflow: hidden; width: 100%; aspect-ratio: 360 / 520; border: 1.5px solid var(--ink); border-radius: 7% / 4.9%; background: var(--ivory); box-shadow: 0 2.5px 0 var(--ivory-edge), 0 5px 9px -3px rgba(38, 28, 16, .32), var(--lift-shadow, 0 0 #0000); container-type: inline-size; user-select: none; -webkit-user-select: none; }
.shot { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; }
/* 点数是一枚火漆印：边缘压出深色一圈，中间微微鼓起 */
.pip { position: absolute; top: 4cqw; left: 4cqw; display: grid; place-items: center; width: 23cqw; height: 23cqw; border: max(1px, 1.3cqw) solid var(--ink); border-radius: 48% 52% 50% 50% / 52% 48% 52% 48%; background: radial-gradient(circle at 36% 28%, color-mix(in srgb, var(--tone) 78%, #fffdf7), var(--tone) 58%); color: var(--ivory); font-size: 15cqw; font-weight: 800; line-height: 1; box-shadow: inset 0 0 0 max(1px, 1.5cqw) color-mix(in srgb, var(--tone) 74%, #211b16); font-variant-numeric: tabular-nums; }
/* 这种牌一共几张 */
.copies { position: absolute; top: 6cqw; right: 6cqw; display: flex; gap: 1.6cqw; padding: 1.8cqw 2.4cqw; border-radius: 9cqw; background: #211b1699; } .copies i { width: 3.4cqw; height: 3.4cqw; border-radius: 50%; background: #ffe9a8; }
.plate { position: absolute; inset: auto 3.5cqw 3cqw; display: grid; align-content: center; gap: .5cqw; min-height: 47cqw; padding: 3cqw 4cqw 3.4cqw; border: max(1px, 1.1cqw) solid var(--ink); border-radius: 5cqw; background: linear-gradient(var(--ivory), #faf1de); text-align: center; }
.plate strong { color: var(--tone); font-size: max(13px, 13cqw); font-weight: 800; line-height: 1.25; letter-spacing: .04em; }
.plate small { color: #4a3f35; font-size: max(11px, 8.4cqw); line-height: 1.38; text-wrap: balance; }
[data-theme='dark'] .role-card:not(.back) { filter: brightness(.9); }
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
