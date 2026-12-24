<script setup lang="ts">
/** 钞票：小面额抹茶、中面额樱粉、大面额奶油黄，水彩票面加墨线边，图案是一枚骰子纹章。尺寸跟随字号，宽 2.7em、高 1.5em。 */
import { computed } from 'vue'

const props = defineProps<{ value: number }>()
const tier = computed(() => (props.value >= 7 ? 'cream' : props.value >= 4 ? 'sakura' : 'matcha'))
</script>

<template><span class="note" :class="tier"><b>{{ value }}<small>万</small></b></span></template>

<style scoped>
.note {
  position: relative; flex: none; display: grid; place-items: center; width: 2.7em; height: 1.5em; border-radius: .2em; overflow: hidden; color: var(--n-ink);
  background: radial-gradient(circle at 50% 50%, #fffdf7d9 0 .62em, transparent .7em), radial-gradient(80% 120% at 14% 10%, #fffdf780, transparent 60%), linear-gradient(150deg, var(--n-light), var(--n-base));
  box-shadow: inset 0 0 0 max(1px, .085em) var(--ink), inset 0 0 0 max(2px, .17em) #fffdf799, 0 .1em 0 var(--n-deep), 0 .2em .24em -.04em #211b1666;
}
.note::before, .note::after { content: ''; position: absolute; top: .3em; bottom: .3em; width: .2em; border-radius: .1em; background: var(--n-deep); opacity: .7; }
.note::before { left: .24em; }
.note::after { right: .24em; }
b { position: relative; font-size: max(11px, .92em); font-weight: 800; line-height: 1; letter-spacing: -.03em; white-space: nowrap; font-variant-numeric: tabular-nums; }
small { margin-left: .04em; font-size: max(11px, .72em); font-weight: 700; }
.matcha { --n-light: #d6ecc6; --n-base: #a9d39a; --n-deep: #5f9a5c; --n-ink: #1c4f38; }
.sakura { --n-light: #ffdbe5; --n-base: #f6aec3; --n-deep: #cf6684; --n-ink: #7d1f3a; }
.cream { --n-light: #fff0b8; --n-base: #f6d365; --n-deep: #c4821a; --n-ink: #7a2c10; }
</style>
