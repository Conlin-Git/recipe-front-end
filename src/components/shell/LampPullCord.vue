<script setup lang="ts">
/** 台灯拉绳：拉一下切换昼夜，新画面从绳头处以圆形光幕铺开；吊灯跟着荡几下，停稳就收走。 */
import { defineAsyncComponent, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { trackAct } from '../../composables/useAchievements'
import { comicPop, pointOf, TINTS } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { theme, toggleTheme } from '../../design-system/theme'

// 手一碰到绳子就去下载，松手时多半已经到了；没到也不耽误换主题
const loadSwing = () => import('./LampSwing.vue')
const swinging = ref(false)
const LampSwing = defineAsyncComponent({ loader: loadSwing, onError: (_error, _retry, fail) => { swinging.value = false; fail() } })
const pulls = ref(0)
function sway() {
  if (reducedMotion() || document.hidden) return
  pulls.value++
  swinging.value = true
}
// 换了页面，照着上一页卡片画的影子就不能留了
const route = useRoute()
watch(() => route.path, () => { swinging.value = false })

const pulled = ref(false)
let from: number | null = null
function pull(e: Event) {
  const at = pointOf(e)
  pulled.value = true
  setTimeout(() => { pulled.value = false }, 240)
  play('wood')
  vibrate(10)
  comicPop({ x: at.x, y: at.y + 26 }, '咔嗒💡', TINTS.brass)
  toggleTheme(at)
  sway()
  trackAct('cord')
  void import('../../utils/deskTally').then((m) => m.tally('lamps'), () => {}) // 只是记个数，不算进首屏
}
// 往下拽也算拉绳；点按由 click 处理
let dragged = false
function down(e: PointerEvent) { loadSwing().catch(() => {}); from = e.clientY; dragged = false; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function up(e: PointerEvent) { if (from !== null && e.clientY - from > 14) { dragged = true; pull(e) } from = null }
function click(e: MouseEvent) { if (!dragged) pull(e); dragged = false }
</script>

<template>
  <button type="button" class="cord" :class="{ pulled }" data-silent :aria-label="theme === 'dark' ? '拉一下灯绳，切换到白天' : '拉一下灯绳，切换到夜晚'" title="拉一下灯绳切换昼夜！" @pointerdown="down" @pointerup="up" @pointercancel="from = null" @click="click"><i class="line" /><i class="bead" /></button>
  <LampSwing v-if="swinging" :kick="pulls" @rest="swinging = false" />
</template>

<style scoped>
.cord { position: fixed; z-index: 36; top: calc(var(--nav-h) + var(--safe-t) - 2px); right: max(16px, env(safe-area-inset-right)); display: flex; flex-direction: column; align-items: center; width: 24px; height: 50px; padding: 0; border: 0; background: none; transform-origin: top center; animation: cord-idle 4.4s ease-in-out infinite; touch-action: none; view-transition-name: cord; }
.line { width: 2px; height: 30px; background: var(--brass); transition: height .22s var(--ease-spring); }
.bead { width: 11px; height: 14px; border: 1.5px solid var(--ink); border-radius: 5px 5px 7px 7px; background: linear-gradient(135deg, #f6d365, var(--brass)); box-shadow: 0 2px 4px rgba(0, 0, 0, .2); }
.pulled .line, .cord:active .line { height: 46px; }
@keyframes cord-idle { 0%, 100% { transform: rotate(-2.5deg); } 50% { transform: rotate(2.5deg); } }
/* 过年：绳头换成一盏小灯笼。图由 feast.ts 给 */
[data-feast] .cord { width: 34px; height: 74px; } [data-feast] .bead { width: 34px; height: 43px; border: 0; border-radius: 0; background: var(--feast-lantern) center / contain no-repeat; box-shadow: none; } [data-feast] .line { height: 26px; margin-bottom: -2px; } [data-feast] .pulled .line, [data-feast] .cord:active .line { height: 42px; }
/* 手机上垂在页边的空隙里，不盖住卡片右侧的按钮 */
@media (max-width: 1099px) { .cord { right: 0; width: 18px; } .bead { width: 10px; height: 13px; } .line { height: 24px; } .cord:active .line, .pulled .line { height: 38px; } [data-feast] .cord { width: 18px; height: 48px; } [data-feast] .bead { width: 18px; height: 23px; } [data-feast] .line { height: 20px; } [data-feast] .pulled .line, [data-feast] .cord:active .line { height: 34px; } }
</style>
