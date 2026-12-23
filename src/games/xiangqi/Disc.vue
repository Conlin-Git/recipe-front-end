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
  background: radial-gradient(circle at 36% 27%, #fff8e4 0, #f8e5bd 38%, #e6c488 74%, #cfa467 100%);
  box-shadow: 0 .035em 0 #b98a4f, 0 .07em 0 #8d6334, 0 .13em .13em .01em #2b160270, 0 .03em .05em #2b160266, inset 0 .025em .02em #fffdf4, inset 0 -.035em .06em #8a5a2459;
}
/* 双圈：外粗内细，像真棋子上车出来的槽 */
.disc::before { content: ''; position: absolute; inset: .075em; border: .03em solid; border-radius: 50%; opacity: .9; box-shadow: inset 0 0 0 .022em #f3dcae, inset 0 0 0 .036em currentColor; }
b {
  position: relative; font-size: .6em; font-weight: 700; line-height: 1; font-synthesis: weight; text-shadow: 0 .02em 0 #fff9;
  font-family: 'Kaiti SC', STKaiti, KaiTi, 楷体, 'TW-Kai', 'BiauKai', 'AR PL UKai CN', 'LXGW WenKai', 'Songti SC', 'Noto Serif CJK SC', 'Noto Serif SC', 'Source Han Serif SC', SimSun, serif;
}
.hong { color: #b2201a; }
.hei { color: #17191d; }
/* 黑方底色略冷，两边不只靠字的颜色区分 */
.hei { background: radial-gradient(circle at 36% 27%, #fbf5e6 0, #eadcbc 38%, #d3b98a 74%, #b8965f 100%); }
</style>
