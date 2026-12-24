<script setup lang="ts">
/**
 * 进房撕票：票从上方递下来，沿打孔线撕开，票根收进右上角。
 * 只是看的，整块不接收点击；同一个房间只演一次，减弱动效或页面在后台时不演。演完发 done，父组件可以把它卸掉。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { gameById, type RoomKind } from '../../games/catalog'
import { tally } from '../../utils/deskTally'
import GameArt from '../games/GameArt.vue'
import { firstVisit } from './torn'

const props = defineProps<{ kind: RoomKind; code: string }>()
const emit = defineEmits<{ done: [] }>()
const on = ref(false)
const timers: Array<ReturnType<typeof setTimeout>> = []
function end() { on.value = false; emit('done') }
onMounted(() => {
  // 先记下再判断能不能演：这次没演的，回头也不补
  const first = firstVisit(props.code)
  if (first) tally('tears')
  if (!first || reducedMotion() || document.hidden) return end()
  on.value = true
  play('slide')
  timers.push(setTimeout(() => { play('card'); vibrate([8, 30, 12]) }, 780), setTimeout(end, 1900))
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <Teleport to="body">
    <div v-if="on" class="tear" aria-hidden="true">
      <div class="half main"><GameArt :kind="kind" class="art" /><div><b>{{ gameById(kind)?.name }}</b><small>方桌 · 入座券</small></div></div>
      <div class="half stub"><small>房间</small><b class="num">{{ code }}</b></div>
    </div>
  </Teleport>
</template>

<style scoped>
.tear { position: fixed; z-index: 60; left: 50%; top: calc(var(--nav-h) + var(--safe-t) + 14px); display: flex; width: 296px; margin-left: -148px; pointer-events: none; animation: hand-in .42s var(--ease-spring) both; }
.half { display: flex; align-items: center; height: 92px; border: 1.8px solid #211b16; background: #fffaf0; color: #211b16; box-shadow: 0 3px 0 #b9a888, 0 14px 22px -12px #0006; }
.main { flex: 1; gap: 11px; min-width: 0; padding: 0 12px; border-right: 0; border-radius: 10px 0 0 10px; transform-origin: 100% 0; animation: fall 1.1s .78s cubic-bezier(.4, 0, .7, .4) both; } .main > div { min-width: 0; }
.art { flex: none; width: 82px; border: 1.5px solid #211b1640; border-radius: 7px; }
b { display: block; overflow: hidden; font-size: 15px; font-weight: 800; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; } small { font-size: 11px; line-height: 1.4; color: #6a5c4c; }
.stub { flex-direction: column; justify-content: center; width: 78px; border-left: 2px dashed #211b1680; border-radius: 0 10px 10px 0; background: #f7d9cd; transform-origin: 0 100%; animation: keep 1.1s .5s both; } .stub b { font-size: 14px; letter-spacing: .04em; }
@keyframes hand-in { from { opacity: 0; transform: translateY(-150px) rotate(-5deg); } }
/* 先别着劲，再撕开，最后往右上角收 */
@keyframes keep { 0% { transform: none; } 24% { transform: rotate(5deg); } 34% { opacity: 1; transform: translate(16px, 5px) rotate(15deg); animation-timing-function: cubic-bezier(.5, 0, .3, 1); } 62% { opacity: 1; transform: translate(26px, 9px) rotate(9deg); animation-timing-function: cubic-bezier(.5, 0, .8, .5); } 100% { opacity: 0; transform: translate(120px, -110px) rotate(-14deg) scale(.35); } }
@keyframes fall { 0% { transform: none; } 14% { transform: translate(-9px, 3px) rotate(-5deg); animation-timing-function: cubic-bezier(.5, 0, .9, .6); } 100% { opacity: 0; transform: translate(-34px, 130px) rotate(-17deg); } }
</style>
