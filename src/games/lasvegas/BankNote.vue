<script setup lang="ts">
/** 钞票：小面额青绿、中面额靛紫、大面额鎏金，图案是一枚骰子纹章。尺寸跟随字号，宽 2.7em、高 1.5em。 */
import { computed } from 'vue'

const props = defineProps<{ value: number }>()
const tier = computed(() => (props.value >= 7 ? 'gold' : props.value >= 4 ? 'violet' : 'jade'))
</script>

<template><span class="note" :class="tier"><b>{{ value }}<small>万</small></b></span></template>

<style scoped>
.note {
  position: relative; flex: none; display: grid; place-items: center; width: 2.7em; height: 1.5em; border-radius: .2em; overflow: hidden; color: var(--n-ink);
  background: radial-gradient(circle at 50% 50%, var(--n-light) 0 .62em, transparent .66em), repeating-linear-gradient(115deg, transparent 0 .16em, #ffffff1c .16em .22em), linear-gradient(150deg, var(--n-light), var(--n-base) 55%, var(--n-deep));
  box-shadow: inset 0 0 0 .05em var(--n-deep), inset 0 0 0 .13em #ffffff4d, 0 .08em .2em #0008;
}
.note::before, .note::after { content: ''; position: absolute; top: .26em; bottom: .26em; width: .2em; border-radius: .1em; background: var(--n-deep); opacity: .45; }
.note::before { left: .22em; }
.note::after { right: .22em; }
b { position: relative; font-size: max(11px, .92em); font-weight: 800; line-height: 1; letter-spacing: -.03em; white-space: nowrap; font-variant-numeric: tabular-nums; }
small { margin-left: .04em; font-size: max(11px, .72em); font-weight: 700; }
.jade { --n-light: #d3f2df; --n-base: #86cfa6; --n-deep: #3d8a63; --n-ink: #0c3a24; }
.violet { --n-light: #e3e2ff; --n-base: #a5a6ee; --n-deep: #5a57b8; --n-ink: #221f63; }
.gold { --n-light: #fff0bd; --n-base: #f2c14b; --n-deep: #b07a12; --n-ink: #4d3000; }
</style>
