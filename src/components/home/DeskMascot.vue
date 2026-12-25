<script lang="ts">
/** 每次打开页面，方糖最多推两回杯子、偷玩三回；离开首页再回来也接着算 */
let cupsLeft = 2, sneaksLeft = 3
</script>

<script setup lang="ts">
/**
 * 客厅顶部的桌灵看板：摸头、投喂、说话，右侧是正在热玩的房间和今日抽签。
 * 等级和口粮是全站共用的；没登录时只在本页里玩，不记录。
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Component } from 'vue'
import { useRouter } from 'vue-router'
import { feedMascot, getMascot, listZines, pullSlot, type MascotState, type Snack } from '../../api/life'
import { earn, trackAct } from '../../composables/useAchievements'
import { useIdle } from '../../composables/useIdle'
import { toast } from '../../composables/useToast'
import { burstSparks, comicPop, confettiRain, pointOf, TINTS, type Point } from '../../design-system/comicPop'
import { ambient, lively } from '../../design-system/lively'
import { reducedMotion } from '../../design-system/motion'
import { feast, festival, night, season, SEASON_META, type Season } from '../../design-system/season'
import { play, vibrate } from '../../design-system/sound'
import { prefetch } from '../../router/prefetch'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { crumbOf, takeCooked } from '../mascot/crumb'
import MascotFigure from '../mascot/MascotFigure.vue'
import HandIcon from '../ui/HandIcon.vue'

const props = defineProps<{ rooms: number; name: string }>()
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()

interface Line { text: string; go?: () => void }
const go = (path: string) => () => { if (auth.isLoggedIn) void router.push(path); else ui.requireLogin(path) }
const hour = new Date().getHours()
const hello = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
const FESTIVAL: Record<string, string> = { midautumn: '中秋快乐！方糖留了半块月饼给你🥮', solstice: '冬至啦，汤圆和饺子，方糖选择都要🥟', eve: '过年啦！点点顶栏的鞭炮，热闹一下🧨', newyear: '新年好！今天手气一定旺🧧' }
const greeting = computed<Line>(() => ({ text: festival.value ? FESTIVAL[festival.value]! : `${hello}呀${props.name ? props.name : ''}！今天围着方桌玩点什么？` }))
const line = ref<Line>(greeting.value)
let spoken = false
watch(greeting, (next) => { if (!spoken) line.value = next })
function say(next: Line | string) { spoken = true; line.value = typeof next === 'string' ? { text: next } : next }
watch(() => ui.say, (text) => { if (text) { say(text); ui.say = '' } }, { immediate: true })

// ---- 刚在厨房打完卡回来：嘴角沾着那道菜，摸一下头才擦掉 ----
const crumb = ref('')
const cooked = takeCooked()
if (cooked) { crumb.value = crumbOf(cooked); say(`「${cooked}」真香，好满足呀……嗯？嘴角有东西吗？`) }

// ---- 夜猫子模式与月初出刊 ----
let gone = false
onMounted(async () => {
  if (cooked) cheerUp()
  if (!auth.isLoggedIn) return
  if (night.value) {
    void earn('night_owl')
    if (cooked) return // 刚吃饱，不劝夜宵
    say('这么晚还没睡呀？方糖给你捧杯热牛奶🥛')
    try { const r = await pullSlot('', 'quick', []); if (!gone) say({ text: `饿了的话，十分钟能做好「${r.title}」🌙`, go: go('/kitchen') }) } catch { /* 没摇到就只陪着 */ }
  } else if (new Date().getDate() <= 7) {
    try { const [latest] = (await listZines()).filter((i) => i.includes('-')); if (latest && !gone && !spoken) say({ text: `${Number(latest.slice(5))} 月的亲友手账刊出炉啦，点我翻翻看`, go: go(`/life/zine/${latest}`) }) } catch { /* 还没有内容就不提 */ }
  }
})
onBeforeUnmount(() => { gone = true })

