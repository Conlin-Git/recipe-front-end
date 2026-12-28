<script setup lang="ts">
/** 今天吃什么：拉杆老虎机。结果由服务端先抽好，三个滚轮依次停下对出「主料 · 做法 · 分类」。 */
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { pullSlot, type SlotResult } from '../../api/life'
import { toast } from '../../composables/useToast'
import { celebrate, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'

const emit = defineEmits<{ open: [recipe: SlotResult] }>()
const FILL = [['土豆', '排骨', '豆腐', '鸡翅', '虾仁', '茄子', '牛腩', '鸡蛋', '白菜', '鲈鱼', '香菇'], ['红烧', '清蒸', '爆炒', '凉拌', '油焖', '糖醋', '香煎', '慢炖', '水煮', '干锅'], ['下饭菜', '家常菜', '快手菜', '汤羹', '主食', '川菜', '粤菜', '湘菜', '小吃']]
const taste = ref('')
const time = ref('')
const result = ref<SlotResult | null>(null)
const spinning = ref(false)
const pull = ref(0)
const seen: number[] = []
const strips = ref<string[][]>(FILL.map((f) => f.slice(0, 3)))
const reels = ref<HTMLElement[]>([])
const ROW = 64
const timers: Array<ReturnType<typeof setTimeout>> = []

/** 摇到一半离开了：菜单回来得再晚，也不在别的页面上响 */
let gone = false
async function spin() {
  if (spinning.value) return
  spinning.value = true
  result.value = null
  vibrate(12)
  play('stamp')
  try {
    const data = await pullSlot(taste.value, time.value, seen.slice(-50))
    if (gone) return
    seen.push(data.id)
    // 目标词放在倒数第二格，停下时正好落在中线
    strips.value = data.reels.map((word, i) => {
      const pool = FILL[i]!
      const n = 16 + i * 9
      return [strips.value[i]!.at(-2) ?? pool[0]!, ...Array.from({ length: n }, () => pool[Math.floor(Math.random() * pool.length)]!), word.slice(0, 5), pool[Math.floor(Math.random() * pool.length)]!]
    })
    await nextTick()
    if (gone) return
    const durations = [1500, 2150, 2900]
    reels.value.forEach((el, i) => {
      const distance = (strips.value[i]!.length - 3) * ROW
      el.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-distance - 10}px)`, offset: 0.94 }, { transform: `translateY(${-distance}px)` }], { duration: reducedMotion() ? 1 : durations[i]!, easing: 'cubic-bezier(.2,.65,.25,1)', fill: 'forwards' })
      timers.push(setTimeout(() => { play('wood'); vibrate(10) }, reducedMotion() ? 0 : durations[i]!))
    })
    if (!reducedMotion()) for (let t = 0; t < 2300; t += 70 + t / 22) timers.push(setTimeout(() => play('tick'), t))
    timers.push(setTimeout(() => { result.value = data; spinning.value = false; play('coin'); void celebrate() }, reducedMotion() ? 50 : 3050))
  } catch (e) { if (gone) return; spinning.value = false; toast.error(e instanceof Error ? e.message : '卡住了，再拉一次') }
}
onBeforeUnmount(() => { gone = true; timers.forEach(clearTimeout) })

// 拉杆：往下拖到底触发，松手弹回；键盘与点击同样可用
let from: number | null = null
function down(e: PointerEvent) { if (spinning.value) return; from = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function move(e: PointerEvent) { if (from !== null) pull.value = Math.max(0, Math.min(1, (e.clientY - from) / 110)) }
function up() {
  if (from === null) return
  const go = pull.value > 0.6 || pull.value < 0.06
  from = null
  if (go) { pull.value = 1; setTimeout(() => { pull.value = 0 }, 160); void spin() } else pull.value = 0
}
const offsets = computed(() => (result.value ? result.value.reels : []))
</script>

<template>
  <div class="slot">
    <div class="filters"><SegmentedControl v-model="taste" small label="口味" :options="['', '辣', '清淡', '甜', '酸', '下饭', '主食'].map((v) => ({ value: v, label: v || '都行' }))" />
      <SegmentedControl v-model="time" small label="耗时" :options="[{ value: '', label: '不限时间' }, { value: 'quick', label: '10 分钟内' }, { value: 'normal', label: '半小时内' }, { value: 'slow', label: '慢慢做' }]" /></div>
    <div class="cabinet">
      <div class="machine">
        <div class="marquee" :class="{ on: spinning }" aria-hidden="true"><i v-for="n in 11" :key="n" :style="{ '--i': n }" /></div>
        <div class="window" role="status" :aria-label="offsets.length ? offsets.join('，') : '老虎机'">
          <div v-for="(strip, i) in strips" :key="i" class="reel"><div :ref="(el) => { if (el) reels[i] = el as HTMLElement }"><span v-for="(w, k) in strip" :key="k">{{ w }}</span></div></div>
          <hr />
        </div>
        <Transition name="tray" mode="out-in">
          <button v-if="result" :key="result.id" type="button" class="tray press" @click="emit('open', result)"><img v-if="result.thumb" :src="result.thumb" alt="" @error="($event.target as HTMLElement).hidden = true" /><span><b>{{ result.title }}</b><small>{{ [result.costtime, result.difficulty].filter(Boolean).join('，') }}</small></span><em>看做法</em></button>
          <p v-else class="tray idle">{{ spinning ? '转着呢…' : '拉一下右边的杆' }}</p>
        </Transition>
      </div>
      <button type="button" class="lever" aria-label="拉杆，摇一道菜" :disabled="spinning" :style="{ '--pull': pull }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="from = null; pull = 0" @keydown.enter.prevent="spin" @keydown.space.prevent="spin"><i class="rod" /><i class="ball" /></button>
    </div>
    <UiButton class="again" size="lg" variant="primary" :loading="spinning" @click="spin">{{ result ? '不想吃这个，再摇' : '摇一道菜' }}</UiButton>
  </div>
</template>

<style scoped>
.slot { display: grid; justify-items: center; gap: 22px; }
.filters { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; max-width: 100%; }
.cabinet { display: flex; align-items: center; gap: 4px; width: min(560px, 100%); }
.machine { flex: 1; min-width: 0; padding: 14px 18px 18px; border-radius: 24px; border: 2px solid var(--ink); background: linear-gradient(180deg, #d94a2b, #a63218); box-shadow: 0 5px 0 #7c2412, var(--shadow-float), inset 0 2px 0 #fff3e040; }
.marquee { display: flex; justify-content: space-between; padding: 0 8px 12px; }
.marquee i { width: 9px; height: 9px; border-radius: 50%; background: #ffd97a; opacity: .55; } .marquee.on i { animation: chase .7s infinite; animation-delay: calc(var(--i) * 64ms); }
@keyframes chase { 0% { opacity: 1; box-shadow: 0 0 9px #ffd97a; } 60% { opacity: .35; } }
.window { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; height: 192px; overflow: hidden; border-radius: 18px; border: 2px solid var(--ink); background: #4a2f1c; padding: 0 8px; }
.reel { height: 192px; overflow: hidden; background: linear-gradient(180deg, #d8b98c, #fffdf7 34%, #fffdf7 66%, #d8b98c); }
.reel span { display: grid; place-items: center; height: 64px; color: #211b16; font-size: clamp(18px, 4.6vw, 27px); font-weight: 750; white-space: nowrap; }
hr { position: absolute; left: 0; right: 0; top: 50%; height: 64px; margin: 0; border: 3px solid #ffd97a; border-width: 3px 0; transform: translateY(-50%); pointer-events: none; }
.tray { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 76px; margin-top: 14px; padding: 10px 16px 10px 10px; border: 0; border-radius: 18px; background: #fffdf7; color: #63584c; text-align: left; }
.tray img { width: 72px; height: 56px; object-fit: cover; border-radius: 11px; } .tray span { flex: 1; min-width: 0; } .tray b { display: block; font-size: 17px; color: #211b16; } .tray small { font-size: 13px; } .tray em { flex: none; font-style: normal; font-size: 14px; font-weight: 700; color: #d94a2b; }
.idle { justify-content: center; background: #fff3e01f; color: #ffe9d6; font-size: 15px; }
.tray-enter-active { transition: transform .34s var(--ease-spring), opacity .2s; } .tray-enter-from { opacity: 0; transform: translateY(-14px); }
.lever { position: relative; flex: none; width: 48px; height: 190px; border: 0; background: none; touch-action: none; cursor: grab; }
.lever::before { content: ''; position: absolute; left: 0; bottom: 48px; width: 20px; height: 56px; border-radius: 0 12px 12px 0; background: #6b5a48; }
.rod { position: absolute; left: 12px; bottom: 76px; width: 9px; height: 92px; border-radius: 9px; background: linear-gradient(90deg, #c9beae, #8a7d6c); transform-origin: 50% 100%; transform: scaleY(calc(1 - var(--pull) * 1.62)); transition: transform .34s var(--ease-spring); }
.ball { position: absolute; left: 0; bottom: 156px; width: 34px; height: 34px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ff9e82, #d94a2b 62%); box-shadow: 0 4px 10px #0004; transform: translateY(calc(var(--pull) * 150px)); transition: transform .34s var(--ease-spring); }
.lever:active .rod, .lever:active .ball { transition: none; }
.lever:disabled { opacity: .85; cursor: default; }
@media (max-width: 640px) { .machine { padding: 12px; border-radius: 24px; } .lever { width: 40px; } .filters { display: grid; justify-items: center; } .again { width: 100%; } }
</style>
