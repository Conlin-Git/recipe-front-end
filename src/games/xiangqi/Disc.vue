<script setup lang="ts">
/** 一枚象棋子：黄杨木车成的圆饼，刻字填色。大小由外层的字号决定，1em 就是直径。 */
import { nameOf } from './rules'

defineProps<{ piece: number }>()
</script>

<template><span class="disc" :class="piece > 0 ? 'hong' : 'hei'"><b>{{ nameOf(piece) }}</b></span></template>

<style scoped>
/* 颜色写死，不用外层变量：吃子时副本会挂到 body 上飞，取不到棋盘里的变量 */
.disc {
  position: relative; display: grid; place-items: center; flex: none; width: 1em; height: 1em; border-radius: 50%; line-height: 1; user-select: none;
  background: radial-gradient(circle at 36% 27%, #fbecca 0, #f3d9a8 46%, #e8c68c 80%, #dcb372 100%);
  /* 一圈墨线压在饼面上，下面露出木饼侧边，侧边再勾一道墨线 */
  box-shadow: 0 0 0 .03em #211b16, 0 .06em 0 #a9773d, 0 .06em 0 .03em #211b16, 0 .16em .13em .01em #26180c70, inset 0 .03em .02em #fff7e2, inset 0 -.035em .06em #8a5a2440;
}
/* 双圈：外粗内细，像真棋子上车出来的槽 */
.disc::before { content: ''; position: absolute; inset: .075em; border: .03em solid; border-radius: 50%; opacity: .9; box-shadow: inset 0 0 0 .022em #f0d6a3, inset 0 0 0 .036em currentColor; }
b {
  position: relative; font-size: .6em; font-weight: 700; line-height: 1; font-synthesis: weight; text-shadow: 0 .03em 0 #fff7e2, 0 -.015em 0 #211b1655;
  font-family: 'Kaiti SC', STKaiti, KaiTi, 楷体, 'TW-Kai', 'BiauKai', 'AR PL UKai CN', 'LXGW WenKai', 'Songti SC', 'Noto Serif CJK SC', 'Noto Serif SC', 'Source Han Serif SC', SimSun, serif;
}
.hong { color: #b5331a; }
.hei { color: #211b16; }
/* 黑方木色略深，两边不只靠字的颜色区分 */
.hei { background: radial-gradient(circle at 36% 27%, #f3e2bd 0, #e2c793 46%, #cfae74 80%, #bd985c 100%); }
</style>
