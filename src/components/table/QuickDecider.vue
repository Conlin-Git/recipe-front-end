<script setup lang="ts">
/** 随手决策：桌面中央一枚木骰子或黄铜纪念币，用手指拨出去，弹几下落定。长按底栏「开桌」或从快捷面板呼出。 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { trackAct } from '../../composables/useAchievements'
import { burstSparks } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import BaseDialog from '../common/BaseDialog.vue'
import '../ui/handIconsMore'
import SegmentedControl from '../ui/SegmentedControl.vue'

const emit = defineEmits<{ close: [] }>()
const kind = ref<'dice' | 'coin'>('dice')
const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
/** 每个点数朝上时骰子要转到的角度 */
const FACING: Array<[x: number, y: number]> = [[0, 0], [0, -90], [90, 0], [-90, 0], [0, 90], [0, 180]]

const rot = ref({ x: -22, y: 28 })
const lift = ref(0)
const rolling = ref(false)
const result = ref<number | null>(null)
let frame = 0
const thing = ref<HTMLElement | null>(null)

/** 抛出去：高度按重力和回弹一帧帧算，转角在最后一次落地时正好停在结果上 */
function toss(power = 1, dirX = Math.random() - 0.5) {
  if (rolling.value) return
  const value = kind.value === 'dice' ? 1 + Math.floor(Math.random() * 6) : Math.floor(Math.random() * 2)
  const [fx, fy] = kind.value === 'dice' ? FACING[value - 1]! : [value ? 180 : 0, 0]
  const from = { ...rot.value }, spins = 2 + Math.round(power)
  const settle = (now: number, face: number, turns: number) => now + ((face - now) % 360 + 360) % 360 + turns * 360
  const to = { x: settle(from.x, fx, spins + (kind.value === 'coin' ? 3 : 0)), y: kind.value === 'coin' ? settle(from.y, 0, 0) : settle(from.y, fy, dirX < 0 ? spins : spins + 1) }
  result.value = null
  rolling.value = true
  play('whoosh')
  vibrate(8)
  const G = 2600, BOUNCE = 0.5, finish = () => {
    rot.value = { x: to.x % 360, y: to.y % 360 }
    lift.value = 0
    rolling.value = false
    result.value = value
    play('success')
    vibrate(16)
    const r = thing.value?.getBoundingClientRect()
    if (r) burstSparks({ x: r.left + r.width / 2, y: r.bottom }, '#c4821a')
    trackAct('dice')
  }
  if (reducedMotion()) return finish()
  let y = 0, v = 620 + power * 240, last = performance.now(), hits = 0
  // 先算出总时长，旋转才能和落地同时结束
  let total = 0
  for (let u = v; u > 90; u *= BOUNCE) total += (2 * u) / G
  const start = last
  const tick = (now: number) => {
    const dt = Math.min(0.032, (now - last) / 1000), t = Math.min(1, (now - start) / 1000 / total)
    last = now
    y += v * dt
    v -= G * dt
    if (y <= 0) {
      y = 0
      v = -v * BOUNCE
      hits++
      if (v > 60) { if (kind.value === 'dice') play('wood'); else play('clink'); vibrate(Math.max(3, 12 - hits * 3)) }
    }
    const k = 1 - (1 - t) ** 2.4
    rot.value = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }
    lift.value = y
    if (t < 1) frame = requestAnimationFrame(tick); else finish()
  }
  frame = requestAnimationFrame(tick)
}

