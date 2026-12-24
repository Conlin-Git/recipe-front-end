<script setup lang="ts">
/**
 * 一种鸟的插画：有素材用素材，没有就按参数画出来。背景跟着鸟的栖息地走，是淡淡一层水彩。
 * 墨线的画法：先把整只鸟的轮廓用粗墨垫一遍，再把羽色盖上去，露出来的一圈就是外轮廓，头和身体之间不会多出一道线。
 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { LOOKS, shapeOf } from './art'
import { BIRDS } from './data'

const props = defineProps<{ kind: number; /** 歪头张望 */ cock?: boolean }>()
const look = computed(() => LOOKS[props.kind - 1]!)
const shape = computed(() => shapeOf(look.value))
const home = computed(() => (look.value.pose === 'swim' ? 2 : BIRDS[props.kind - 1]!.homes[0]!))
const SKY = [['#eef3df', '#c6d9b4'], ['#fdf5dc', '#f0dba4'], ['#ecf3f1', '#bdd6db']]
const id = computed(() => `wb${props.kind}`)
/** 冠羽、喙和眼睛绕着头心转，头本身是个圆，接脖子的地方不会露缝 */
const turn = computed(() => (props.cock ? { class: 'cock', style: { transformOrigin: `${shape.value.head.x}px ${shape.value.head.y}px` } } : undefined))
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
        <g v-if="home === 0"><path d="M36 0h22l8 300H24ZM330 0h26l12 300h-46Z" fill="#a8b792" opacity=".55" /><circle cx="90" cy="34" r="54" fill="#a5c592" opacity=".5" /><circle cx="128" cy="16" r="38" fill="#b9d3a4" opacity=".55" /><circle cx="318" cy="24" r="62" fill="#a5c592" opacity=".5" /><path d="M0 268q200-42 400 0v32H0Z" fill="#8fb07f" opacity=".65" /></g>
        <g v-else-if="home === 1"><circle cx="318" cy="62" r="30" fill="#f8dc88" opacity=".9" /><path d="M0 214q120-54 220-12t180-22v120H0Z" fill="#e3c981" opacity=".6" /><path d="M0 254q160-26 400 4v42H0Z" fill="#cdb063" opacity=".75" /><path d="M30 268l-8-40M44 270l2-48M58 268l14-38M344 270l-10-42M360 270l4-50M374 268l14-36" stroke="#a88e48" stroke-width="4" stroke-linecap="round" /></g>
        <g v-else><path d="M0 206h400v94H0Z" fill="#9cc3cd" opacity=".75" /><path d="M20 236h74M150 252h90M286 232h84M64 278h110M250 280h70" stroke="#eef6f4" stroke-width="4" stroke-linecap="round" opacity=".8" /><path d="M34 214V96M50 214V128M356 210V108M372 210V142" stroke="#84a578" stroke-width="5" stroke-linecap="round" /><path d="M34 112V82M50 142v-26M356 124V96M372 158v-26" stroke="#a87c52" stroke-width="11" stroke-linecap="round" /></g>

        <path v-if="look.pose === 'perch'" :d="`M0 ${shape.base.y + 12} Q200 ${shape.base.y - 10} 400 ${shape.base.y + 18}`" stroke="#211b16" stroke-width="22" stroke-linecap="round" fill="none" />
        <template v-if="look.pose === 'perch'">
          <path :d="`M0 ${shape.base.y + 12} Q200 ${shape.base.y - 10} 400 ${shape.base.y + 18}`" stroke="#a9774a" stroke-width="15" stroke-linecap="round" fill="none" /><path :d="`M0 ${shape.base.y + 8} Q200 ${shape.base.y - 14} 400 ${shape.base.y + 14}`" stroke="#c99a68" stroke-width="4" stroke-linecap="round" fill="none" />
          <g stroke="#211b16" stroke-width="3.5" stroke-linejoin="round" :transform="`translate(0 ${shape.base.y})`"><path d="M338 2q4-26 34-30 0 26-34 30Z" fill="#7db07a" /><path d="M352 6q18-16 40-4-16 18-40 4Z" fill="#5a9a6a" /><path d="M44 4Q24-2 16-24q26 2 28 28Z" fill="#7db07a" /></g>
        </template>
        <!-- 垫底的墨线轮廓 -->
        <g fill="#211b16" stroke="#211b16" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
          <path v-for="(d, i) in shape.legs" :key="`l${i}`" :d="d" fill="none" stroke-width="11.500" /><path v-for="(d, i) in shape.tail" :key="`t${i}`" :d="d" /><path v-if="shape.neck" :d="shape.neck" fill="none" :stroke-width="shape.neckWidth + 8" />
          <path :d="shape.body" /><path :d="shape.wing" /><g v-bind="turn"><path v-for="(d, i) in shape.crest" :key="`c${i}`" :d="d" /><path :d="shape.beak" /></g><circle :cx="shape.head.x" :cy="shape.head.y" :r="shape.head.r" />
        </g>
        <g :stroke="look.legs[1]" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round" fill="none"><path v-for="(d, i) in shape.legs" :key="i" :d="d" /></g>
        <g :fill="look.tail[2]" stroke="#211b16" stroke-opacity=".55" stroke-width="2"><path v-for="(d, i) in shape.tail" :key="i" :d="d" /></g>
        <g v-if="look.tail[0] === 'fan' && look.spots" :fill="look.spots"><circle v-for="i in 4" :key="i" :cx="shape.base.x - 128 - (i % 2) * 26" :cy="122 + i * 20" r="7" /></g>
        <path v-if="shape.neck" :d="shape.neck" :stroke="look.face" :stroke-width="shape.neckWidth" stroke-linecap="round" fill="none" />
        <path :d="shape.body" :fill="look.back" />
        <path :d="shape.belly" :fill="look.belly" />
        <g v-if="look.spots && look.tail[0] !== 'fan'" :fill="look.spots" opacity=".85"><circle v-for="(s, i) in shape.spots" :key="i" :cx="s.x" :cy="s.y" :r="s.r" /></g>
        <path :d="shape.wing" :fill="`url(#${id}w)`" stroke="#211b16" stroke-opacity=".55" stroke-width="2" />
        <g :stroke="look.bars ?? '#211b1652'" :stroke-width="look.bars ? 4.500 : 2.500" stroke-linecap="round" fill="none"><path v-for="(d, i) in shape.feathers" :key="i" :d="d" /></g>

        <g v-bind="turn">
          <g :fill="look.crest[1]"><path v-for="(d, i) in shape.crest" :key="i" :d="d" /></g>
          <path :d="shape.beak" :fill="look.beak[2]" /><path :d="shape.beakLine" stroke="#211b16" stroke-opacity=".5" stroke-width="2" />
          <circle :cx="shape.head.x" :cy="shape.head.y" :r="shape.head.r" :fill="look.face" />
          <g :clip-path="`url(#${id}h)`">
            <ellipse v-if="look.cap" :cx="shape.head.x - shape.head.r * .16" :cy="shape.head.y - shape.head.r * .82" :rx="shape.head.r * .98" :ry="shape.head.r * .56" :fill="look.cap" />
            <ellipse v-if="look.throat" :cx="shape.head.x + shape.head.r * .3" :cy="shape.head.y + shape.head.r * .86" :rx="shape.head.r * .82" :ry="shape.head.r * .46" :fill="look.throat" />
            <circle v-if="look.cheek" :cx="shape.head.x - shape.head.r * .1" :cy="shape.head.y + shape.head.r * .34" :r="shape.head.r * .42" :fill="look.cheek" />
            <path v-if="look.mask" :d="`M${shape.head.x - shape.head.r} ${shape.head.y - 2}h${shape.head.r * 2.1}`" :stroke="look.mask" :stroke-width="shape.head.r * .36" />
          </g>
          <circle v-if="look.ring" :cx="shape.head.x + shape.head.r * .3" :cy="shape.head.y - shape.head.r * .12" :r="shape.head.r * .34" :fill="look.ring" />
          <circle :cx="shape.head.x + shape.head.r * .3" :cy="shape.head.y - shape.head.r * .12" :r="shape.head.r * .22 + 1" :fill="look.eye ?? '#211b16'" />
          <circle :cx="shape.head.x + shape.head.r * .3" :cy="shape.head.y - shape.head.r * .12" :r="shape.head.r * .13" fill="#211b16" />
          <circle :cx="shape.head.x + shape.head.r * .37" :cy="shape.head.y - shape.head.r * .2" :r="shape.head.r * .07" fill="#fffdf7" />
        </g>
        <g v-if="look.pose === 'swim'"><path d="M0 228q50-9 100 0t100 0 100 0 100 0v72H0Z" fill="#9cc3cd" /><path d="M0 228q50-9 100 0t100 0 100 0 100 0" fill="none" stroke="#211b16" stroke-width="3.5" stroke-linecap="round" /><path d="M70 244h90M190 256h120M96 276h84" stroke="#eef6f4" stroke-width="4" stroke-linecap="round" opacity=".75" /></g>
      </svg>
    </template>
  </AssetImage>
</template>

<style scoped>
.bird-art { display: block; width: 100%; height: 100%; object-fit: cover; }
/* 歪一下，停住看看，再歪回来 */
.cock { animation: cock 5.6s ease-in-out infinite; }
@keyframes cock { 0%, 10%, 62%, 100% { transform: none; } 17%, 34% { transform: rotate(-15deg); } 41%, 55% { transform: rotate(10deg); } }
</style>
