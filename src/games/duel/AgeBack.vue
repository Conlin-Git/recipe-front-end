<script setup lang="ts">
/** 三个时代的牌背：全站统一的方印牌背，用底色和印面的罗马数字区分——陶土 I、青瓷 II、梅紫 III。有图用图。 */
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
import { AGE_NAME } from './data'

defineProps<{ age: number }>()
const TONES = ['', '#b8623c', '#3f8580', '#7d5272']
</script>

<template>
  <span class="back" :class="`era${age}`">
    <AssetImage class="pic" :src="`duel/age-backs/a${age}`">
      <template #fallback>
        <CardBack class="pic" seal="" :tone="TONES[age]" />
      </template>
    </AssetImage>
    <b>{{ AGE_NAME[age] }}</b>
  </span>
</template>

<style scoped>
.back { position: absolute; inset: 0; display: grid; place-items: center; overflow: hidden; border-radius: calc(var(--w) * .1); box-shadow: 0 2.5px 0 var(--ivory-edge), 0 5px 7px -4px #211b1680; }
.pic { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
/* 正好落在方印的印面上：印面宽是牌宽的三成 */
b { position: relative; color: var(--ivory); font-family: Georgia, 'Times New Roman', serif; font-size: max(11px, calc(var(--w) * .19)); font-weight: 900; line-height: 1; transform: rotate(-4deg); }
.back::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1.5px var(--ink); }
</style>
