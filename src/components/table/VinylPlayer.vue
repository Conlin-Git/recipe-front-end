<script setup lang="ts">
/**
 * 跨页悬浮的黑胶唱机：白噪音在放时出现，换到任何页面、开着桌游都接着转。
 * 点唱片展开；可以沿着屏幕边拖到不碍事的位置。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { trackAct } from '../../composables/useAchievements'
import { season } from '../../design-system/season'
import { play } from '../../design-system/sound'
import { useUiStore } from '../../stores/ui'
import { ambience, PRESETS, SEASON_DISC, setPlaying, TRACKS, usePreset, type Mix } from '../toys/ambience'

const route = useRoute()
const ui = useUiStore()
const open = ref(false)
/** 本次打开页面后放过才出现；停掉以后还留着，方便继续 */
const used = ref(ambience.playing)
watch(() => ambience.playing, (on) => { if (on) { used.value = true; play('needle'); trackAct('vinyl') } })
const shown = computed(() => used.value && route.name !== 'ambience')
const same = (mix: Partial<Mix>) => TRACKS.every((t) => Math.abs(ambience.mix[t.id] - (mix[t.id] ?? 0)) < 0.01)
const disc = computed(() => (season.value ? SEASON_DISC[season.value] : null))
const title = computed(() => [...Object.values(SEASON_DISC), ...PRESETS].find((p) => same(p.mix))?.name ?? (TRACKS.filter((t) => ambience.mix[t.id] > 0).map((t) => t.name).join('、') || '还没放碟'))

// ---- 沿边拖动，记住高度和左右 ----
const KEY = 'fz_vinyl'
// 房间里的互动按钮默认在右侧 62% 处，唱机放高一些，别压住它
const spot = ref({ right: true, y: 0.4 })
onMounted(() => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (v && typeof v.y === 'number') spot.value = { right: v.right !== false, y: Math.min(0.9, Math.max(0.12, v.y)) } } catch { /* 用默认位置 */ } })
const drag = ref<{ x: number; y: number } | null>(null)
let start: { x: number; y: number } | null = null
let moved = false
function down(e: PointerEvent) { start = { x: e.clientX, y: e.clientY }; moved = false; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function move(e: PointerEvent) { if (!start) return; if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return; moved = true; open.value = false; drag.value = { x: e.clientX, y: e.clientY } }
function up() {
  if (moved && drag.value) { spot.value = { right: drag.value.x > innerWidth / 2, y: Math.min(0.9, Math.max(0.12, drag.value.y / innerHeight)) }; try { localStorage.setItem(KEY, JSON.stringify(spot.value)) } catch { /* 仅本次生效 */ } }
  start = drag.value = null
}
function tap() { if (moved) return; open.value = !open.value; play('pop') }
const style = computed(() => (drag.value ? { left: `${drag.value.x - 26}px`, top: `${drag.value.y - 26}px` } : { [spot.value.right ? 'right' : 'left']: ui.immersive ? '-14px' : '10px', top: `calc(${spot.value.y * 100}dvh - 26px)` }))
function away(e: PointerEvent) { if (open.value && !(e.target as Element | null)?.closest?.('.vinyl')) open.value = false }
onMounted(() => addEventListener('pointerdown', away, { passive: true }))
onBeforeUnmount(() => removeEventListener('pointerdown', away))
</script>

<template>
  <Transition name="vinyl">
    <div v-if="shown" class="vinyl" :class="{ right: spot.right, spin: ambience.playing, free: drag, open }" :style="style">
      <button type="button" class="disc" data-silent :aria-expanded="open" :aria-label="ambience.playing ? `正在放：${title}` : '黑胶唱机，已暂停'" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @click="tap"><svg viewBox="0 0 52 52" aria-hidden="true"><g class="plate"><circle cx="26" cy="26" r="24.500" fill="#211b16" stroke="#0d0b09" stroke-width="1.500" /><g fill="none" stroke="#4a4037" stroke-width=".8"><circle cx="26" cy="26" r="21" /><circle cx="26" cy="26" r="17.500" /><circle cx="26" cy="26" r="14" /></g><path d="M8 18A20 20 0 0 1 18 8M44 34a20 20 0 0 1-10 10" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".16" /><circle cx="26" cy="26" r="9.500" fill="#d94a2b" /><text x="26" y="29.500" text-anchor="middle" font-size="9" font-weight="700" fill="#fffdf7" font-family="Songti SC, serif">方</text></g><path class="arm" d="M49 5 40 13l-3 9" fill="none" stroke="#c4821a" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
      <div v-if="open" class="panel" role="group" aria-label="黑胶唱机">
        <p><small>{{ ambience.playing ? '正在放' : '已暂停' }}</small><b>{{ title }}</b></p>
        <div><button type="button" class="mini-btn accent" @click="setPlaying(!ambience.playing)">{{ ambience.playing ? '抬起唱针' : '落针' }}</button><button v-if="disc && !same(disc.mix)" type="button" class="mini-btn" @click="usePreset(disc.mix)">当季：{{ disc.name }}</button><RouterLink to="/life/ambience" class="mini-btn" @click="open = false">调音台</RouterLink></div>
        <button v-if="!ambience.playing" type="button" class="put" @click="used = false">收起唱机</button>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.vinyl { position: fixed; z-index: 44; width: 52px; height: 52px; transition: right .3s var(--ease-spring), left .3s var(--ease-spring); } .free { transition: none; }
.disc { width: 52px; height: 52px; padding: 0; border: 0; border-radius: 50%; background: none; filter: drop-shadow(0 3px 5px rgba(38, 28, 16, .35)); touch-action: none; } .disc svg { width: 100%; height: 100%; overflow: visible; }
.plate { transform-origin: 26px 26px; } .spin .plate { animation: turn 3.2s linear infinite; } @keyframes turn { to { transform: rotate(1turn); } }
.arm { transform-origin: 49px 5px; transform: rotate(-26deg); transition: transform .5s var(--ease-spring); } .spin .arm { transform: none; }
.panel { position: absolute; top: 50%; left: 60px; display: grid; gap: 9px; width: 216px; padding: 12px 13px; border: 1.5px solid var(--border-strong); border-radius: 15px; background: var(--surface); box-shadow: var(--shadow-float); transform: translateY(-50%); animation: pop-in .26s var(--ease-spring); } .right .panel { left: auto; right: 60px; }
@keyframes pop-in { from { opacity: 0; transform: translateY(-50%) scale(.9); } }
p { display: grid; gap: 1px; } small { font-size: 11px; } b { overflow: hidden; color: var(--text-h); font-size: 14px; text-overflow: ellipsis; white-space: nowrap; } .panel > div { display: flex; flex-wrap: wrap; gap: 7px; } a.mini-btn { text-decoration: none; }
.put { justify-self: start; padding: 0; border: 0; background: none; color: var(--text-faint); font-size: 12px; text-decoration: underline; }
.vinyl-enter-active, .vinyl-leave-active { transition: opacity .25s, transform .4s var(--ease-spring); } .vinyl-enter-from, .vinyl-leave-to { opacity: 0; transform: scale(.4) rotate(-120deg); }
</style>
