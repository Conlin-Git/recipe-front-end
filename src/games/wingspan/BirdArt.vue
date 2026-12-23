<script setup lang="ts">
/** 一种鸟的插画：有素材用素材，没有就按参数画出来。背景跟着鸟的栖息地走。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { LOOKS, shapeOf } from './art'
import { BIRDS } from './data'

const props = defineProps<{ kind: number }>()
const look = computed(() => LOOKS[props.kind - 1]!)
const shape = computed(() => shapeOf(look.value))
const home = computed(() => (look.value.pose === 'swim' ? 2 : BIRDS[props.kind - 1]!.homes[0]!))
const SKY = [['#d5e6cf', '#a9c9a5'], ['#f6e9c4', '#e6cf94'], ['#d3e8ee', '#9cc6d3']]
const id = computed(() => `wb${props.kind}`)
</script>

<template>
  <AssetImage class="bird-art" :src="`wingspan/birds/b${kind}`">
    <template #fallback>
      <svg class="bird-art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient :id="`${id}s`" x1="0" y1="0" x2="0" y2="1"><stop offset="0" :stop-color="SKY[home]![0]" /><stop offset="1" :stop-color="SKY[home]![1]" /></linearGradient>
          <linearGradient :id="`${id}w`" x1="1" y1="0" x2="0" y2=".4"><stop offset=".25" :stop-color="look.wing" /><stop offset="1" :stop-color="look.tip" /></linearGradient>
          <clipPath :id="`${id}h`"><circle :cx="shape.head.x" :cy="shape.head.y" :r="shape.head.r" /></clipPath>
        </defs>
        <rect width="400" height="300" :fill="`url(#${id}s)`" />
        <g v-if="home === 0"><path d="M36 0h22l8 300H24ZM330 0h26l12 300h-46Z" fill="#7d9a78" opacity=".45" /><circle cx="90" cy="34" r="54" fill="#7fae7a" opacity=".5" /><circle cx="318" cy="24" r="62" fill="#7fae7a" opacity=".5" /><path d="M0 268q200-42 400 0v32H0Z" fill="#6f9a69" opacity=".6" /></g>
        <g v-else-if="home === 1"><circle cx="318" cy="62" r="30" fill="#fbf4da" opacity=".85" /><path d="M0 214q120-54 220-12t180-22v120H0Z" fill="#cdb56b" opacity=".6" /><path d="M0 254q160-26 400 4v42H0Z" fill="#b49a4e" opacity=".8" /><path d="M30 268l-8-40M44 270l2-48M58 268l14-38M344 270l-10-42M360 270l4-50M374 268l14-36" stroke="#8f7a37" stroke-width="4" stroke-linecap="round" /></g>
        <g v-else><path d="M0 206h400v94H0Z" fill="#6fa9bb" opacity=".75" /><path d="M20 236h74M150 252h90M286 232h84M64 278h110M250 280h70" stroke="#e2f2f5" stroke-width="4" stroke-linecap="round" opacity=".7" /><path d="M34 214V96M50 214V128M356 210V108M372 210V142" stroke="#5c7f58" stroke-width="5" stroke-linecap="round" /><path d="M34 112V82M50 142v-26M356 124V96M372 158v-26" stroke="#7a5634" stroke-width="11" stroke-linecap="round" /></g>

        <path v-if="look.pose === 'perch'" :d="`M0 ${shape.base.y + 12} Q200 ${shape.base.y - 10} 400 ${shape.base.y + 18}`" stroke="#6b4b30" stroke-width="16" stroke-linecap="round" fill="none" />
        <g :stroke="look.legs[1]" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round" fill="none"><path v-for="(d, i) in shape.legs" :key="i" :d="d" /></g>
        <g :fill="look.tail[2]" stroke="#0002" stroke-width="1.500"><path v-for="(d, i) in shape.tail" :key="i" :d="d" /></g>
        <g v-if="look.tail[0] === 'fan' && look.spots" :fill="look.spots"><circle v-for="i in 4" :key="i" :cx="shape.base.x - 128 - (i % 2) * 26" :cy="122 + i * 20" r="7" /></g>
        <path v-if="shape.neck" :d="shape.neck" :stroke="look.face" :stroke-width="shape.neckWidth" stroke-linecap="round" fill="none" />
        <path :d="shape.body" :fill="look.back" />
        <path :d="shape.belly" :fill="look.belly" />
        <g v-if="look.spots && look.tail[0] !== 'fan'" :fill="look.spots" opacity=".85"><circle v-for="(s, i) in shape.spots" :key="i" :cx="s.x" :cy="s.y" :r="s.r" /></g>
        <path :d="shape.wing" :fill="`url(#${id}w)`" stroke="#0002" stroke-width="1.500" />
        <g :stroke="look.bars ?? '#00000030'" :stroke-width="look.bars ? 4.500 : 2.500" stroke-linecap="round" fill="none"><path v-for="(d, i) in shape.feathers" :key="i" :d="d" /></g>

        <g :fill="look.crest[1]"><path v-for="(d, i) in shape.crest" :key="i" :d="d" /></g>
        <path :d="shape.beak" :fill="look.beak[2]" /><path :d="shape.beakLine" stroke="#0004" stroke-width="1.500" />
        <circle :cx="shape.head.x" :cy="shape.head.y" :r="shape.head.r" :fill="look.face" />
        <g :clip-path="`url(#${id}h)`">
          <ellipse v-if="look.cap" :cx="shape.head.x - shape.head.r * .16" :cy="shape.head.y - shape.head.r * .82" :rx="shape.head.r * .98" :ry="shape.head.r * .56" :fill="look.cap" />
          <ellipse v-if="look.throat" :cx="shape.head.x + shape.head.r * .3" :cy="shape.head.y + shape.head.r * .86" :rx="shape.head.r * .82" :ry="shape.head.r * .46" :fill="look.throat" />
          <circle v-if="look.cheek" :cx="shape.head.x - shape.head.r * .1" :cy="shape.head.y + shape.head.r * .34" :r="shape.head.r * .42" :fill="look.cheek" />
          <path v-if="look.mask" :d="`M${shape.head.x - shape.head.r} ${shape.head.y - 2}h${shape.head.r * 2.1}`" :stroke="look.mask" :stroke-width="shape.head.r * .36" />
        </g>
        <circle v-if="look.ring" :cx="shape.head.x + shape.head.r * .3" :cy="shape.head.y - shape.head.r * .12" :r="shape.head.r * .34" :fill="look.ring" />
        <circle :cx="shape.head.x + shape.head.r * .3" :cy="shape.head.y - shape.head.r * .12" :r="shape.head.r * .22 + 1" :fill="look.eye ?? '#17181b'" />
        <circle :cx="shape.head.x + shape.head.r * .3" :cy="shape.head.y - shape.head.r * .12" :r="shape.head.r * .13" fill="#101114" />
        <circle :cx="shape.head.x + shape.head.r * .37" :cy="shape.head.y - shape.head.r * .2" :r="shape.head.r * .07" fill="#fff" />
        <g v-if="look.pose === 'swim'"><path d="M0 228q50-9 100 0t100 0 100 0 100 0v72H0Z" fill="#74aebf" opacity=".9" /><path d="M70 244h90M190 256h120M96 276h84" stroke="#e2f2f5" stroke-width="4" stroke-linecap="round" opacity=".75" /></g>
      </svg>
    </template>
  </AssetImage>
</template>

<style scoped>
.bird-art { display: block; width: 100%; height: 100%; object-fit: cover; }
</style>
