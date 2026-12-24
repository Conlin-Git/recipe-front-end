<script setup lang="ts">
/**
 * 赢下那一刻：自己拼好的被子抖开，盖住方糖。包在被子外面，画面只在原来那一格里动，不往外占地方：
 * 被子往上一掀、抖两下，落下来时略小一圈，方糖从被头露出脸。没赢时什么都不多出来。
 */
import MascotFigure from '../../components/mascot/MascotFigure.vue'

defineProps<{ on?: boolean }>()
</script>

<template>
  <span class="tucked" :class="{ on }"><MascotFigure v-if="on" class="sleeper" mood="happy" plain still /><span class="cover"><slot /></span></span>
</template>

<style scoped>
.tucked, .cover { position: relative; display: block; width: 100%; height: 100%; }
.cover { transform-origin: 50% 100%; }
.on { perspective: 900px; }
.on .cover { animation: spread .95s ease-in-out both; }
/* 尺寸跟着被子走，压过 MascotFigure 自己的像素宽高 */
.sleeper { position: absolute; left: 39%; top: 0; width: 22%; height: auto; animation: peep .5s .12s cubic-bezier(.3, 1.4, .5, 1) both; }
@keyframes spread { 0% { transform: none; } 26% { transform: scale(.84) rotateX(62deg); } 48% { transform: scale(.84) rotateX(-20deg); } 66% { transform: scale(.84) rotateX(13deg); } 83% { transform: scale(.84) rotateX(-6deg); } 100% { transform: scale(.84); } }
@keyframes peep { from { opacity: 0; transform: translateY(70%); } }
</style>
