<script setup lang="ts">
/**
 * 自己那座城的街景，只看不点。strip 是骰子台后面的一条街，手机和横屏用；不带 strip 时是桌面左下角一级一级往上盖的小城。
 * lit 为真时全城亮灯：窗户从左到右、从下到上依次点亮，结算弹窗出来之前亮完。
 */
import { computed } from 'vue'
import type { Town } from './rules'
import { housesOf } from './street'

const props = defineProps<{ town: Town; harbor: boolean; lit?: boolean; strip?: boolean }>()
const houses = computed(() => housesOf(props.town, props.harbor))
</script>

<template>
  <TransitionGroup tag="div" name="house" class="town-street" :class="{ strip, lit }" :style="{ '--n': houses.length }" aria-hidden="true">
    <!-- 插画是代码里的常量 -->
    <span v-for="(x, i) in houses" :key="x.key" class="house" :class="{ plan: !x.built }" :style="{ '--i': i }"><svg viewBox="0 0 48 36" v-html="x.art" /></span>
  </TransitionGroup>
</template>

<style scoped>
.town-street { position: absolute; z-index: -1; left: 18px; bottom: 16px; display: flex; flex-wrap: wrap-reverse; gap: 9px 0; width: 226px; opacity: .72; pointer-events: none; /* 每排房子脚下一道路面 */ background: repeating-linear-gradient(to top, #cbb99a 0 2px, transparent 2px 49px); }
.house { position: relative; width: 25%; transition: transform .4s var(--ease-out), opacity .3s; }
.house svg { position: relative; display: block; width: 100%; overflow: visible; }
.plan svg { filter: grayscale(1); opacity: .3; }
[data-theme='dark'] .town-street { filter: brightness(.62); }
.house-enter-from { opacity: 0; transform: translateY(14px) scale(.7); }
.house-leave-active { position: absolute; opacity: 0; }

/* 骰子台后面的一条街：房子越多排得越密，始终只有一排 */
.strip { left: 8px; right: 8px; bottom: 0; flex-wrap: nowrap; justify-content: center; align-items: flex-end; width: auto; opacity: .42; background: linear-gradient(to top, #cbb99a 2px, transparent 2px); /* 两头有「银行」「结算顺序」的小字，那里再淡一截 */ mask: linear-gradient(to right, #0004 58px, #000 84px, #000 calc(100% - 140px), #0004 calc(100% - 96px)); --size: clamp(26px, 560px / var(--n), 46px); }
.strip .house { flex: 0 1 var(--size); width: auto; min-width: 0; }
.strip .house svg { width: var(--size); max-width: none; margin-left: calc((100% - var(--size)) / 2); }

/* 全城亮灯：灯光只动透明度；窗玻璃到点换一次颜色 */
.lit { opacity: 1; } .strip.lit { opacity: .8; }
.house::before { content: ''; position: absolute; inset: -14% -6% 0; border-radius: 50%; background: radial-gradient(closest-side, #ffd978, transparent); opacity: 0; }
.lit .house::before { opacity: .85; transition: opacity .3s ease-out calc(250ms + min(var(--i) * 45ms, var(--i) * 700ms / var(--n))); }
.lit .house :deep(rect[fill='#cfe4ea']) { fill: #ffe484; transition: fill 0s calc(250ms + min(var(--i) * 45ms, var(--i) * 700ms / var(--n))); }
[data-theme='dark'] .lit { filter: brightness(.92); }
</style>
