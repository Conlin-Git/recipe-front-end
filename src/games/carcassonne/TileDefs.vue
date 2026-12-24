<script setup lang="ts">
/**
 * 24 种地形块的矢量图，整页只定义一次，别处用 <use> 引用。
 * 每种分两层：cc-g 是草地底色，cc-t 是路、城和树。两层之间可以垫一层染色，终局清点草地时不会糊住路和城。
 */
import { ART } from './art'
import { TYPES } from './data'

const TREE = [['#4a8a55', '#78b37c'], ['#5f9648', '#90bf6c'], ['#357a57', '#62a884']] as const
const LIMITS = { clip: 'inset(0)' }
</script>

<template>
  <svg class="cc-defs" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="cc-spire" x1="0" x2="1"><stop offset=".5" stop-color="#5b8db5" /><stop offset=".5" stop-color="#2d6699" /></linearGradient>
      <radialGradient id="cc-yard"><stop offset=".72" stop-color="#dceab0" /><stop offset="1" stop-color="#c3dc92" /></radialGradient>
      <!-- 水彩晕染：草地上深浅不一的两三团 -->
      <radialGradient id="cc-blot"><stop offset="0" stop-color="#d3e6a4" stop-opacity=".75" /><stop offset=".7" stop-color="#d3e6a4" stop-opacity=".3" /><stop offset="1" stop-color="#d3e6a4" stop-opacity="0" /></radialGradient><radialGradient id="cc-blot-d"><stop offset="0" stop-color="#86b566" stop-opacity=".5" /><stop offset="1" stop-color="#86b566" stop-opacity="0" /></radialGradient>
      <g id="cc-tuft" fill="none" stroke-linecap="round"><path d="M-1.900 0Q-1.700-2-2.600-3.200M0 0V-3.900M1.900 0Q1.700-2 2.600-3.200" stroke="#5f8f45" stroke-width="1" /></g>
      <clipPath id="cc-square"><rect width="100" height="100" /></clipPath>

      <template v-for="(art, i) in ART" :key="i">
        <symbol :id="`cc-g${i}`" viewBox="0 0 100 100">
          <rect width="100" height="100" fill="#a9cf81" />
          <circle v-for="(u, k) in art.tufts.slice(0, 5)" :key="`b${k}`" :cx="u.x" :cy="u.y" :r="k % 2 ? 20 : 26" :fill="k % 2 ? 'url(#cc-blot-d)' : 'url(#cc-blot)'" />
          <use v-for="(u, k) in art.tufts" :key="k" href="#cc-tuft" :transform="`translate(${u.x} ${u.y}) scale(${u.s})`" />
        </symbol>
        <symbol :id="`cc-t${i}`" viewBox="0 0 100 100">
          <g clip-path="url(#cc-square)" :style="LIMITS">
            <!-- 路：土边、石面、错缝的石板 -->
            <template v-for="(f, k) in TYPES[i]!.feats" :key="`r${k}`">
              <g v-if="f.kind === 'road'" fill="none">
                <path :d="art.shapes[k]" stroke="#211b16" stroke-width="13.800" /><path :d="art.shapes[k]" stroke="#f3e4c3" stroke-width="10.800" />
                <path :d="art.shapes[k]" stroke="#d3bd8d" stroke-width="10.500" stroke-dasharray=".8 6.340" stroke-dashoffset="-3.200" /><path :d="art.shapes[k]" stroke="#d3bd8d" stroke-width=".8" />
              </g>
            </template>
            <!-- 城：夯土地面、屋顶、城墙和圆塔 -->
            <template v-for="(f, k) in TYPES[i]!.feats" :key="`c${k}`"><path v-if="f.kind === 'city'" :d="art.shapes[k]" fill="#e8cb98" /></template>
            <circle v-if="TYPES[i]!.id === 'C'" cx="50" cy="50" r="8.500" fill="#f3e4c3" stroke="#211b16" stroke-width="1.200" />
            <circle v-if="TYPES[i]!.id === 'C'" cx="50" cy="50" r="3.600" fill="#7fb3cb" stroke="#211b16" stroke-width="1.200" />
            <g v-for="(h, k) in art.houses" :key="`h${k}`" :transform="`translate(${h.x} ${h.y}) rotate(${h.a})`">
              <rect :x="-h.w / 2 + 1" :y="-h.h / 2 + 1.300" :width="h.w" :height="h.h" rx=".8" fill="#6b4e38" opacity=".35" />
              <rect :x="-h.w / 2" :y="-h.h / 2" :width="h.w" :height="h.h / 2" fill="none" :style="{ fill: h.roof[0] }" /><rect :x="-h.w / 2" y="0" :width="h.w" :height="h.h / 2" :style="{ fill: h.roof[1] }" />
              <path :d="`M${-h.w / 2} 0H${h.w / 2}`" stroke="#fffdf7" stroke-opacity=".55" stroke-width=".9" />
              <rect :x="-h.w / 2" :y="-h.h / 2" :width="h.w" :height="h.h" rx=".5" fill="none" stroke="#211b16" stroke-opacity=".8" stroke-width=".9" />
              <rect v-if="h.w > 13" :x="h.w * 0.2" :y="-h.h * 0.36" width="2.400" height="2.400" fill="#4a4037" />
            </g>
            <g v-for="(d, k) in art.walls" :key="`w${k}`" fill="none" stroke-linejoin="round">
              <path :d="d" stroke="#211b16" stroke-width="8" /><path :d="d" stroke="#e6d9bf" stroke-width="5.400" /><path :d="d" stroke="#b9a586" stroke-width="5.400" stroke-dasharray="1.800 2.800" /><path :d="d" stroke="#fffdf7" stroke-width="1.600" />
            </g>
            <g v-if="art.gate" :transform="`translate(${art.gate[0]} ${art.gate[1]})`"><rect x="-9" y="-5.500" width="18" height="11" rx="1.500" fill="#e6d9bf" stroke="#211b16" stroke-width="1.400" /><path d="M-5 5.500V1a5 5 0 0 1 10 0v4.500Z" fill="#4a4037" /></g>
            <g v-for="([x, y], k) in art.towers" :key="`o${k}`" :transform="`translate(${x} ${y})`"><circle r="4.900" fill="#f3ecde" stroke="#211b16" stroke-width="1.500" /><circle r="2.500" fill="#c98f4c" stroke="#211b16" stroke-width=".7" /></g>
            <!-- 路口：石砌小广场和一口井，路到这里就断开 -->
            <g v-if="art.plaza" transform="translate(50 50)"><circle r="12.500" fill="#ecdab2" stroke="#211b16" stroke-width="1.500" /><circle r="8.800" fill="none" stroke="#c4a878" stroke-width="1" stroke-dasharray="3 1.600" /><circle r="4.700" fill="#cfc2ab" stroke="#211b16" stroke-width="1.200" /><circle r="2.600" fill="#5b97b8" /></g>
            <circle v-if="art.abbey" cx="50" cy="45" r="26" fill="url(#cc-yard)" stroke="#6c9a4c" stroke-width="2.600" stroke-dasharray="4 1.400" />
            <g v-for="(p, k) in art.trees" :key="`t${k}`" :transform="`translate(${p.x} ${p.y})`"><circle :r="p.s" cx="1" cy="1.400" fill="#211b16" opacity=".28" /><circle :r="p.s" stroke="#211b16" stroke-width="1.100" :style="{ fill: TREE[p.tone]![0] }" /><circle :r="p.s * 0.55" :cx="-p.s * 0.22" :cy="-p.s * 0.25" :style="{ fill: TREE[p.tone]![1] }" /></g>
          </g>
        </symbol>
      </template>

      <!-- 小教堂：始终正着画，不跟着地形块转 -->
      <symbol id="cc-abbey" viewBox="-24 -30 48 52" overflow="visible">
        <ellipse cx="1" cy="17" rx="21" ry="4" fill="#211b16" opacity=".35" />
        <path d="M-5 17V-3H19V17Z" fill="#fffdf7" stroke="#211b16" stroke-width="1.500" /><path d="M-8-1 7-14 22-1Z" fill="#d9704c" stroke="#211b16" stroke-width="1.500" stroke-linejoin="round" /><path d="M7-14 22-1H7Z" fill="#b04c30" />
        <path d="M9 17V9.500a3.600 3.600 0 0 1 7.200 0V17Z" fill="#8c6239" /><circle cx="6.500" cy="3" r="2.700" fill="#8fbccf" stroke="#211b16" stroke-width="1" />
        <path d="M-17 17V-10H-5V17Z" fill="#f0e6d0" stroke="#211b16" stroke-width="1.500" /><path d="M-19-9-11-27-3-9Z" fill="url(#cc-spire)" stroke="#211b16" stroke-width="1.500" stroke-linejoin="round" />
        <path d="M-13.500 0v-3.500a2.500 2.500 0 0 1 5 0V0Z" fill="#4a4037" /><path d="M-13.500 11V7a2.500 2.500 0 0 1 5 0v4Z" fill="#8fbccf" stroke="#211b16" stroke-width=".9" /><circle cx="-11" cy="-28" r="1.700" fill="#f6d365" stroke="#211b16" stroke-width=".7" />
      </symbol>
      <!-- 盾牌：蓝底金边，中间一座塔 -->
      <symbol id="cc-shield" viewBox="-12 -13 24 27" overflow="visible">
        <path d="M-10-11.500Q0-8.500 10-11.500V0C10 7 5 11 0 13.500-5 11-10 7-10 0Z" fill="#f6d365" stroke="#211b16" stroke-width="1.400" stroke-linejoin="round" />
        <path d="M-7.300-8.300Q0-6.300 7.300-8.300V0C7.300 5.300 3.700 8.400 0 10.300-3.700 8.400-7.300 5.300-7.300 0Z" fill="#2d6699" />
        <path d="M-4.200 6V-1.500H-5V-5h2v1.400h1.600V-5h2.800v1.400H3V-5h2v3.500h-.8V6Z" fill="#fffdf7" /><path d="M-1.300 6V3.200a1.300 1.300 0 0 1 2.600 0V6Z" fill="#2d6699" />
      </symbol>
    </defs>
  </svg>
</template>

<style scoped>
.cc-defs { position: absolute; width: 0; height: 0; overflow: hidden; }
</style>
