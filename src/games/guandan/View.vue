<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import CardFan from '../shared/CardFan.vue'
import PlayingCard from '../shared/PlayingCard.vue'
import ActionMark from '../shared/ActionMark.vue'
import UiButton from '../../components/ui/UiButton.vue'
import type { State } from './engine'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { faces, label, rank, suit, wild, identify } from './cards'
import { mayDeclare, check, redealt, RELAY, returnable } from './engine'
import { arranged, suggestions } from './hand'
import { ambient } from '../../design-system/lively'
import { covered } from '../../design-system/rest'
import { play, vibrate } from '../../design-system/sound'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, me, send, who } = useRound(props, 'card')
const cards = ref<number[]>([])
const relay = ref(false)
const relayTip = '让先|每队每副一次。选好牌后声明，赢下这一墩且双方队友仍有牌，改由对家领出。被压或接风不扣次数。'
const bySuit = ref(false)
const tool = ref<'hints' | 'flushes' | null>(null)
const cursor = ref(0)
// 全明牌复盘和实时观战都没有座位：前者在下方摆出 1 号座的牌，后者继续保密
const open = computed(() => props.session.mode === 'replay' && props.session.mySeat === null)
const hand = computed(() => (s.value.hands[open.value ? 0 : me.value] ?? []).filter(c => c >= 0))
// 换局后手牌、级牌一下子全变了：说清上一局谁赢、谁进贡了哪张，打出第一手牌就收起
const report = computed(() => redealt(s.value) ? s.value.news.replace(/(给 )?(\d) 号/g, (_, to, n) => (to ? '给' : '') + who(n - 1)) : '')
const returning = computed(() => s.value.returns.length > 0)
const action = computed(() => (returning.value ? 'return' : 'play'))
const error = computed(() =>
  !mine.value || !cards.value.length ? '' : check(s.value, me.value, { type: action.value, at: 0, cards: cards.value }),
)
const combo = computed(() =>
  !error.value && cards.value.length && !returning.value ? identify(cards.value, s.value.level, s.value.last)?.kind : '',
)
const eligible = computed(() => returning.value && mine.value ? returnable(s.value, me.value) : [])
const offerRelay = computed(() => mine.value && !!combo.value && mayDeclare(s.value, me.value, cards.value.length))
watch(offerRelay, available => { if (!available) relay.value = false })
const ideas = computed(() => {
  if (!mine.value || !hand.value.length) return { hints: [], flushes: [] }
  if (returning.value) return { hints: eligible.value.map(c => [c]), flushes: [] }
  return suggestions(hand.value, s.value.level, s.value.last)
})
function choose(ids: number[]) {
  cards.value = ids
  tool.value = null
}
watch([me, () => s.value.step, () => s.value.deal], () => { relay.value = false; choose([]) })
function arrange() {
  if (!mine.value) return
  bySuit.value = !bySuit.value
  play('slide')
}
function suggest(key: 'hints' | 'flushes') {
  const list = ideas.value[key]
  if (!list.length) return
  cursor.value = tool.value === key ? (cursor.value + 1) % list.length : 0
  tool.value = key
  cards.value = list[cursor.value]!.slice()
  play('tick')
}
function submit() {
  if (mine.value && cards.value.length && !error.value) send(action.value, offerRelay.value && relay.value ? RELAY : 0, cards.value.slice())
}
function shortcut(e: KeyboardEvent) {
  if (!mine.value || e.repeat || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
  if (document.hidden || covered.value || document.querySelector('[role="dialog"]')) return
  const el = e.target instanceof HTMLElement ? e.target : null
  if (el?.isContentEditable || el?.closest('input,textarea,select,[role="textbox"],[contenteditable]')) return
  if (el && el !== document.body && el !== document.documentElement && !root.value?.contains(el)) return
  switch (e.key.toLowerCase()) {
    case 'r': arrange(); break
    case 'f': suggest('flushes'); break
    case 'h': suggest('hints'); break
    case 'escape': choose([]); break
    case 'enter':
      if (el?.closest('button, a')) return
      submit()
      break
    default: return
  }
  e.preventDefault()
}
// 公开大牌盖在桌边的小签上，避开已出的牌；过牌、复盘、重连补帧不重放。
const stamp = computed(() => {
  const p = s.value.last
  return p && (p.bomb || ['顺子', '钢板', '三连对'].includes(p.kind)) ? p.kind : ''
})
const impact = ref(false)
watch(() => s.value.step, (step, prev) => {
  impact.value = !!stamp.value && !s.value.passes && step === prev + 1 && props.session.mode !== 'replay' && !document.hidden && ambient()
  if (!impact.value) return
  play('stamp')
  if (s.value.lead === me.value && s.value.last?.bomb) vibrate(18)
})
// 上家在左、下家在右。观战时以 1 号座为正面，不把脱敏的牌号交给牌面组件。
const anchor = computed(() => Math.max(0, me.value))
const sides = ['self', 'east', 'north', 'west'] as const
const seats = computed(() =>
  sides.map((side, i) => {
    const seat = (anchor.value + i) % 4
    return {
      side,
      seat,
      name: who(seat).slice(0, 5),
      count: s.value.hands[seat]!.length,
      played: s.value.played?.[seat] ?? null,
      team: i % 2 === 0,
    }
  }),
)
const ownTeam = computed(() => anchor.value % 2)
// 两副牌中同花同点的牌面相同，点选和连选仍使用唯一牌号。
const code = (c: number) => (rank(c) > 12 ? 'X' + (rank(c) - 12) : 'SHCD'[suit(c)]! + '23456789TJQKA'[rank(c)]!)
const handIds = computed(() => arranged(hand.value, s.value.level, bySuit.value).map(String))
const selected = computed({
  get: () => cards.value.map(String),
  set: (ids: string[]) => {
    choose(ids.map(Number))
  },
})
const describe = (id: string) => label(+id) + (wild(+id, s.value.level) ? ' 配牌' : '')
const root = ref<HTMLElement>()
const illustrated = ref(false)
const small = ref(false)
const compact = ref(false)
const low = ref(false)
const palm = ref(false)
const room = ref(0)
const doubleSize = ref(56)
const expanded = ref(false)
const canExpand = computed(() => palm.value && mine.value && hand.value.length > 14)
watch([canExpand, me, () => s.value.step, () => s.value.deal], () => { expanded.value = false })
const size = ref(56)
const gap = ref(17)
// 单排让牌心落在可见部分，放大的手写点数（含 10）和花色不被下张牌压住。
const fanSize = computed(() => {
  if (!palm.value) return size.value
  if (expanded.value) return doubleSize.value
  return Math.min(size.value, Math.floor(room.value / (1 + 0.59 * Math.max(0, hand.value.length - 1))))
})
let observer: ResizeObserver | undefined
onMounted(() => {
  window.addEventListener('keydown', shortcut)
  const el = root.value!
  observer = new ResizeObserver(() => {
    const h = el.clientHeight,
      w = Math.min(1460, el.clientWidth)
    // 还贡前最多 28 张。窄屏分两排，横屏留下足够的牌角供点选。
    illustrated.value = w >= 600 && h >= 250
    small.value = w < 420 || (w < 500 && h >= 400)
    compact.value = !small.value && h <= 430
    low.value = compact.value && (h <= 330 || w < 500)
    palm.value = compact.value && w >= 540 && w <= 1000 && h >= 252 && w > h * 1.45
    room.value = w - 12 // 左右内边距各 4，加 CardFan 预留的 4
    // 桌面留出两行操作和座签；双排每行至多 14 张，留足右侧的配牌标志。
    doubleSize.value = Math.floor(Math.min(70, (h - 148) / 2.53, room.value / (1 + 13 * 0.73)))
    const n = small.value ? 14 : 28
    size.value = Math.round(Math.min(114, h * (small.value ? 0.119 : h < 330 ? 0.192 : 0.218), small.value ? w * 0.163 : w * 0.084))
    gap.value = Math.max(12, Math.min(29, Math.floor((w - 28 - size.value) / (n - 1))))
  })
  observer.observe(el)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('keydown', shortcut)
})
// 两侧出牌区较窄。长牌型分两行，各行只完整展开最后一张。
function rows(played: number[], side: string) {
  const per = small.value && (side === 'north' || side === 'self') ? 8 : 6
  if (played.length <= per) return [played]
  const cut = Math.ceil(played.length / 2)
  return [played.slice(0, cut), played.slice(cut)]
}
const instruction = computed(() => {
  const last = s.value.last
  const count = tool.value ? ideas.value[tool.value].length : 0
  const progress = count > 1 ? ' ' + (cursor.value + 1) + '/' + count : ''
  if (error.value) return returning.value ? '此牌不能还贡' : '牌型不符或不够大'
  if (returning.value) return cards.value.length ? '还 ' + label(cards.value[0]!) + progress : '选一张还贡'
  if (combo.value) return combo.value + (relay.value ? ' · 让先' : progress || ' · ' + cards.value.length + ' 张')
  if (!last) return '领出 · ' + hand.value.length + ' 张'
  if (!ideas.value.hints.length) return '没有更大牌'
  return (s.value.lead === (me.value + 2) % 4 ? '队友 · ' : '跟牌 · ') + last.kind
})
</script>
<template>
  <div class="round-table guandan" ref="root" :class="{ small, compact, low, palm, expanded }">
    <div class="layout">
      <div class="round-board felt" @click="choose([])">
        <div class="levels">
          <div v-for="(side, i) in ['己方', '对方']" :key="side" class="level">
            <span v-if="s.relay" data-tip-tap :data-tip="relayTip" tabindex="0" @click.stop>{{ me < 0 ? (i ? '双' : '单') : side[0] }}让{{ Number(s.relay.left[(ownTeam + i) % 2]) }}</span>
            <span v-else>{{ me < 0 ? (i ? '双号' : '单号') : side }}</span>
            <b>{{ faces[s.match ? s.levels[(ownTeam + i) % 2]! : s.level] }}</b>
          </div>
        </div>
        <div class="meta">
          <span v-if="returning && s.returnLimit" class="seal" data-tip-tap data-tip="低还贡|只能还不超过上限的非级牌。没有可还的牌时，改还最小的一张。" tabindex="0" @click.stop>还≤{{ s.returnLimit }}</span>
          <span v-else-if="stamp" :key="s.last!.cards.join(',')" class="seal" :class="{ impact }">{{ stamp }}</span>
          <span v-else>{{ s.match ? '第 ' + s.deal + ' 局' : '单局' }} · 打 {{ faces[s.level] }}</span>
          <b>♥{{ faces[s.level] }} 配</b>
        </div>
        <p v-if="report" class="report" role="status">{{ report }}</p>
        <template v-for="pl in seats" :key="pl.seat">
          <div
            v-if="pl.side !== 'self'"
            class="seat"
            :class="[pl.side, { partner: pl.team, few: pl.count > 0 && pl.count < 3, active: !s.end && pl.seat === s.turn }]"
          >
            <svg
              class="portrait"
              viewBox="0 0 48 48"
              width="46"
              height="46"
              stroke="#35251b"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="2" y="2" width="44" height="44" rx="14" :fill="pl.team ? '#88d2bf' : '#efaf77'" />
              <path
                d="M6 27 7 9 18 16Q24 14 30 16L41 9 42 27Q45 41 24 42 3 41 6 27Z"
                :fill="pl.side === 'north' ? '#ffe4a7' : pl.side === 'east' ? '#ccd8df' : '#fff6df'"
              />
              <path d="M12 18V15L15 18M33 18 36 15V18" fill="#e38664" stroke="none" />
              <path d="M16 25V28M32 25V28M22 30H26L24 32ZM24 32Q21 36 19 33M24 32Q27 36 29 33" fill="#36251c" />
              <path v-if="pl.side !== 'west'" d="M20 16L21 19M25 16V20M30 17L29 19" stroke="#815839" />
              <path d="M11 31H14M34 31H37" stroke="#f39b80" stroke-width="3" />
            </svg>
            <div class="nameplate">
              <b>{{ pl.name }}</b>
              <span
                >{{ pl.side === 'north' ? '队友 · ' : ''
                }}{{ pl.count ? pl.count + ' 张' : '第 ' + (s.places.indexOf(pl.seat) + 1) + ' 名' }}</span
              >
            </div>
          </div>
          <div v-if="pl.played" class="play" :class="[pl.side, { latest: pl.seat === s.lead }]">
            <div v-if="pl.played.length" class="trail" :class="{ long: pl.played.length > 6 }">
              <div v-for="(row, r) in rows(pl.played, pl.side)" :key="r" class="line">
                <span v-for="(c, i) in row" :key="c" class="mini" :class="{ edge: i === row.length - 1 }">
                  <PlayingCard
                    :class="{ wild: wild(c, s.level), covered: i < row.length - 1 }"
                    :card="code(c)"
                    :label="describe(String(c))"
                  />
                </span>
              </div>
            </div>
            <b v-else class="passed">不出</b>
            <b v-if="s.relay?.declared && pl.seat === s.lead" class="seal declared" data-tip-tap :data-tip="relayTip" tabindex="0" @click.stop>让先</b>
          </div>
        </template>
        <UiButton v-if="canExpand" class="tool expand" size="sm" :aria-pressed="expanded"
          :title="expanded ? '收回单排，查看四家出牌' : '双排放大手牌，保留当前要跟的牌'"
          @click.stop="expanded = !expanded">{{ expanded ? '单排' : '双排' }}</UiButton>
        <div v-if="mine" class="round-actions" data-tour="step-2" data-table-keep @click.stop>
          <div class="turn-line">
            <UiButton class="tool sort" size="sm" :aria-pressed="bySuit" aria-keyshortcuts="R"
              :title="bySuit ? '按点数理牌 (R)' : '按花色理牌 (R)'" @click="arrange"><ActionMark v-if="illustrated" kind="sort" />{{ bySuit ? '点数' : '理牌' }}</UiButton>
            <UiButton v-if="offerRelay" class="tool flush" size="sm" :aria-pressed="relay" :data-tip="relayTip" @click="relay = !relay">{{ relay ? '已让先' : '让先' }}</UiButton>
            <UiButton v-else-if="!returning" class="tool flush" size="sm" :disabled="!ideas.flushes.length" aria-keyshortcuts="F"
              title="轮选能出的同花顺 (F)" @click="suggest('flushes')"><ActionMark v-if="illustrated" kind="flush" />同花顺</UiButton>
            <button type="button" class="selection" :class="{ warning: error }" :disabled="!cards.length"
              :aria-label="cards.length ? instruction + '，点此清空' : instruction" aria-keyshortcuts="Escape" @click="choose([])">
              <span class="status" aria-live="polite">{{ instruction }}</span>
              <b v-if="cards.length" aria-hidden="true">×</b>
            </button>
          </div>
          <div class="choices">
            <UiButton class="act pass" :disabled="returning || !s.last" @click="send('pass')">不出</UiButton>
            <UiButton class="act hint" :disabled="!ideas.hints.length" aria-keyshortcuts="H" title="轮选提示 (H)" @click="suggest('hints')"><ActionMark v-if="illustrated" kind="hint" />提示</UiButton>
            <UiButton class="act confirm" variant="primary" :disabled="!cards.length || !!error"
              aria-keyshortcuts="Enter" title="确认已选牌 (Enter)" @click="submit"><ActionMark v-if="illustrated" kind="play" />{{ returning ? '还贡' : '出牌' }}</UiButton>
          </div>
        </div>
      </div>
      <div class="hand" data-table-keep data-tour="step-1">
        <CardFan
          v-if="handIds.length"
          v-model="selected"
          box-select
          :cards="handIds"
          :multiple="!returning"
          :disabled="!mine"
          :usable="returning ? id => eligible.includes(+id) : undefined"
          :size="fanSize"
          :min-gap="expanded ? doubleSize : gap"
          :row-step="expanded ? 1.13 : 1.02"
          :label-of="describe"
        >
          <template #card="{ card, covered }">
            <PlayingCard :class="{ wild: wild(+card, s.level), covered }" :large-index="palm && covered"
              :dim="returning && mine && !eligible.includes(+card)" :card="code(+card)" :label="describe(card)" />
            <b v-if="wild(+card, s.level)" class="wild-mark" aria-hidden="true">配</b>
          </template>
        </CardFan>
        <p v-else-if="me < 0 && !open" class="watching">旁观中 · 手牌保密</p>
      </div>
    </div>
  </div>
</template>
<style scoped>
.guandan {
  position: relative;
  container-type: size;
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: flex;
  justify-content: center;
  color: var(--text-h);
}
.layout {
  width: 100%;
  height: 100%;
  max-width: 1460px;
  display: flex;
  flex-direction: column;
  padding: 10px 10px 6px;
  line-height: 1.25;
}
.round-board {
  flex: 1;
  min-height: 0;
}
/* 暖木桌面：几块拼板加一圈深色桌沿。画在伪元素上，出牌区的尺寸和间距不受影响 */
.felt {
  --wood-1: #ecc891;
  --wood-2: #dcae6c;
  --rim: #c98f4c;
  --rim-line: #8c6239;
  --seam: #8c62395c;
  --grain: #8c62391a;
  --on-wood: #4f3722;
  position: relative;
  isolation: isolate;
}
[data-theme='dark'] .felt {
  --wood-1: #6a4b30;
  --wood-2: #54391f;
  --rim: #46301b;
  --rim-line: #23170d;
  --seam: #2a1b0f8c;
  --grain: #1f130a24;
  --on-wood: #e9d6b8;
}
.felt::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  border: 5px solid var(--rim);
  border-radius: 20px;
  box-shadow:
    0 0 0 1.5px var(--rim-line),
    0 4px 0 1px var(--rim-line),
    inset 0 0 0 1.5px var(--rim-line),
    inset 0 6px 14px -6px #211b1659;
  background:
    radial-gradient(75% 70% at 50% 40%, #fff3d630, transparent),
    repeating-linear-gradient(180deg, transparent 0 56px, var(--seam) 56px 57.5px),
    repeating-linear-gradient(
      178.6deg,
      var(--grain) 0 1.5px,
      transparent 1.5px 7px,
      var(--grain) 7px 8px,
      transparent 8px 15px
    ),
    linear-gradient(170deg, var(--wood-1), var(--wood-2));
}

.levels,
.meta,
.seat,
.play {
  position: absolute;
  display: flex;
  align-items: center;
}
.levels,
.meta {
  top: clamp(12px, 2.5cqh, 23px);
  color: var(--on-wood);
  font-size: 14px;
  gap: 7px;
}
.levels {
  left: 2.5%;
}
.level {
  display: flex;
  align-items: center;
  gap: 6px;
}
.level b {
  color: var(--text-h);
  border-radius: 7px;
  border: 1.5px solid var(--ink);
  background: var(--surface);
  min-width: 30px;
  text-align: center;
  font-size: 21px;
}
.meta {
  right: 2.5%;
}
.meta b {
  color: var(--danger);
  background: var(--surface);
  border-radius: 7px;
  padding: 4px 9px;
}
.seat {
  gap: 7px;
  border: 1.5px solid var(--border-strong);
  background: var(--surface);
  border-radius: 15px;
  padding: 4px 9px 4px 4px;
  box-shadow: 0 2.5px 0 var(--edge-3d);
}
.seat.active {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.nameplate {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font-size: 15px;
}
.nameplate b {
  max-width: 80px;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.nameplate span {
  color: var(--text);
  font-weight: 600;
  font-size: 13px;
}
.seat.partner { border-color: var(--paint-green); }
.partner .nameplate span { color: var(--paint-green); }
.few .nameplate span { color: var(--danger); }
.watching { text-align: center; padding: 8px; color: var(--text); font-size: 13px; }
.report { position: absolute; z-index: 1; top: 74px; left: 16%; right: 16%; width: fit-content; margin: 0 auto; padding: 3px 10px; border: 1.5px solid var(--border-strong); border-radius: 10px; background: var(--surface); color: var(--text-h); font-size: 14px; line-height: 1.35; text-align: center; pointer-events: none; }
/* 这时桌上还没有牌：手机竖屏放在对家出牌那一行，横屏让开左右两家和「双排」按钮 */
.small .report { top: 64px; left: 5%; right: 5%; font-size: 12px; }
.compact .report { top: 58px; font-size: 12px; line-height: 1.25; }
.expanded .report { display: none; }
.seal {
  display: block;
  padding: 2px 7px;
  color: #9d301d;
  border: 2px solid #9d301d;
  border-radius: 6px 4px 7px 5px;
  background: #fff0cb;
  font-weight: 850;
  transform: rotate(-5deg);
}
.seal.impact { animation: imprint .36s var(--ease-spring) both; }
@keyframes imprint {
  from { opacity: .2; transform: scale(1.38) rotate(-12deg); }
  64% { opacity: 1; transform: scale(.94) rotate(-4deg); }
  to { opacity: 1; transform: scale(1) rotate(-5deg); }
}
.wild-mark {
  position: absolute;
  left: 5%;
  top: 46%;
  display: grid;
  place-items: center;
  width: clamp(14px, 2.4cqw, 22px);
  height: clamp(14px, 2.4cqw, 22px);
  border-radius: 4px 3px 5px 3px;
  background: #af3926;
  color: #fff4d8;
  font-size: clamp(10px, 1.7cqw, 15px);
  transform: rotate(-7deg);
  pointer-events: none;
}
.seat.north {
  left: 0;
  right: 0;
  top: 12px;
  width: 144px;
  margin-inline: auto;
  justify-content: center;
}
.seat.east,
.seat.west {
  top: 34%;
  flex-direction: column;
  padding: 4px 6px 7px;
  width: 9%;
  min-width: 72px;
  max-width: 96px;
  gap: 3px;
}
.seat.west {
  left: 2%;
}
.seat.east {
  right: 2%;
}
.play {
  width: 24%;
  height: 42%;
  justify-content: center;
  flex-direction: column;
  gap: 3px;
}
.play.north {
  top: 74px;
  left: 38%;
  height: calc(50% - 42px);
}
.play.east,
.play.west {
  top: 34%;
}
.play.east {
  right: 13%;
}
.play.west {
  left: 13%;
}
.play.self {
  bottom: 7px;
  left: 38%;
  height: calc(50% - 42px);
}
.trail {
  --laid: clamp(34px, min(9.5cqh, 6.5cqw), 70px);
  --peek: calc(var(--laid) * 0.45);
  display: flex;
  flex-direction: column;
  align-items: center;
}
.line {
  display: flex;
  justify-content: center;
}
.line + .line {
  margin-top: calc(var(--laid) * -0.67);
}
.mini {
  position: relative;
  width: var(--peek);
  flex: none;
}
.mini.edge,
.mini .playing-card {
  width: var(--laid);
}
.mini :deep(.turned) {
  display: none;
}
.latest .playing-card {
  border-color: var(--accent);
  box-shadow: 0 2px 0 var(--accent-dark);
}
.play .declared { position: absolute; right: 0; bottom: 0; font-size: clamp(10px, 3vmin, 13px); padding: 1px 3px; pointer-events: auto; }
.passed {
  font-size: clamp(14px, 3.2cqh, 21px);
  font-weight: 700;
  padding: 4px 10px;
  border: 1.5px solid var(--ink);
  border-radius: 99px;
  background: var(--surface);
}

/* 操作浮在木桌两角；只在轮到自己时出现，牌桌和牌扇高度保持不变。 */
.round-actions,
.turn-line,
.choices {
  display: flex;
  align-items: center;
}
.round-actions {
  position: absolute;
  z-index: 3;
  bottom: 15px;
  left: 2%;
  width: 96%;
  justify-content: space-between;
  pointer-events: none;
}
.turn-line {
  width: 36%;
  gap: 6px;
  pointer-events: auto;
}
.turn-line .tool {
  min-width: var(--tap-min, 40px);
  min-height: var(--tap-min, 40px);
  padding: 0 10px;
}
.tool[aria-pressed='true'] {
  border-color: var(--paint-green);
  color: var(--paint-green);
}
.selection {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  flex: 1;
  min-width: 0;
  min-height: var(--tap-min, 40px);
  padding: 2px 4px;
  border: 0;
  border-radius: 8px;
  background: var(--surface);
  color: var(--text-h);
  font-size: 13px;
  font-weight: 650;
  line-height: 1.24;
}
.selection:disabled {
  color: var(--on-wood);
  background: none;
  cursor: default;
}
.selection b {
  font-size: 16px;
}
.warning {
  color: var(--danger);
}
.choices {
  width: 35%;
  justify-content: flex-end;
  gap: 9px;
  pointer-events: auto;
}
.choices .act {
  flex: 1;
  min-width: var(--tap-min, 40px);
  min-height: max(46px, var(--tap-min, 40px));
  max-width: 128px;
  padding: 0 5px;
  font-size: 15px;
}
.hand {
  flex: none;
  width: 100%;
}
.hand :deep(.held.on .playing-card) {
  border-color: var(--accent);
  box-shadow:
    inset 0 0 0 1.5px var(--accent),
    0 2px 0 var(--accent-dark);
}
.playing-card.wild {
  background: linear-gradient(160deg, #fff6ce, #ffdd86);
}
@container (max-width:680px) {
  .levels,
  .meta {
    font-size: 12px;
    gap: 5px;
  }
  .level {
    gap: 3px;
  }
  .level b {
    font-size: 17px;
    min-width: 22px;
  }
  .seat.east,
  .seat.west {
    min-width: 53px;
    padding: 3px;
  }
  .nameplate,
  .nameplate span {
    font-size: 11px;
  }
  .nameplate b {
    max-width: 46px;
  }
  .portrait {
    width: 36px;
    height: 36px;
  }
  .seat.north {
    width: 121px;
  }
  .play.west {
    left: 14%;
  }
  .play.east {
    right: 14%;
  }
  .play.west,
  .play.east {
    width: 23%;
  }
  .turn-line .tool { padding: 0 6px; font-size: 12px; }
  .selection { font-size: 12px; }
}
.small .layout {
  padding: 6px 8px;
}
.small .levels {
  left: 4%;
  top: 14px;
}
.small .level {
  flex-direction: column;
}
.small .meta {
  flex-direction: column;
  right: 4%;
  top: 14px;
}
.small .meta b {
  padding: 3px 5px;
}
.small .seat.west {
  left: 3%;
}
.small .seat.east {
  right: 3%;
}
.small .play.west,
.small .play.east {
  width: 26%;
}
.small .play.west {
  left: 22%;
}
.small .play.east {
  right: 22%;
}
.small .play.north,
.small .play.self {
  width: 55%;
  left: 22.5%;
}

.small .round-actions {
  bottom: 13px;
  left: 4%;
  width: 92%;
}
.small .turn-line {
  position: relative;
  width: 38%;
  gap: 4px;
}
.small .turn-line .tool { flex: 1; padding: 0 3px; }
.small .turn-line .flush { flex: 1.3; }
.small .selection {
  position: absolute;
  bottom: calc(var(--tap-min, 40px) + 4px);
  /* 定位基准是占 38% 的左侧工具栏，纸签居于整条操作栏中央。 */
  left: calc(100% * 24 / 38);
  width: calc(100% * 52 / 38);
  min-height: var(--tap-min, 40px);
  padding: 1px 5px;
}
.small .choices {
  width: 60%;
  gap: 4px;
}
.small .choices .act {
  min-height: var(--tap-min, 40px);
  padding: 0 3px;
  gap: 2px;
  font-size: 14px;
}
/* 座签下方的空间分三行，手牌从两排变成一排时只扩展中间的留白。 */
.small .felt {
  --row: calc((100% - 86px - 2 * var(--tap-min, 40px)) / 3);
}
.small .play.north, .small .play.self, .small .play.west, .small .play.east { height: var(--row); }
.small .play.north { top: 64px; }
.small .play.self { bottom: calc(22px + 2 * var(--tap-min, 40px)); }
.small .play.west, .small .play.east { top: calc(64px + var(--row)); }
.small .seat.west, .small .seat.east {
  top: calc(64px + 1.5 * var(--row));
  transform: translateY(-50%);
}
.small .trail {
  --laid: clamp(19px, min(9cqw, calc((70cqh - 196px) / 4.8)), 42px);
}
.small .east .trail, .small .west .trail {
  --laid: clamp(19px, min(7.2cqw, calc((70cqh - 196px) / 4.8)), 36px);
}
.small .play .trail.long { --laid: clamp(14px, min(7.2cqw, calc((70cqh - 196px) / 7)), 34px); }

.compact .layout {
  padding: 4px 8px;
}
.compact .seat.north {
  top: 6px;
  width: 121px;
}
.compact .seat {
  padding: 2px 5px;
  gap: 3px;
  border-radius: 10px;
}
.compact .portrait {
  width: 29px;
  height: 29px;
}
.compact .seat.east,
.compact .seat.west {
  padding: 2px 4px;
  min-width: 60px;
  gap: 1px;
}
.compact .nameplate b {
  max-width: 49px;
}
.compact .nameplate,
.compact .nameplate span {
  font-size: 11px;
  line-height: 1.08;
}
.compact .levels,
.compact .meta {
  top: 10px;
  font-size: 12px;
}
.compact .level b {
  min-width: 22px;
  font-size: 16px;
}
.compact .trail {
  --laid: clamp(24px, min(6.5cqw, 10.4cqh), 42px);
}
.compact .play.west .trail,
.compact .play.east .trail {
  --laid: clamp(28px, min(11.5cqh, 5.2cqw), 44px);
}
.compact .play.north .long,
.compact .play.self .long {
  --laid: clamp(18px, 7.5cqh, 30px);
}
.compact .passed {
  padding: 2px 10px;
  font-size: 13px;
}

.compact .round-actions {
  bottom: 10px;
}
.compact .turn-line {
  gap: 4px;
}
.compact .turn-line .tool {
  min-width: max(44px, var(--tap-min, 40px));
  padding: 0 6px;
}
.compact .turn-line .tool, .compact .turn-line .selection, .compact .choices .act {
  min-height: max(45px, var(--tap-min, 40px));
}
.compact .choices {
  gap: 6px;
}
.compact .choices .act {
  font-size: 14px;
  gap: 2px;
}
.compact .seat.east .portrait, .compact .seat.west .portrait { width: 24px; height: 24px; }
.compact .seat.east,
.compact .seat.west {
  top: 27%;
}
.compact .play.east,
.compact .play.west {
  top: 22%;
  height: 45%;
}
.compact .play.north {
  top: 43px;
  height: calc(50% - 30px);
}
.compact .play.self {
  bottom: 8px;
  height: calc(50% - 27px);
}
.compact .hand :deep(.card-fan) {
  padding: 14px 0 3px;
}
.compact .hand :deep(.held.on) {
  transform: translateY(-11px);
}

/* 矮横屏给两侧出牌留出专用横带。中央保留两排，自己的上一手不会被按钮挡住。 */
.low .seat.north { top: 7px; width: 124px; }
.low .seat.north .nameplate { flex-direction: row; gap: 4px; }
.low .seat.north .portrait { width: 18px; height: 18px; }
.low .seat.east, .low .seat.west {
  width: 11%;
  min-width: 42px;
  top: calc(50% - 10px);
  transform: translateY(-50%);
}

.low .seat.east .nameplate b, .low .seat.west .nameplate b { max-width: min(49px, 8cqw); }
.low .levels, .low .meta { top: 8px; gap: 4px; font-size: 11px; }
.low .meta b, .low .seal { padding: 2px 4px; }
.low .play.west, .low .play.east {
  top: 32px;
  height: calc(100% - 45px - var(--tap-min, 40px));
  width: 23%;
}
.low .play.west { left: 14%; }
.low .play.east { right: 14%; }
.low .play.north, .low .play.self { height: calc(50% - 21px); }
.low .play.north { top: 33px; }
.low .trail, .low .play.west .trail, .low .play.east .trail {
  --laid: min(6.2cqw, 11.5cqh);
}
.low .play .trail.long { --laid: min(6.2cqw, 7.6cqh); }
.low .turn-line, .low .choices { width: 37%; }
.low .turn-line .tool, .low .turn-line .selection, .low .choices .act { min-height: var(--tap-min, 40px); }
.low .turn-line .tool { padding: 0 3px; }
.low .turn-line .selection { padding: 0 2px; font-size: 11px; }
.low .choices, .low .turn-line { gap: 4px; }

/* 手机横屏按桌内可用高度布局，避让由外层处理。 */
.palm .layout { padding: 4px; }
.palm.low .play.west, .palm.low .play.east {
  top: 30%;
  height: 39%;
}
.palm .hand :deep(.card-fan) { padding: 19px 0 3px; }
.palm .hand :deep(.held.on) { transform: translateY(-16px); }
.palm .hand .wild-mark { top: 72%; }
.palm .turn-line .tool, .palm .turn-line .selection, .palm .choices .act,
.palm .expand { min-height: calc(var(--tap-min, 40px) * 1.1); }
.palm .turn-line .tool, .palm .expand { min-width: calc(var(--tap-min, 40px) * 1.1); }
.palm .expand {
  position: absolute;
  top: 7px;
  left: 26%;
  width: 10%;
  padding: 0 3px;
  font-size: 13px;
}
/* 主动放大时，中央保留要跟的牌，三家手牌张数和级牌信息仍可见。 */
.expanded .seat.east, .expanded .seat.west {
  top: 33px;
  width: 22%;
  max-width: 124px;
  transform: none;
  flex-direction: row;
  justify-content: center;
  gap: 4px;
}
.expanded .seat .nameplate { flex-direction: row; gap: 4px; }
.expanded .seat.north .portrait, .expanded .seat.west .portrait,
.expanded .seat.east .portrait { width: 18px; height: 18px; }
.expanded .meta { top: 7px; }
.expanded .meta b, .expanded .seal { padding: 2px 4px; }
.expanded .seat.north { width: 124px; }
.expanded .round-actions { bottom: 7px; }
.expanded .hand .wild-mark {
  top: 41%;
  left: 47%;
  width: 22%;
  height: 16%;
  font-size: 10px;
}
.expanded .hand :deep(.held.on) { transform: translateY(-6px); }
.expanded .play { display: none; }
.palm.expanded .play.latest {
  display: flex;
  top: 36px;
  left: 38%;
  width: 24%;
  height: calc(100% - 45px);
}
.expanded .play.latest .trail { --laid: min(6.2cqw, 13cqh, 43px); }
.expanded .play.latest .trail.long { --laid: min(6cqw, 9cqh, 27px); }

@container (max-height:257px) {
  .low .seat.east .portrait, .low .seat.west .portrait { display: none; }
}

@container (min-width: 600px) {
  .turn-line .tool, .choices .act { gap: 3px; }
  .turn-line .tool { padding-inline: 5px; }
  .turn-line .action-mark, .choices .action-mark { width: 18px; height: 18px; }
}
</style>
