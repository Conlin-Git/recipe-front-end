<script setup lang="ts">
import { Eraser, Pause, Play, Share2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { decode, DEMOS, emptySong, encode, hit, Player, ROW_NAMES, ROWS, SCALES, STEPS, WAVES, type ScaleId, type Song } from '../../components/toys/beat'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { earn } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { vibrate } from '../../design-system/sound'
import { copyText, sharePanel } from '../../utils/share'

const song = reactive<Song>(decode(location.hash) ?? structuredClone(DEMOS[0]!.song))
const received = ref(!!decode(location.hash))
const playing = ref(false)
const step = ref(-1)
const player = new Player(() => song)
const empty = computed(() => song.grid.every((b) => !b))
const on = (r: number, s: number) => !!(song.grid[s]! & (1 << r))
let raf = 0
function follow() { raf = requestAnimationFrame(follow); step.value = player.current() }
function toggle() {
  playing.value = !playing.value
  if (playing.value) { player.start(); follow() } else { player.stop(); cancelAnimationFrame(raf); step.value = -1 }
}

// 按住拖过去可以连续点亮或擦除
let paint: boolean | null = null
function cellAt(e: PointerEvent) {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell]')
  if (!el) return null
  const [r, s] = el.dataset.cell!.split('-').map(Number)
  return { r: r!, s: s! }
}
function put(r: number, s: number, value: boolean) {
  if (on(r, s) === value) return
  song.grid[s] = song.grid[s]! ^ (1 << r)
  if (value) { hit(r, song); vibrate(5) }
}
function down(e: PointerEvent) { const c = cellAt(e); if (!c) return; paint = !on(c.r, c.s); put(c.r, c.s, paint) }
function move(e: PointerEvent) { if (paint === null) return; const c = cellAt(e); if (c) put(c.r, c.s, paint) }
const up = () => { paint = null }

function loadSong(next: Song) { Object.assign(song, structuredClone(next)); received.value = false; if (!playing.value) toggle() }
function clear() { song.grid = emptySong().grid }
// 路由离开时会用自己记下的地址改写当前这条历史，所以要连它的记录一起更新，后退回来旋律才还在
watch(song, () => { const hash = `#${encode(song)}`; history.replaceState({ ...history.state, current: `${location.pathname}${location.search}${hash}` }, '', hash) }, { deep: true })
const onHash = () => { const next = decode(location.hash); if (next && encode(next) !== encode(song)) { Object.assign(song, next); received.value = true } }
async function share() {
  const url = `${location.origin}/life/beat#${encode(song)}`
  void earn('composer')
  if (await sharePanel({ title: '我写了一小段旋律', url })) return
  if (await copyText(url)) toast.success('旋律链接已复制')
  else toast.error('复制失败，可以直接复制地址栏')
}
onMounted(() => { addEventListener('resize', up); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('hashchange', onHash) })
onBeforeUnmount(() => { player.stop(); cancelAnimationFrame(raf); removeEventListener('resize', up); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('hashchange', onHash) })
</script>

<template>
  <div class="page fit-page">
    <header :class="{ received }"><h1 class="page-title">8-bit 节拍器</h1><p class="page-lead">{{ received ? '朋友发来了一段旋律，点播放听听看，也可以接着改。' : '点亮格子就是一个音，按住拖动可以连着点。写好了发给朋友。' }}</p></header>
    <section class="deck">
      <div class="bar"><UiButton variant="primary" size="lg" @click="toggle"><component :is="playing ? Pause : Play" :size="19" />{{ playing ? '停' : '播放' }}</UiButton>
        <label class="bpm"><span>速度</span><input v-model.number="song.bpm" type="range" min="60" max="200" step="2" /><b class="num">{{ song.bpm }}</b></label>
        <div class="right"><UiButton :disabled="empty" @click="clear"><Eraser :size="16" />清空</UiButton><UiButton :disabled="empty" @click="share"><Share2 :size="16" />分享</UiButton></div></div>
      <div class="grid" @pointerdown.prevent="down" @pointermove="move">
        <template v-for="r in ROWS" :key="r"><span class="name">{{ ROW_NAMES[r - 1] }}</span>
          <button v-for="s in STEPS" :key="`${r}-${s}`" type="button" :data-cell="`${r - 1}-${s - 1}`" data-silent class="cell" :title="ROW_NAMES[r - 1] + ' · 第 ' + s + ' 步'" :class="[`row${r - 1}`, { on: on(r - 1, s - 1), now: step === s - 1, beat: (s - 1) % 4 === 0 }]" :aria-pressed="on(r - 1, s - 1)" :aria-label="`${ROW_NAMES[r - 1]} 第 ${s} 步`" @keydown.enter.prevent="put(r - 1, s - 1, !on(r - 1, s - 1))" @keydown.space.prevent="put(r - 1, s - 1, !on(r - 1, s - 1))" /></template>
      </div>
      <div class="bar low"><SegmentedControl v-model="song.wave" small label="音色" :options="WAVES" /><SegmentedControl v-model="song.scale" small label="音阶" :options="(Object.keys(SCALES) as ScaleId[]).map((k) => ({ value: k, label: SCALES[k].name }))" /></div>
    </section>
    <div class="demos"><span>听听示例</span><button v-for="d in DEMOS" :key="d.name" type="button" class="chip" @click="loadSong(d.song)">{{ d.name }}</button></div>
  </div>
