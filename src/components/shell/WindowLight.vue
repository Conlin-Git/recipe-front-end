<script setup lang="ts">
/**
 * 一格斜斜的窗影，落在四大空间的正文下面，跟着本机时间从清晨走到黄昏；夜里深色下换成很淡的月光。
 * 每 10 分钟挪一次，平时是一张不动的图层。对局和次级页面里不出现，切到后台就停表。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { theme } from '../../design-system/theme'
import { SPACES } from './spaces'
import { lightAt } from './windowLight'

const EVERY = 10 * 60_000
const route = useRoute()
const shown = computed(() => SPACES.some((s) => s.to === route.path))
const light = ref(lightAt(new Date()))
const style = computed(() => {
  const l = light.value
  if (!l) return { opacity: 0 }
  return { '--beam': `rgb(${l.color.join(' ')})`, opacity: theme.value === 'dark' ? l.dark : l.light, transform: `translateX(${l.x.toFixed(1)}vw) skewX(${l.skew.toFixed(1)}deg) rotate(-7deg) scaleY(${l.stretch.toFixed(2)})` }
})

let timer: ReturnType<typeof setTimeout> | undefined
function tick() {
  clearTimeout(timer)
  if (document.hidden) return
  light.value = lightAt(new Date())
  timer = setTimeout(tick, EVERY)
}
onMounted(() => { tick(); document.addEventListener('visibilitychange', tick) })
onBeforeUnmount(() => { clearTimeout(timer); document.removeEventListener('visibilitychange', tick) })
</script>

<template>
  <div v-if="shown" class="window-light" aria-hidden="true"><div class="beam" :style="style"><i v-for="n in 6" :key="n" /></div></div>
</template>

<style scoped>
/* 不写层级：排在正文前面，自然被正文盖住。浓淡跟着 .shell 的底色一起过渡，换昼夜时不会突然亮一下 */
.window-light { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.beam { position: absolute; left: 0; top: 17%; display: grid; grid-template: repeat(3, 1fr) / repeat(2, 1fr); gap: 15px 13px; width: clamp(190px, 38vw, 380px); height: clamp(300px, 56vh, 470px); transform-origin: 50% 0; transition: opacity .35s var(--ease-out); }
.beam i { border-radius: 3px; background: var(--beam); box-shadow: 0 0 9px 2px var(--beam); }
</style>
