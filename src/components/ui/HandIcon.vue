<script setup lang="ts">
/**
 * 手绘图标：和插画同一套墨线水彩，代替各家手机长得不一样的系统 Emoji。
 * 只作装饰，读屏会跳过；意思写在旁边的文字或按钮的 aria-label 上。要改大小就传 size，或者在外面用样式写宽高。
 */
import { computed, watchEffect } from 'vue'
import { ICONS, type IconName } from './handIcons'

const props = withDefaults(defineProps<{ name: IconName; size?: number }>(), { size: 20 })
// 用到非首屏图标的页面都自己引了 handIconsMore；漏引的在这里补下载，位置先占好，图形晚一拍出现
watchEffect(() => { if (!ICONS[props.name]) void import('./handIconsMore').catch(() => {}) })
/**
 * 深色底上墨线会糊掉：同一张图用暖米色、每条线加粗一圈垫在下面，像剪下来的贴纸，落在浅色纸面上时看不出来。
 * 不用 drop-shadow 描边：零点几像素的偏移会被取整，一边粗一边没有。
 */
const edge = computed(() => ICONS[props.name]?.replace(/ stroke="[^"]+"/g, '').replace(/fill="[^"]+"/g, 'fill="#e9dfcb"').replace(/(stroke-width=")([\d.]+)/g, (_, head, w) => head + (Number(w) + 2.4)))
</script>

<template>
  <!-- 图形是写在代码里的常量，不含任何用户输入。夹在字中间时，图标的中线对着汉字的中线 -->
  <svg class="hand-icon" :style="{ verticalAlign: `calc(.36em - ${size / 2}px)` }" :data-icon="name" :width="size" :height="size" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g class="edge" stroke="#e9dfcb" stroke-width="4.3" v-html="edge" /><g stroke="#211b16" stroke-width="1.9" v-html="ICONS[name]" />
  </svg>
</template>

<style scoped>
.hand-icon { display: inline-block; flex: none; overflow: visible; }
.edge { display: none; } [data-theme='dark'] .edge { display: inline; }
</style>