// ---- 摸头 ----
const LINES = ['喵呜～摸头充电完成！今天也要开心呀✨', '来一局《拉斯维加斯》皇家筹码版吗？', '冰箱里的西瓜再不吃就要被偷偷吃光啦🍉', '拿不定主意？去开桌点盲抽，我帮你挑一款！', '好痒好痒 >◡< 再摸就要解锁隐藏徽章咯！']
/** 过年那几天换着说这几句 */
const SPRING_LINES = ['恭喜发财！红包在方糖手里，摸一下沾沾财气🧧', '三羊开泰，今年的第一局现在就开？', '饺子刚出锅，蘸醋还是蘸酱油呀🥟', '倒着的「福」点开就正啦，去房规里试试', '新的一年，把把好牌，顿顿光盘🎉']
const figure = ref<HTMLElement | null>(null)
const happy = ref(false)
const bounced = ref(0)
let pets = 0
let calm: ReturnType<typeof setTimeout> | undefined
function cheerUp() { happy.value = true; bounced.value++; clearTimeout(calm); calm = setTimeout(() => { happy.value = false }, 900) }
onBeforeUnmount(() => clearTimeout(calm))
function pet(e: Event) {
  pets++
  const max = pets % 5 === 0, at = pointOf(e)
  crumb.value = ''
  cheerUp()
  vibrate(max ? [10, 30, 10, 30, 20] : 8)
  play(max ? 'win' : 'meow')
  say(max ? '好感度 MAX！！方糖给你撒花庆祝🌸✨' : (feast.value ? SPRING_LINES : LINES)[(pets - 1) % LINES.length]!)
  comicPop(at, max ? '好感MAX🌸' : pets % 3 === 0 ? '♥ 开心！' : 'ポン✨', TINTS.sakura)
  burstSparks(at, TINTS.sakura)
  if (max) { confettiRain(); void earn('sugar') }
  trackAct('pet')
}

// ---- 发呆 40 秒，方糖开始推杯子。演的那一段等要用时才下载 ----
const cupShow = shallowRef<Component | null>(null)
const toyShow = shallowRef<Component | null>(null)
/** 有弹窗、正在输入、安静档、系统减弱动效时不演 */
const busy = () => document.hidden || !ambient() || !!document.querySelector('[role="dialog"]') || !!document.activeElement?.matches('input, textarea, select, [contenteditable]')
/** 热闹档来得勤一倍 */
const often = (ms: number) => () => (lively.value === 'lively' ? ms / 2 : ms)
const stopIdle = useIdle(often(40_000), () => {
  if (cupsLeft < 1) stopIdle()
  if (cupsLeft > 0 && !cupShow.value && !toyShow.value && !busy()) void playCup(Date.now())
})
async function playCup(asked: number) {
  const act = await import('./CupPush.vue').catch(() => null)
  // 下载太久的话，人可能已经回来了
  if (!act || gone || busy() || toyShow.value || Date.now() - asked > 3000) return
  cupsLeft--
  cupShow.value = act.default
}
function cupDone(text: string) { cupShow.value = null; if (text) say(text) }

// ---- 发呆 20 秒，方糖以为没人，偷偷掏小玩意儿出来玩；十秒左右就收好，赶在推杯子之前 ----
/** 自己玩够收起来的：要等你回来过，才会再玩一次 */
let alone = false
const STIR = ['pointermove', 'pointerdown', 'keydown'] as const
function stirred() { alone = false; for (const type of STIR) removeEventListener(type, stirred, { capture: true }) }
const stopNap = useIdle(often(20_000), () => {
  if (sneaksLeft < 1) return stopNap()
  if (!alone && !toyShow.value && !cupShow.value && !busy()) void playToy(Date.now())
})
/** 当季小景在屏幕上看得见时，一半的机会改去串门 */
const spot = shallowRef<{ spot: HTMLElement; season: Season } | null>(null)
function perch() {
  const el = season.value && Math.random() < 0.5 ? document.querySelector<HTMLElement>('.home .cap-wrap .prop') : null, r = el?.getBoundingClientRect()
  return el && r && r.width > 0 && r.top > 0 && r.bottom < innerHeight ? { spot: el, season: season.value! } : null
}
/** 两个下载要分开写：写成一个三元，打包后会合并成一次调用，Roam 的样式表就漏在外面，方糖掉到屏幕底下去 */
const loadRoam = () => import('./Roam.vue'), loadToy = () => import('./SneakToy.vue')
const AWAY = '我去那边坐坐，马上回来～'
/** 出门前正说着的话，回来接着说 */
let parting: Line | null = null
async function playToy(asked: number) {
  sneaksLeft--
  const out = perch(), act = await (out ? loadRoam() : loadToy()).catch(() => null)
  // 下载慢了就算了：人可能回来了，再晚也会撞上推杯子
  if (!act || gone || busy() || cupShow.value || Date.now() - asked > 3000) return
  spot.value = out
  toyShow.value = act.default
  if (out && !line.value.go) { parting = line.value; say(AWAY) }
}
/** 被撞见了嘴硬一句。正说着能点的话（出刊了、去做饭）时不抢，人多半就是回来点它的 */
function caught(excuse: string) { if (!line.value.go) say(excuse) }
function toyDone(quiet: boolean) {
  toyShow.value = null
  if (parting && line.value.text === AWAY) line.value = parting
  parting = null
  if (!quiet) return
  alone = true
  for (const type of STIR) addEventListener(type, stirred, { capture: true, passive: true })
}
onBeforeUnmount(stirred)

