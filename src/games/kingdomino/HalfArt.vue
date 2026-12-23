<script setup lang="ts">
/** 地块的一格，画在 100 × 100 里：地形纹理加皇冠。只能放在 <svg> 内部。小图里皇冠改成金点，缩得再小也数得清。 */
import { computed } from 'vue'
import type { Half } from './data'

const props = withDefaults(defineProps<{ half: Half; /** 左右翻一下纹理，相邻的同种地形不会一模一样 */ flip?: boolean; /** 皇冠靠哪边：列里的地块中间要站国王 */ align?: 'left' | 'mid' | 'right'; mini?: boolean }>(), { align: 'mid' })
const width = computed(() => props.half.crowns * 27 + 8)
const x = computed(() => (props.align === 'left' ? 5 : props.align === 'right' ? 95 - width.value : 50 - width.value / 2))
</script>

<template>
  <g>
    <use :href="`#kd-${half.kind}`" width="100" height="100" :transform="flip ? 'translate(100 0) scale(-1 1)' : undefined" />
    <template v-if="half.crowns">
      <g v-if="mini"><circle v-for="i in half.crowns" :key="i" :cx="50 + (i - (half.crowns + 1) / 2) * 31" cy="50" r="14.500" fill="#ffd34d" stroke="#3b2503" stroke-width="6" /></g>
      <g v-else :transform="`translate(${x} 66)`"><rect :width="width" height="30" rx="10" fill="#1c160c" opacity=".72" /><use v-for="i in half.crowns" :key="i" href="#kd-crown" :x="4 + (i - 1) * 27" y="3.500" width="27" height="23.400" /></g>
    </template>
  </g>
</template>
