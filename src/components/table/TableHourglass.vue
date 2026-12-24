<script lang="ts">
import { reactive } from 'vue'
/** 关掉弹窗后沙子继续流，所以状态放在模块里；用绝对时间计，切后台不会走慢 */
const glass = reactive({ total: 60, left: 60, endsAt: 0, turns: 0 })
let timer: ReturnType<typeof setInterval> | undefined
</script>

<script setup lang="ts">
/** 实体玻璃沙漏：点瓶身 180° 倒过来重新计时，流完响一声瓷杯。 */
import { computed, onMounted } from 'vue'
import { trackAct } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { comicPop, pointOf, TINTS } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'
import BaseDialog from '../common/BaseDialog.vue'

const emit = defineEmits<{ close: [] }>()
const PRESETS = [{ s: 60, label: '1 分钟', note: '桌游回合' }, { s: 180, label: '3 分钟', note: '煮面计时' }, { s: 300, label: '5 分钟', note: '泡茶歇会' }]

function run() {
  clearInterval(timer)
  glass.endsAt = Date.now() + glass.total * 1000
  glass.left = glass.total
  timer = setInterval(() => {
    glass.left = Math.max(0, Math.ceil((glass.endsAt - Date.now()) / 1000))
    if (glass.left > 0) return
    clearInterval(timer)
    play('ceramic', 2)
    setTimeout(() => play('clink'), 260)
    vibrate([20, 60, 20])
    toast.success('沙漏流完啦！时间到～', { silent: true, duration: 4000 })
  }, 200)
}
function flip(e: Event) {
  glass.turns++
  play('wood')
  vibrate(8)
  comicPop(pointOf(e), '翻转⏳', TINTS.brass)
  trackAct('hourglass')
  // 等瓶子翻过来再开始流
  clearInterval(timer)
  glass.left = glass.total
  setTimeout(run, 520)
}
function pick(s: number) { glass.total = s; play('tick', 3); run() }
onMounted(() => { if (!glass.endsAt || glass.left <= 0) run() })
const rest = computed(() => glass.left / glass.total)
const clock = computed(() => `${String(Math.floor(glass.left / 60)).padStart(2, '0')}:${String(glass.left % 60).padStart(2, '0')}`)
/** 瓶子倒过来以后，画面里的上下也要跟着换，沙子才总是往下流 */
const flipped = computed(() => glass.turns % 2 === 1)
</script>

<template>
  <BaseDialog open icon="hourglass" title="方桌玻璃沙漏" @close="emit('close')">
    <div class="wrap">
      <button type="button" class="glass" data-silent :style="{ transform: `rotate(${glass.turns * 180}deg)` }" aria-label="翻转沙漏，重新计时" @click="flip">
        <svg viewBox="0 0 96 124">
          <defs><clipPath id="hg-body"><path d="M22 15h52c0 29-20 41-22 47 2 6 22 18 22 47H22c0-29 20-41 22-47-2-6-22-18-22-47Z" /></clipPath></defs>
          <path d="M22 15h52c0 29-20 41-22 47 2 6 22 18 22 47H22c0-29 20-41 22-47-2-6-22-18-22-47Z" fill="rgba(255,253,247,.75)" stroke="#211b16" stroke-width="2.2" />
          <g :transform="flipped ? 'rotate(180 48 62)' : undefined"><g clip-path="url(#hg-body)">
            <rect class="sand" x="20" width="56" :y="24 + (1 - rest) * 36" :height="Math.max(0, 36 * rest)" fill="#f0b94b" />
            <path d="M24 109q24-34 48 0Z" fill="#e09a2b" :style="{ transform: `scaleY(${.12 + (1 - rest) * .88})`, transformOrigin: '48px 109px' }" class="sand" />
            <path v-if="glass.left > 0" class="stream" d="M48 58v50" stroke="#f0b94b" stroke-width="2.2" stroke-dasharray="3 3" />
          </g></g>
          <path d="M30 22c1 14 8 22 13 30" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".8" />
          <rect x="14" y="6" width="68" height="9" rx="4" fill="#c4821a" stroke="#211b16" stroke-width="2.2" /><rect x="14" y="109" width="68" height="9" rx="4" fill="#c4821a" stroke="#211b16" stroke-width="2.2" />
        </svg>
      </button>
      <strong class="num" role="timer">{{ clock }}</strong>
      <div class="presets"><button v-for="p in PRESETS" :key="p.s" type="button" class="mini-btn" :class="{ accent: glass.total === p.s }" data-silent @click="pick(p.s)">{{ p.label }}<small>{{ p.note }}</small></button></div>
      <p>点玻璃沙漏可以 180° 倒过来重新开始；关掉这里沙子也会继续流。</p>
    </div>
  </BaseDialog>
</template>

<style scoped>
.wrap { display: grid; justify-items: center; gap: 14px; }
.glass { width: 108px; padding: 0; border: 0; background: none; transition: transform .62s var(--ease-spring); } .glass svg { width: 100%; }
.sand { transition: y .3s linear, height .3s linear, transform .3s linear; }
.stream { animation: stream .5s linear infinite; } @keyframes stream { to { stroke-dashoffset: -6; } }
strong { color: var(--text-h); font: 800 30px/1 var(--mono); }
.presets { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; } .mini-btn { min-height: 38px; } .mini-btn small { font-size: 11px; font-weight: 500; opacity: .75; }
p { color: var(--text-faint); font-size: 12px; text-align: center; }
</style>
