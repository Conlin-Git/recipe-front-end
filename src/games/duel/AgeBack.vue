<script setup lang="ts">
/** 三个时代的牌背：陶土拱门、青瓷水纹、靛夜星盘。有图用图，没有就画。 */
import AssetImage from '../../components/games/AssetImage.vue'
import { AGE_NAME } from './data'

defineProps<{ age: number }>()
</script>

<template>
  <span class="back" :class="`era${age}`">
    <AssetImage class="pic" :src="`duel/age-backs/a${age}`">
      <template #fallback>
        <svg class="pic" viewBox="0 0 100 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <g v-if="age === 1"><rect width="100" height="120" fill="#a9603a" /><path v-for="i in 7" :key="i" :d="`M0 ${i * 17}h100`" stroke="#8c4a29" stroke-width="1.5" /><path v-for="i in 21" :key="`b${i}`" :d="`M${((i * 29) % 100) + 4} ${Math.floor((i - 1) / 3) * 17}v17`" stroke="#8c4a29" stroke-width="1.5" /><path d="M24 104V58a26 26 0 0 1 52 0v46Z" fill="#5f2d18" /><path d="M24 104V58a26 26 0 0 1 52 0v46" fill="none" stroke="#f0c58d" stroke-width="4" /></g>
          <g v-else-if="age === 2"><rect width="100" height="120" fill="#1f7a78" /><g fill="none" stroke="#3aa39d" stroke-width="2.5"><template v-for="y in 6" :key="y"><circle v-for="x in 6" :key="x" :cx="(x - 1) * 22 + (y % 2) * 11" :cy="y * 22 - 8" r="11" /><circle v-for="x in 6" :key="`i${x}`" :cx="(x - 1) * 22 + (y % 2) * 11" :cy="y * 22 - 8" r="5.5" /></template></g><path d="M50 24 82 60 50 96 18 60Z" fill="#0e4f51" stroke="#c9eee3" stroke-width="3.5" /></g>
          <g v-else><rect width="100" height="120" fill="#2b2a63" /><g stroke="#5a59a8" stroke-width="1.5"><path v-for="i in 12" :key="i" :d="`M50 60 ${50 + 90 * Math.cos(i * Math.PI / 6)} ${60 + 90 * Math.sin(i * Math.PI / 6)}`" /></g><circle cx="50" cy="60" r="36" fill="#1b1a47" stroke="#e8c670" stroke-width="3.5" /><circle cx="50" cy="60" r="29" fill="none" stroke="#e8c670" stroke-dasharray="2 5" stroke-width="2" /></g>
        </svg>
      </template>
    </AssetImage>
    <b>{{ AGE_NAME[age] }}</b>
  </span>
</template>

<style scoped>
.back { position: absolute; inset: 0; display: grid; place-items: center; overflow: hidden; border-radius: calc(var(--w) * .1); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .2), 0 2px 5px rgba(0, 0, 0, .4); }
.pic { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
b { position: relative; color: #fff3d2; font-family: Georgia, 'Times New Roman', serif; font-size: max(12px, calc(var(--h) * .26)); letter-spacing: .04em; text-shadow: 0 2px 4px rgba(0, 0, 0, .6); }
.back::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 2px rgba(255, 240, 200, .25); }
</style>
