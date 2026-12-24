<script setup lang="ts">
/**
 * 赢下那一刻：桌边的贵族起身鞠躬。放在自己那条资源栏里，人从栏后面站起来，齐齐一躬再坐下，坐好了结算弹窗才出来。
 * 坐下以后不留在画面上，关掉弹窗还能看清最后的牌桌。
 */
import NobleArt from './NobleArt.vue'

defineProps<{ /** 先是来访过赢家的，再是还坐在桌边的 */ nobles: string[] }>()
</script>

<template>
  <div class="court" aria-hidden="true"><span v-for="(id, i) in nobles" :key="id" class="guest-of-honor" :style="{ '--i': i }"><NobleArt :id="id" bare /></span></div>
</template>

<style scoped>
.court { position: absolute; left: 0; right: 0; bottom: 100%; display: flex; justify-content: center; gap: clamp(4px, 1.6cqw, 18px); height: clamp(70px, 17cqh, 118px); padding-top: 8px; overflow: hidden; perspective: 420px; perspective-origin: 50% 100%; pointer-events: none; }
.guest-of-honor { flex: 0 1 auto; height: 100%; aspect-ratio: 1; min-width: 0; transform-origin: 50% 100%; animation: bow 1.28s calc(var(--i) * 35ms) both; }
.guest-of-honor > * { display: block; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 0 1.500px #fffdf7) drop-shadow(0 0 1.500px #fffdf7); }
img { border: 2px solid var(--ink); border-bottom: 0; border-radius: 50% 50% 0 0; object-fit: cover; }
@keyframes bow { 0% { transform: translateY(105%); animation-timing-function: cubic-bezier(.3, 1.3, .5, 1); } 22%, 32% { transform: none; animation-timing-function: ease-in-out; } 50%, 60% { transform: translateY(6%) rotateX(-52deg) scaleY(.84); animation-timing-function: ease-in-out; } 78%, 86% { transform: none; animation-timing-function: ease-in; } 100% { transform: translateY(105%); } }
</style>