// 拨动：按住可以转着看，甩出去就抛
let grab: { x: number; y: number; at: number; rx: number; ry: number } | null = null
function down(e: PointerEvent) { if (rolling.value) return; grab = { x: e.clientX, y: e.clientY, at: e.timeStamp, rx: rot.value.x, ry: rot.value.y }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function move(e: PointerEvent) { if (grab) rot.value = { x: grab.rx - (e.clientY - grab.y) * 0.6, y: grab.ry + (e.clientX - grab.x) * 0.6 } }
function up(e: PointerEvent) {
  if (!grab) return
  const dx = e.clientX - grab.x, dy = e.clientY - grab.y, speed = Math.hypot(dx, dy) / Math.max(16, e.timeStamp - grab.at)
  grab = null
  toss(Math.min(3, Math.max(0.6, speed * 1.4)), dx)
}
function swap(next: 'dice' | 'coin') { if (rolling.value) return; kind.value = next; result.value = null; rot.value = next === 'dice' ? { x: -22, y: 28 } : { x: 0, y: 0 } }
const words = computed(() => (result.value === null ? (rolling.value ? '…' : '拨一下，或者点一下') : kind.value === 'dice' ? `${result.value} 点` : result.value ? '反面「糖」' : '正面「方」'))
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <BaseDialog open icon="dice" title="桌面小决定" @close="emit('close')">
    <div class="wrap">
      <SegmentedControl :model-value="kind" small label="用什么决定" :options="[{ value: 'dice', label: '木骰子' }, { value: 'coin', label: '黄铜纪念币' }]" @update:model-value="swap" />
      <div class="stage">
        <button ref="thing" type="button" class="grab" data-silent :aria-label="kind === 'dice' ? '掷骰子' : '抛硬币'" :style="{ transform: `translateY(${-Math.min(150, lift * .55)}px)` }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="grab = null" @keydown.enter.prevent="toss()" @keydown.space.prevent="toss()">
          <span v-if="kind === 'dice'" class="cube" :style="{ transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)` }"><span v-for="(p, i) in PIPS" :key="i" class="side" :class="`s${i + 1}`"><i v-for="n in 9" :key="n" :class="{ on: p.includes(n - 1) }" /></span></span>
          <span v-else class="coin" :style="{ transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)` }"><b>方</b><b class="tail">糖</b></span>
        </button>
        <i class="shade" :style="{ transform: `scale(${1 - Math.min(.55, lift / 480)})`, opacity: 1 - Math.min(.7, lift / 300) }" />
      </div>
      <strong aria-live="polite">{{ words }}</strong>
      <p>谁先手、今晚谁洗碗，交给它。</p>
    </div>
  </BaseDialog>
</template>

<style scoped>
.wrap { display: grid; justify-items: center; gap: 12px; }
.stage { position: relative; display: grid; place-items: end center; width: 100%; height: 230px; padding-bottom: 34px; border: 1.5px solid var(--border); border-radius: 18px; background: var(--table-felt); perspective: 700px; overflow: hidden; }
.grab { position: relative; z-index: 1; width: 92px; height: 92px; padding: 0; border: 0; background: none; touch-action: none; cursor: grab; transform-style: preserve-3d; } .grab:active { cursor: grabbing; }
.cube { position: absolute; inset: 9px; transform-style: preserve-3d; }
.side { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 12px; border: 2px solid #211b16; border-radius: 13px; background: linear-gradient(135deg, #e8c48c, #cf9f5d); box-shadow: inset 0 0 12px #8c5a2355; } .side i { border-radius: 50%; } .side .on { background: #211b16; } .s1 .on { background: #d94a2b; transform: scale(1.5); }
.s1 { transform: translateZ(37px); } .s2 { transform: rotateY(90deg) translateZ(37px); } .s3 { transform: rotateX(-90deg) translateZ(37px); } .s4 { transform: rotateX(90deg) translateZ(37px); } .s5 { transform: rotateY(-90deg) translateZ(37px); } .s6 { transform: rotateY(180deg) translateZ(37px); }
.coin { position: absolute; inset: 0; transform-style: preserve-3d; } .coin b { position: absolute; inset: 0; display: grid; place-items: center; border: 2.5px solid #211b16; border-radius: 50%; outline: 2px dashed #8f5c0d; outline-offset: -12px; background: conic-gradient(from 200deg, #f6d477, #d6941b, #fce8a8, #c47e0d, #f6d477); color: #5b3a05; font: 900 34px/1 var(--serif); backface-visibility: hidden; } .tail { transform: rotateX(180deg); }
.shade { position: absolute; left: 50%; bottom: 20px; width: 92px; height: 18px; margin-left: -46px; border-radius: 50%; background: radial-gradient(closest-side, rgba(38, 28, 16, .42), transparent); }
strong { color: var(--text-h); font-size: 20px; font-weight: 800; } p { font-size: 12.5px; }
</style>