</template>

<style scoped>
header { margin-bottom: 18px; }
.deck { padding: 20px; border: 8px solid var(--wood-mid); border-radius: 22px; outline: 2px solid var(--ink); background: linear-gradient(180deg, #3a312a, #2c2520); box-shadow: inset 0 0 0 1.5px var(--ink), 0 5px 0 2px var(--wood-dark), var(--shadow-float); color: #cbbfae; }
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 24px; }
.bpm { display: flex; align-items: center; gap: 10px; font-size: 14px; } .bpm input { width: 150px; accent-color: var(--accent); } .bpm b { width: 32px; color: #fffdf7; }
.right { display: flex; gap: 8px; margin-left: auto; }
.grid { display: grid; grid-template-columns: 56px repeat(16, minmax(0, 1fr)); gap: 6px; margin: 20px 0; touch-action: none; user-select: none; }
.name { align-self: center; font-size: 12.5px; white-space: nowrap; }
.cell { aspect-ratio: 1; min-width: 0; padding: 0; border: 0; border-radius: 9px; background: #4a4037; box-shadow: inset 0 2px 0 rgba(0, 0, 0, .22); transition: transform .34s var(--ease-spring), background-color .1s; }
.cell.beat { background: #5a4e43; }
.cell.now { background: #7a6a5a; }
.cell.on { background: var(--c); box-shadow: 0 2.5px 0 color-mix(in srgb, var(--c) 60%, #211b16), 0 0 12px -3px var(--c); }
.cell.on.now { transform: scale(1.16); box-shadow: 0 0 22px 2px var(--c); filter: brightness(1.2); }
.row0 { --c: #e66487; } .row1 { --c: #d94a2b; } .row2 { --c: #ef8f4a; } .row3 { --c: #f6d365; } .row4 { --c: #7ec99b; } .row5 { --c: #4a9a94; } .row6 { --c: #6ea5d8; } .row7 { --c: #fffdf7; }
.low { justify-content: center; } .low :deep(.segmented) { border-color: transparent; background: #211b16; } .low :deep(button) { color: #cbbfae; } .low :deep(button[aria-checked='true']) { color: #fff; } .low :deep(.thumb) { border-image-source: none; background: #5a4e43; box-shadow: 0 2px 0 #17110d; }
.demos { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 22px; font-size: 14px; }
@media (max-width: 720px) {
  /* 手机竖屏把 16 步折成上下两段看不清节奏，改为转置：时间从上往下走 */
  .deck { padding: 13px; border-width: 6px; border-radius: 18px; }
  .grid { grid-template-columns: repeat(8, minmax(0, 1fr)); grid-template-rows: auto repeat(16, 30px); grid-auto-flow: column; gap: 5px; margin: 14px 0; }
  .name { justify-self: center; font-size: 11px; } .cell { aspect-ratio: auto; height: 30px; }
  .right { margin-left: 0; } .bpm { flex: 1; } .bpm input { flex: 1; width: 60px; }
}
/* 手机一屏：十六步平分剩下的高度，清空和分享挪到标题右边。再矮格子就按不准了，退回滚动 */
@media (max-width: 767px) and (max-height: 699px), (min-width: 721px) and (max-width: 767px) { .fit-page { height: auto; min-height: 100%; } }
@media (max-width: 720px) and (min-height: 700px) {
  header { flex: none; display: grid; align-content: center; min-height: 42px; margin-bottom: 9px; padding-right: 176px; } header:not(.received) .page-lead { display: none; }
  .right { position: absolute; top: 12px; right: max(15px, env(safe-area-inset-right)); } .right > * { min-height: 40px; padding-inline: 12px; }
  .deck { flex: 1; display: flex; flex-direction: column; padding: 10px 11px; } .bar { flex: none; flex-wrap: nowrap; gap: 14px; }
  .grid { flex: 1; min-height: 0; grid-template-rows: auto repeat(16, minmax(0, 1fr)); gap: 4px; margin: 9px 0; } .cell { height: auto; border-radius: 7px; }
  .low { gap: 6px; } .low :deep(button) { padding: 0 8px; font-size: 12px; }
  .demos { flex: none; flex-wrap: nowrap; gap: 9px; margin-top: 11px; font-size: 13px; white-space: nowrap; overflow-x: auto; scrollbar-width: none; } .demos > * { flex: none; }
}
.fit-page { max-width: 72rem; margin-inline: auto; }
@media (orientation: landscape) and (max-height: 500px) {
  .fit-page { min-height: 0; overflow: auto; }
  .page-lead { display: none; }
  .deck { display: grid; grid-template-columns: minmax(0, 1fr) minmax(9rem, 27%); gap: 2vmin; padding: 2vmin; }
  .grid { grid-area: 1 / 1 / 3 / 2; grid-auto-flow: row; grid-template-columns: 3em repeat(16, minmax(0, 1fr)); grid-template-rows: repeat(8, minmax(1rem, 1fr)); gap: .8vmin; margin: 0; }
  .cell { height: 100%; aspect-ratio: auto; }
  .bar { flex-direction: column; gap: 1vmin; }
  .right, .bpm { margin-inline: 0; flex-wrap: wrap; gap: 1vmin; }
  .bpm input { min-width: 3rem; width: 4rem; }
  .low { overflow-x: auto; }
}
@media (hover: hover) { .cell:hover { outline: 2px solid var(--accent); } }
</style>