// ---- 投喂 ----
const SNACKS: Array<[Snack, string]> = [['dango', '🍡'], ['berry', '🍓'], ['fish', '🐟'], ['cookie', '🍪'], ['cupcake', '🧁']]
const pet_ = ref<MascotState | null>(null)
watch(() => auth.token, async (token) => {
  pet_.value = null
  if (!token) return
  try { const s = await getMascot(); if (auth.token === token) pet_.value = s } catch { /* 取不到就不显示等级 */ }
}, { immediate: true })
const feeding = ref(false)
let bites = 0
const localFeeds = ref(0)
const level = computed(() => pet_.value?.level ?? 1 + Math.floor(localFeeds.value / 3))
const tip = computed(() => (pet_.value ? `全站一起喂的：再喂 ${pet_.value.need - pet_.value.progress} 口升级。你今天还有 ${pet_.value.free} 份零食，公共口粮 ${pet_.value.food} 份` : '登录后和亲友一起把方糖喂胖'))
function toss(from: Point, snack: string) {
  const r = figure.value?.getBoundingClientRect()
  if (!r || reducedMotion() || document.hidden) return Promise.resolve()
  const dx = r.left + r.width / 2 - from.x, dy = r.top + r.height * 0.62 - from.y, el = document.createElement('span')
  el.textContent = snack
  Object.assign(el.style, { position: 'fixed', left: `${from.x - 11}px`, top: `${from.y - 14}px`, zIndex: '1250', fontSize: '21px', lineHeight: '1', pointerEvents: 'none' })
  document.body.append(el)
  return el.animate([{ transform: 'none' }, { transform: `translate(${dx / 2}px,${dy / 2 - 42}px) scale(1.25) rotate(140deg)`, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(.35) rotate(260deg)`, opacity: 0.2 }], { duration: 520, easing: 'cubic-bezier(.3,.6,.4,1)' }).finished.then(() => el.remove(), () => el.remove())
}
async function feed(e: Event) {
  if (feeding.value) return
  const from = pointOf(e), [id, emoji] = SNACKS[bites++ % SNACKS.length]!
  feeding.value = true
  play('pop')
  try {
    const [next] = await Promise.all([auth.isLoggedIn ? feedMascot(id) : null, toss(from, emoji)])
    const before = level.value
    if (next) pet_.value = next; else localFeeds.value++
    const up = next ? next.leveled : level.value > before, r = figure.value?.getBoundingClientRect(), at = r ? { x: r.left + r.width / 2, y: r.top + 6 } : from
    cheerUp()
    play(up ? 'win' : 'meow')
    comicPop(at, up ? `升级 LV.${level.value}✨` : '啊呜♥+10', TINTS.sakura)
    burstSparks({ x: at.x, y: at.y + 18 }, TINTS.sakura)
    if (up) confettiRain()
    say(up && level.value === 3 ? '叮铃～谢谢大家，方糖有小铃铛啦！' : up && level.value === 5 ? '方糖解锁了当季限定小配饰！换个季节还有别的✨' : `啊呜～真好吃！方糖好感 +10（当前 LV.${level.value}）♥`)
    trackAct('feed')
  } catch (err) { play('wood'); say(err instanceof Error ? err.message : '零食掉地上了，再喂一次'); toast.error(err instanceof Error ? err.message : '没有喂到', { silent: true }) } finally { feeding.value = false }
}
const seasonHint = computed(() => (season.value ? SEASON_META[season.value].name : ''))
</script>

<template>
  <section class="mascot-bar card" :class="{ pushing: cupShow || (toyShow && !spot) }" aria-label="桌灵方糖">
    <button ref="figure" type="button" class="figure" data-silent aria-label="摸摸方糖的头" title="点我摸摸头，连摸 5 下有惊喜～" @click="pet"><span :key="bounced" :class="{ bounce: bounced }"><MascotFigure :size="46" :mood="happy ? 'happy' : 'calm'" :level="level" :crumb="crumb || undefined" look="pointer" /></span></button>
    <div class="say">
      <strong>方糖 · 桌灵 <i :title="tip">LV.{{ level }}</i><button type="button" class="feed" data-silent :title="tip" :aria-label="`投喂方糖。${tip}`" @click="feed"><HandIcon name="dango" :size="13" /> 投喂</button></strong>
      <button v-if="line.go" type="button" class="line link" @click="line.go()">{{ line.text }}</button>
      <p v-else class="line" aria-live="polite" :title="line.text" :data-season="seasonHint">{{ line.text }}</p>
    </div>
    <div class="pills">
      <button type="button" class="pill live" @pointerdown="prefetch('/games')" @click="go('/games')()"><i class="pulse" />{{ rooms ? `${rooms} 桌在玩` : '开一桌' }}</button>
      <button type="button" class="pill draw" @click="ui.omikujiOpen = true"><HandIcon name="omikuji" :size="17" />今日抽签</button>
    </div>
    <component :is="cupShow" v-if="cupShow && figure" :figure="figure" @done="cupDone" />
    <component :is="toyShow" v-if="toyShow && figure" :figure="figure" v-bind="spot" @caught="caught" @done="toyDone" />
  </section>
</template>

<style scoped>
.mascot-bar { flex: none; display: flex; align-items: center; gap: 11px; padding: 9px 12px; background: linear-gradient(115deg, var(--sakura-soft), transparent 60%), var(--surface); }
.figure { flex: none; width: 48px; height: 50px; padding: 0; border: 0; background: none; transition: transform .28s var(--ease-spring); } .figure:active { transform: scale(.9) translateY(2px); } .figure span { display: block; } .bounce { animation: mascot-bounce .46s var(--ease-spring); }
@keyframes mascot-bounce { 35% { transform: scale(1.16, .88) translateY(3px); } 70% { transform: scale(.94, 1.1) translateY(-6px); } }
.say { flex: 1; min-width: 0; }
strong { display: flex; align-items: center; gap: 6px; color: var(--text-h); font-size: 14.5px; font-weight: 750; line-height: 1.25; white-space: nowrap; } strong i { padding: 2px 6px; border-radius: 99px; background: var(--sakura); color: #fffdf7; font-size: 10px; font-style: normal; font-weight: 700; line-height: 1.1; }
.feed { position: relative; padding: 2px 7px; border: 1px solid var(--sakura); border-radius: 99px; background: var(--sakura-soft); color: var(--rose); font-size: 10.5px; font-weight: 700; line-height: 1.3; transition: transform .18s var(--ease-spring); } .feed:active { transform: scale(.9); } .feed::after { content: ''; position: absolute; inset: -9px -5px; }
.line { display: -webkit-box; width: 100%; margin: 3px 0 0; padding: 0; overflow: hidden; border: 0; background: none; color: var(--text); font-size: 12px; font-weight: 500; line-height: 1.35; text-align: left; -webkit-box-orient: vertical; -webkit-line-clamp: 2; } .link { color: var(--accent); font-weight: 650; }
/* 推杯子、偷玩的时候把说话的地方腾出来，位置照旧占着，条的高度不变 */
.say { transition: opacity .24s; } .pushing .say { opacity: 0; pointer-events: none; } .pushing .figure { position: relative; z-index: 1; }
.pills { flex: none; display: grid; gap: 5px; }
.pill { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 26px; padding: 0 10px; border: 1px solid; border-radius: 99px; font-size: 11.5px; font-weight: 700; line-height: 1; white-space: nowrap; transition: transform .18s var(--ease-spring); } .pill:active { transform: scale(.94); }
.live { border-color: color-mix(in srgb, var(--pine) 28%, transparent); background: var(--pine-soft); color: var(--pine); } .draw { border-color: color-mix(in srgb, var(--brass) 32%, transparent); background: var(--brass-soft); color: var(--amber); }
@media (min-width: 768px) { .mascot-bar { padding: 11px 16px; } .pills { grid-auto-flow: column; gap: 8px; } .pill { min-height: 32px; padding: 0 13px; font-size: 12.5px; } .line { font-size: 12.5px; } }
@media (max-width: 359px) { .mascot-bar { gap: 8px; padding: 8px 10px; } .pill { padding: 0 8px; } }
</style>
