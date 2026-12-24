<script setup lang="ts">
/**
 * 一格斜斜的窗影，落在四大空间的正文下面，跟着本机时间从清晨走到黄昏；夜里深色下换成很淡的月光。
 * 每 10 分钟挪一次，平时是一张不动的图层。对局和次级页面里不出现，切到后台就停表。
 * 光里的树影、雨痕和浮尘是另一层，闲下来才下载，见 WindowWeather.vue。
 */
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { theme } from '../../design-system/theme'
import { raining, weatherPref } from '../desk/deskLife'
import { SPACES } from './spaces'
import { skyAt } from './windowLight'

/** lively：页面已经闲下来，可以把窗外的天气也放进来 */
defineProps<{ lively?: boolean }>()
const WindowWeather = defineAsyncComponent(() => import('./WindowWeather.vue'))
const EVERY = 10 * 60_000
const route = useRoute()
const shown = computed(() => SPACES.some((s) => s.to === route.path))
const now = ref(new Date())
const view = computed(() => skyAt(weatherPref.value, raining.value, now.value))
const strength = computed(() => (view.value.light ? view.value.light[theme.value] : 0))
/** 影子跟着光走：光淡了，叶影和浮尘也一起淡，不然黄昏时光没了只剩一片脏斑 */
const shade = computed(() => Math.min(1, strength.value / (theme.value === 'dark' ? 0.04 : 0.5)))
const transform = computed(() => { const l = view.value.light; return l ? `translateX(${l.x.toFixed(1)}vw) skewX(${l.skew.toFixed(1)}deg) rotate(-7deg) scaleY(${l.stretch.toFixed(2)})` : '' })
const style = computed(() => (view.value.light ? { '--beam': `rgb(${view.value.light.color.join(' ')})`, opacity: strength.value, transform: transform.value } : { opacity: 0 }))

let timer: ReturnType<typeof setTimeout> | undefined
function tick() {
  clearTimeout(timer)
  if (document.hidden) return
  now.value = new Date()
  timer = setTimeout(tick, EVERY)
}
onMounted(() => { tick(); document.addEventListener('visibilitychange', tick) })
onBeforeUnmount(() => { clearTimeout(timer); document.removeEventListener('visibilitychange', tick) })
</script>

<template>
  <div v-if="shown" class="window-light" aria-hidden="true"><div class="beam" :style="style"><i v-for="n in 6" :key="n" /></div><WindowWeather v-if="lively && strength > 0.02" class="beam-box" :style="{ transform, '--shade': shade.toFixed(2) }" :sky="view.sky" /></div>
</template>

<style scoped>
/* 不写层级：排在正文前面，自然被正文盖住。浓淡跟着 .shell 的底色一起过渡，换昼夜时不会突然亮一下 */
.window-light { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.beam, .beam-box { position: absolute; left: 0; top: 17%; width: clamp(190px, 38vw, 380px); height: clamp(300px, 56vh, 470px); transform-origin: 50% 0; }
.beam { display: grid; grid-template: repeat(3, 1fr) / repeat(2, 1fr); gap: 15px 13px; transition: opacity .35s var(--ease-out); }
.beam i { border-radius: 3px; background: var(--beam); box-shadow: 0 0 9px 2px var(--beam); }
</style>
