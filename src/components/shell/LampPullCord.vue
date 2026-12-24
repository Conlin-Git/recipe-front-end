<script setup lang="ts">
/** 台灯拉绳：拉一下切换昼夜，新画面从绳头处以圆形光幕铺开。 */
import { ref } from 'vue'
import { trackAct } from '../../composables/useAchievements'
import { comicPop, pointOf, TINTS } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'
import { theme, toggleTheme } from '../../design-system/theme'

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
  trackAct('cord')
}
// 往下拽也算拉绳；点按由 click 处理
let dragged = false
function down(e: PointerEvent) { from = e.clientY; dragged = false; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function up(e: PointerEvent) { if (from !== null && e.clientY - from > 14) { dragged = true; pull(e) } from = null }
function click(e: MouseEvent) { if (!dragged) pull(e); dragged = false }
</script>

<template>
  <button type="button" class="cord" :class="{ pulled }" data-silent :aria-label="theme === 'dark' ? '拉一下灯绳，切换到白天' : '拉一下灯绳，切换到夜晚'" title="拉一下灯绳切换昼夜！" @pointerdown="down" @pointerup="up" @pointercancel="from = null" @click="click"><i class="line" /><i class="bead" /></button>
</template>

<style scoped>
.cord { position: fixed; z-index: 36; top: calc(var(--nav-h) + var(--safe-t) - 2px); right: max(16px, env(safe-area-inset-right)); display: flex; flex-direction: column; align-items: center; width: 24px; height: 50px; padding: 0; border: 0; background: none; transform-origin: top center; animation: cord-idle 4.4s ease-in-out infinite; touch-action: none; view-transition-name: cord; }
.line { width: 2px; height: 30px; background: var(--brass); transition: height .22s var(--ease-spring); }
.bead { width: 11px; height: 14px; border: 1.5px solid var(--ink); border-radius: 5px 5px 7px 7px; background: linear-gradient(135deg, #f6d365, var(--brass)); box-shadow: 0 2px 4px rgba(0, 0, 0, .2); }
.pulled .line, .cord:active .line { height: 46px; }
@keyframes cord-idle { 0%, 100% { transform: rotate(-2.5deg); } 50% { transform: rotate(2.5deg); } }
/* 手机上垂在页边的空隙里，不盖住卡片右侧的按钮 */
@media (max-width: 1099px) { .cord { right: 0; width: 18px; } .bead { width: 10px; height: 13px; } .line { height: 24px; } .cord:active .line, .pulled .line { height: 38px; } }
</style>
