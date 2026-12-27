<script setup lang="ts">
/** 操作区：平时是「建造 / 换钱 / 四座奇迹」三种用法；需要做选择时换成对应的选项。所有选择都先选中再确认。 */
import { Check, Hammer, Trash2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { cardOf, CARDS, COLOR_NAME, tokenOf, WONDER_CAP, wonderOf } from './data'
import { engine } from './engine'
import Glyph from './Glyph.vue'
import { INK, TOKEN_ICON } from './icons'
import MiniCard from './MiniCard.vue'
import { builtTotal, cardQuote, other, razeTargets, sellGain, statsOf, wonderQuote, type DuelAction, type DuelState, type Quote } from './rules'
import { cardEffect, payText, wonderEffect } from './text'
import WonderBanner from './WonderBanner.vue'

const props = defineProps<{ state: DuelState; seat: number; ready: boolean; picked: number | null; tip: string; rivalName: string; lit: string }>()
const emit = defineEmits<{ act: [action: DuelAction] }>()
const s = computed(() => props.state)
const city = computed(() => s.value.cities[props.seat]!)
const reserve = ref(false)
const payment = computed(() => city.value.order && reserve.value ? { save: true as const } : {})
watch([() => props.seat, () => s.value.turn, () => s.value.age], () => { reserve.value = false })
const mine = computed(() => statsOf(city.value))
const theirs = computed(() => statsOf(s.value.cities[other(props.seat)]!))
const slot = computed(() => (props.picked === null ? null : s.value.board[props.picked] ?? null))
const card = computed(() => (slot.value?.card == null || !slot.value.up ? null : cardOf(slot.value.card)))
/** 不能这样做的原因；能做返回空串 */
const why = (a: DuelAction) => (props.ready ? engine.validate(s.value, props.seat, a, { rand: 0, now: 0 }) ?? '' : '还没轮到你')
const bought = (q: Quote) => q.buy.flatMap((n, r) => (n ? [{ r, n }] : []))

const build = computed(() => {
  if (!card.value || props.picked === null) return null
  const q = cardQuote(city.value, mine.value, theirs.value, card.value, payment.value.save), reason = why({ type: 'build', ...payment.value, slot: props.picked })
  return { q, reason, price: q.free ? '免费' : q.total ? `付 ${q.total} 金` : '不花钱' }
})
const sell = computed(() => ({ gain: sellGain(mine.value), reason: props.picked === null ? '' : why({ type: 'sell', slot: props.picked }) }))
const wonders = computed(() => city.value.wonders.map((w) => {
  const q = wonderQuote(city.value, mine.value, theirs.value, w.id, payment.value.save), built = w.under !== null, gone = !built && builtTotal(s.value) >= WONDER_CAP, short = q.total - city.value.coins
  const reason = built ? '已建成' : gone ? '作废' : short > 0 ? `还差 ${short} 金` : ''
  return { id: w.id, q, built, gone, short, reason, open: props.ready && props.picked !== null && !why({ type: 'wonder', ...payment.value, slot: props.picked, wonder: w.id }), tip: `${wonderOf(w.id).name}|${wonderEffect(wonderOf(w.id))}。${built ? '已建成' : gone ? '双方已建成 7 座，这座作废' : `要付 ${q.total} 金：${payText(q)}${reason ? `。${reason}` : ''}`}` }
}))
const blocked = computed(() => (props.ready && build.value?.reason && sell.value.reason ? sell.value.reason : ''))

// ---------------- 需要做选择的环节 ----------------
interface Choice { key: number; title: string; text: string; token?: number; card?: number }
const choices = computed<Choice[]>(() => {
  const token = (t: number): Choice => ({ key: t, token: t, title: tokenOf(t).name, text: tokenOf(t).text })
  const built = (id: number): Choice => ({ key: id, card: id, title: cardOf(id).name, text: cardEffect(CARDS[id]!) })
  switch (s.value.phase) {
    case 'token': return s.value.tokens.flatMap((t) => (t === null ? [] : [token(t)]))
    case 'library': return s.value.drawn.map(token)
    case 'raze': return razeTargets(s.value, s.value.turn, s.value.razing ?? 'brown').map(built)
    case 'revive': return [...s.value.discard].reverse().map(built)
    default: return []
  }
})
const chosen = ref<number | null>(null)
watch(() => [s.value.phase, s.value.turn], () => { chosen.value = null })
const VERB = { token: '选它', library: '选它', raze: '毁掉', revive: '建造' } as Record<string, string>
function confirm() {
  if (chosen.value === null) return
  const phase = s.value.phase
  emit('act', phase === 'raze' ? { type: 'raze', card: chosen.value } : phase === 'revive' ? { type: 'revive', card: chosen.value } : { type: 'token', token: chosen.value })
}
</script>

<template>
  <section class="dock" :class="{ held: !!card && s.phase === 'play' }" data-tour="step-2" aria-label="操作">
    <p class="tip" :class="{ mine: ready }" aria-live="polite"><span>{{ tip }}</span>
      <UiButton v-if="ready && card && s.phase === 'play' && city.order === false" size="sm"
        @click="picked !== null && emit('act', { type: 'sell', slot: picked, order: true })">弃牌备料 +{{ sell.gain - 2 }}金</UiButton>
      <UiButton v-else-if="ready && s.phase === 'play' && city.order" size="sm" @click="reserve = !reserve">{{ reserve ? '留单 · 点此抵扣' : '抵料≤3 · 点此留单' }}</UiButton><UiButton v-if="ready && choices.length" class="ok" variant="primary" size="sm" :disabled="chosen === null" @click="confirm"><Check :size="15" />{{ VERB[s.phase] }}</UiButton></p>

    <div v-if="ready && choices.length" class="choices">
      <button v-for="c in choices" :key="c.key" type="button" class="choice" :class="{ picked: chosen === c.key }" :aria-pressed="chosen === c.key" :data-choice="c.key" @click="chosen = c.key">
        <span v-if="c.token !== undefined" class="seal"><component :is="TOKEN_ICON[c.token]" :size="19" /></span><MiniCard v-else class="chip" :id="c.card!" />
        <span class="words"><b>{{ c.title }}</b><small>{{ c.text }}</small></span>
      </button>
    </div>

    <div v-else-if="ready && s.phase === 'first'" class="firsts">
      <button type="button" class="use" data-first="me" @click="emit('act', { type: 'first', seat })"><b>我先手</b><small>先挑露出来的牌</small></button>
      <button type="button" class="use" data-first="rival" @click="emit('act', { type: 'first', seat: other(seat) })"><b>让{{ rivalName }}先手</b><small>等对方翻开下面的牌</small></button>
    </div>

    <template v-else-if="s.phase !== 'draft'">
      <div v-if="!s.end" class="about"><template v-if="card"><i :style="{ background: INK[card.color] }">{{ COLOR_NAME[card.color] }}</i><p><b>{{ card.name }}</b>{{ cardEffect(card) }}<em v-if="!ready || blocked">（{{ blocked || tip }}）</em></p></template><p v-else class="faint">点一张亮起的牌，这里会写清楚每种用法要付多少钱</p></div>
      <div v-if="!s.end" class="uses">
        <button type="button" class="use main" data-act="build" :disabled="!build || !!build.reason" @click="picked !== null && emit('act', { type: 'build', ...payment, slot: picked })">
          <span class="row"><Hammer :size="16" /><b>建造</b><em v-if="build" class="num">{{ build.price }}</em></span>
          <small v-if="build" :class="{ bad: ready && build.reason }"><template v-if="ready && build.reason && !blocked">{{ build.reason.replace(/^要付 \d+ 金，/, '') }}；</template><template v-if="blocked">{{ blocked }}</template><template v-else>{{ payText(build.q, card?.cost) }}</template></small><small v-else>先选一张牌</small>
        </button>
        <button type="button" class="use" data-act="sell" :disabled="!card || !!sell.reason" @click="picked !== null && emit('act', { type: 'sell', slot: picked })">
          <span class="row"><Trash2 :size="16" /><b>弃掉</b><em class="num">得 {{ sell.gain }} 金</em></span>
          <small>2 金 + {{ sell.gain - 2 }} 张商业牌</small>
        </button>
      </div>
      <div class="wonders">
        <button v-for="w in wonders" :key="w.id" type="button" class="plot" :class="{ open: w.open }" :data-act="`wonder-${w.id}`" :data-tip="w.tip" :data-tip-tap="w.open ? undefined : ''" :aria-disabled="!w.open" :aria-label="w.tip.replace('|', '：')" @click="w.open && picked !== null && emit('act', { type: 'wonder', ...payment, slot: picked, wonder: w.id })">
          <WonderBanner class="banner" :id="w.id" :built="w.built" :gone="w.gone" :plain="w.open" :lit="lit === `${seat}-${w.id}`" :data-wonder="`${seat}-${w.id}`">
            <span v-if="w.built || w.gone" class="fee">{{ w.reason }}</span>
            <template v-else><span class="fee num" :class="{ bad: w.short > 0 }">{{ w.short > 0 ? `${w.q.total} 金，差 ${w.short}` : w.q.total ? `付 ${w.q.total} 金` : '不花钱' }}</span><span class="buys"><template v-if="bought(w.q).length">买<template v-for="b in bought(w.q)" :key="b.r"><Glyph :name="`r${b.r}`" /><i v-if="b.n > 1" class="num">{{ b.n }}</i></template></template><template v-else>资源自给</template></span></template>
          </WonderBanner>
        </button>
      </div>
    </template>
    <slot v-else />
  </section>
</template>

<style scoped>
.dock { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; padding: 10px 12px 12px; border: 1.5px solid var(--border); border-radius: 18px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); }
p { margin: 0; }
.tip { display: flex; align-items: center; gap: 10px; min-height: 24px; color: var(--text); font-size: 14px; line-height: 1.45; } .tip > span { flex: 1; min-width: 0; } .mine { color: var(--accent); font-weight: 650; }
.about { display: flex; align-items: center; gap: 8px; min-height: 38px; font-size: 13px; line-height: 1.45; } .about i { flex: none; padding: 2px 8px; border-radius: 7px; color: var(--ivory); font-size: 11.5px; font-style: normal; font-weight: 600; }
.about p { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; } .about b { margin-right: 8px; color: var(--text-h); font-size: 14px; } .about em { display: none; font-style: normal; }
.uses, .firsts { display: grid; grid-template-columns: 1.5fr 1fr; gap: 8px; } .firsts { grid-template-columns: 1fr 1fr; }
.use { display: grid; align-content: center; gap: 1px; min-width: 0; min-height: 50px; padding: 6px 12px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text-h); text-align: left; transition: border-color .2s, background-color .2s, transform .28s var(--ease-spring); }
.use:active:enabled { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); } .use:enabled:hover { border-color: var(--accent); } .main:enabled { border-color: var(--accent); background: var(--accent-bg); box-shadow: 0 2.5px 0 var(--accent-border); } .use:disabled { cursor: default; } .use:disabled .row { opacity: .6; }
.row { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 14.5px; line-height: 1.35; white-space: nowrap; } .row em { margin-left: auto; font-style: normal; font-weight: 750; }
.use small { display: -webkit-box; overflow: hidden; color: var(--text); font-size: 11.5px; line-height: 1.35; -webkit-box-orient: vertical; -webkit-line-clamp: 2; } .use small.bad { color: var(--danger); }
.wonders { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; }
.plot { display: block; min-width: 0; padding: 0; border: 2px solid transparent; border-radius: 12px; background: none; transition: transform .28s var(--ease-spring), border-color .2s; cursor: default; } .plot.open { border-color: var(--accent); cursor: pointer; } .plot.open:hover { transform: translateY(-2px); } .plot.open:active { transform: scale(.96); }
.banner { height: 62px; }
/* 小横幅上压着三行字，罩得深一点才读得清 */
.banner :deep(.veil) { background: linear-gradient(#2a1a1066, #2a1a10d9 48%, #2a1a10f2); }
.fee { overflow: hidden; color: #fbe3a2; font-size: 12px; font-weight: 700; line-height: 1.3; white-space: nowrap; } .fee.bad { color: #f8bfa8; }
.buys { display: flex; align-items: center; gap: 1px; overflow: hidden; color: #f3e9d6; font-size: 11px; line-height: 14px; white-space: nowrap; } .buys svg { font-size: 13px; } .buys i { margin-right: 2px; font-style: normal; font-weight: 700; }
.choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 7px; max-height: 176px; overflow-y: auto; scrollbar-width: thin; }
.choice { display: flex; align-items: center; gap: 9px; min-width: 0; min-height: 52px; padding: 6px 9px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); text-align: left; transition: border-color .2s, background-color .2s; }
.choice.picked { border-color: var(--accent); background: var(--accent-bg); } .words { min-width: 0; } .words b { display: block; color: var(--text-h); font-size: 13.5px; line-height: 1.35; } .words small { display: block; color: var(--text); font-size: 11.5px; line-height: 1.35; }
.seal { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; border: 1.5px solid var(--ink); background: radial-gradient(circle, #4a9a94 60%, #7cbab2 62%); color: var(--ivory); box-shadow: 0 2px 0 #2c625e; } .chip { border-image-source: none; flex: none; width: 36px; }
/* 手机：压紧行距，提示和牌面说明共用一块地方（没选牌时是提示，选了牌是说明）；点击目标仍不小于 40px */
@container du (max-width: 859px) {
  .dock { gap: 5px; padding: 5px 7px 7px; border-radius: 15px; } .tip { min-height: 34px; font-size: 13px; line-height: 1.35; } .about { min-height: 34px; font-size: 12px; line-height: 1.4; } .about b { margin-right: 6px; font-size: 13px; } .about em { display: inline; }
  .held .tip, .dock:not(.held) .about { display: none; }
  .uses, .firsts { grid-template-columns: 1.7fr 1fr; gap: 6px; } .firsts { grid-template-columns: 1fr 1fr; } .use { min-height: 49px; padding: 2px 9px; border-radius: 11px; } .row { gap: 5px; font-size: 13.5px; line-height: 1.25; } .use small { font-size: 11px; line-height: 1.25; }
  .wonders { gap: 3px; } .plot { border-width: 1.5px; } .banner { height: 49px; } .banner :deep(.label) { gap: 0; padding: 1px 4px 3px; } .banner :deep(b) { font-size: 11px; line-height: 1.3; } .fee { font-size: 11px; line-height: 1.25; } .buys { gap: 0; } .buys svg { font-size: 12px; } .buys i { margin-right: 1px; }
  .choices { grid-template-columns: 1fr 1fr; gap: 5px; max-height: 188px; } .choice { gap: 7px; padding: 4px 7px; } .words small { font-size: 11px; line-height: 1.3; }
}
/* 手机横屏：右栏又窄又矮，再压一档 */
@container du (min-width: 540px) and (max-height: 479px) {
  .dock { gap: 4px; padding: 4px 7px 5px; } .tip, .about { min-height: 31px; line-height: 1.3; } .uses { grid-template-columns: 1.5fr 1fr; } .use { min-height: 45px; } .use:not(.main) .row svg { display: none; } .banner { height: 45px; } .choices { max-height: none; }
}
</style>
