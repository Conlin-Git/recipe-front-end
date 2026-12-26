<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import CardFan from '../shared/CardFan.vue'
import PlayingCard from '../shared/PlayingCard.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { Lightbulb } from 'lucide-vue-next'
import type { State } from './engine'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { faces, label, rank, suit, wild, identify } from './cards'
import { check, options } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, me, send, who } = useRound(props, 'card')
const cards = ref<number[]>([])
const cursor = ref(0)
const hand = computed(() => s.value.hands[me.value] ?? [])
const returning = computed(() => s.value.returns.length > 0)
const action = computed(() => (returning.value ? 'return' : 'play'))
const error = computed(() =>
  !mine.value || !cards.value.length ? '' : check(s.value, me.value, { type: action.value, at: 0, cards: cards.value }),
)
const combo = computed(() =>
  !error.value && cards.value.length && !returning.value ? identify(cards.value, s.value.level, s.value.last)?.kind : '',
)
watch([me, () => s.value.step], () => {
  cards.value = []
  cursor.value = 0
})
function suggest() {
  const list = options(s.value, me.value).filter((a) => a.cards)
  cards.value = list.length ? list[cursor.value++ % list.length]!.cards! : []
}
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
const red = (c: number) => suit(c) === 1 || suit(c) === 3 || rank(c) === 14
const face = (c: number) => faces[rank(c)]!
// 两副牌中同花同点的牌面相同，点选和连选仍使用唯一牌号。
const code = (c: number) => (rank(c) > 12 ? 'X' + (rank(c) - 12) : 'SHCD'[suit(c)]! + '23456789TJQKA'[rank(c)]!)
const handIds = computed(() => hand.value.filter((c) => c >= 0).map(String))
const selected = computed({
  get: () => cards.value.map(String),
  set: (ids: string[]) => {
    cards.value = ids.map(Number)
  },
})
const describe = (id: string) => label(+id) + (wild(+id, s.value.level) ? ' 配牌' : '')
const root = ref<HTMLElement>()
const small = ref(false)
const size = ref(56)
const gap = ref(17)
let observer: ResizeObserver | undefined
onMounted(() => {
  const el = root.value!
  observer = new ResizeObserver(() => {
    const h = el.clientHeight,
      w = el.clientWidth
    // 还贡前最多 28 张。窄屏分两排，横屏留下足够的牌角供点选。
    small.value = w < 550
    const n = small.value ? 14 : 28
    size.value = Math.round(Math.min(114, h * (w < 550 ? 0.119 : 0.218), w < 550 ? w * 0.163 : w * 0.084))
    gap.value = Math.max(14, Math.min(29, Math.floor((w - 28 - size.value) / (n - 1))))
  })
  observer.observe(el)
})
onBeforeUnmount(() => observer?.disconnect())
// 两侧出牌区较窄。长牌型分两行，各行只完整展开最后一张。
function rows(played: number[], side: string) {
  const per = small.value && (side === 'west' || side === 'east') ? 5 : small.value ? 8 : 6
  if (played.length <= per) return [played]
  const cut = Math.ceil(played.length / 2)
  return [played.slice(0, cut), played.slice(cut)]
}
const instruction = computed(() => {
  if (error.value) return error.value
  if (returning.value) return '选一张牌还贡'
  if (combo.value) return combo.value + ' · ' + cards.value.length + ' 张'
  return s.value.last ? s.value.last.kind + ' · 跟牌' : '你先出牌'
})
</script>
<template>
  <div class="round-table guandan" ref="root">
    <div class="layout">
      <div class="round-board felt" @click="cards = []">
        <div class="levels">
          <div v-for="(side, i) in ['己方', '对方']" :key="side" class="level">
            <span>{{ me < 0 ? (i ? '双号' : '单号') : side }}</span>
            <b>{{ faces[s.match ? s.levels[(ownTeam + i) % 2]! : s.level] }}</b>
          </div>
        </div>
        <div class="meta">
          <span>{{ s.match ? '第 ' + s.deal + ' 局' : '单局' }} · 打 {{ faces[s.level] }}</span>
          <b>♥{{ faces[s.level] }} 配</b>
        </div>
        <template v-for="pl in seats" :key="pl.seat">
          <div
            v-if="pl.side !== 'self'"
            class="seat"
            :class="[pl.side, { partner: pl.team, active: !s.end && pl.seat === s.turn }]"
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
                  <span v-if="rank(c) > 12" aria-hidden="true" class="king" :class="{ red: red(c) }"
                    ><b>{{ face(c)[0] }}</b
                    ><b>王</b></span
                  >
                </span>
              </div>
            </div>
            <b v-else class="passed">不出</b>
          </div>
        </template>
        <div v-if="mine" class="round-actions" data-tour="step-2" @click.stop>
          <div class="turn-line">
            <span class="count">你 · {{ hand.length }} 张</span>
            <span class="status" :class="{ warning: error }" aria-live="polite">{{ instruction }}</span>
            <button v-if="cards.length" class="clear" @click="cards = []">清空</button>
          </div>
          <div class="choices">
            <UiButton class="act" :disabled="!mine || returning || !s.last" @click="send('pass')">不出</UiButton>
            <UiButton class="act" :disabled="!mine" @click="suggest"><Lightbulb :size="16" />提示</UiButton>
            <UiButton
              class="act"
              variant="primary"
              :disabled="!mine || !cards.length || !!error"
              @click="send(action, 0, cards)"
              >{{ returning ? '还贡' : '出牌' }}</UiButton
            >
          </div>
        </div>
      </div>
      <div class="hand" data-tour="step-1">
        <CardFan
          v-if="handIds.length"
          v-model="selected"
          :cards="handIds"
          :multiple="!returning"
          :disabled="!mine"
          :size="size"
          :min-gap="gap"
          :row-step="1.02"
          :label-of="describe"
        >
          <template #card="{ card, covered }">
            <PlayingCard :class="{ wild: wild(+card, s.level), covered }" :card="code(+card)" :label="describe(card)" />
            <span v-if="rank(+card) > 12" aria-hidden="true" class="king" :class="{ red: red(+card) }"
              ><b>{{ face(+card)[0] }}</b
              ><b>王</b></span
            >
          </template>
        </CardFan>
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
.partner .nameplate span {
  color: var(--paint-green);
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
  top: 39%;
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
.mini .king {
  font-size: calc(var(--laid) * 0.32);
}
.mini :deep(.corner b) {
  font-size: 32cqw;
}
.mini :deep(.corner svg) {
  width: 23cqw;
  height: 23cqw;
}
.mini :deep(.turned) {
  display: none;
}
.latest .playing-card {
  border-color: var(--accent);
  box-shadow: 0 2px 0 var(--accent-dark);
}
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
  width: 32%;
  gap: 10px;
  color: var(--on-wood);
  font-size: 14px;
}
.count,
.clear {
  white-space: nowrap;
  font-weight: 700;
}
.clear {
  color: var(--text-h);
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  padding: 5px 9px;
  pointer-events: auto;
}
.warning {
  font-weight: 700;
}
.choices {
  width: 35%;
  justify-content: flex-end;
  gap: 9px;
  pointer-events: auto;
}
.choices .act {
  flex: 1;
  min-width: 0;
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
.guandan :deep(.joker),
.covered :deep(.court),
.covered :deep(.center),
.covered :deep(.turned) {
  display: none;
}
.king {
  position: absolute;
  left: 6%;
  top: 5%;
  display: flex;
  flex-direction: column;
  color: var(--ink);
  font-size: clamp(12px, 2.1cqw, 22px);
  line-height: 1.12;
  pointer-events: none;
}
.king.red {
  color: #cf3f22;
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
  .count,
  .choices .act svg {
    display: none;
  }
}
@container (max-width:549px) {
  .layout {
    padding: 6px 8px;
  }
  .levels {
    left: 4%;
    top: 14px;
  }
  .level {
    flex-direction: column;
  }
  .meta {
    flex-direction: column;
    right: 4%;
    top: 14px;
  }
  .meta b {
    padding: 3px 5px;
  }
  .seat.east,
  .seat.west {
    top: 40%;
  }
  .seat.west {
    left: 3%;
  }
  .seat.east {
    right: 3%;
  }
  .play.west,
  .play.east {
    top: 38%;
    height: 24%;
    width: 26%;
  }
  .play.west {
    left: 22%;
  }
  .play.east {
    right: 22%;
  }
  .play.north,
  .play.self {
    width: 55%;
    left: 22.5%;
    height: 22%;
  }
  .trail {
    --laid: clamp(31px, 10cqw, 42px);
  }
  .east .trail,
  .west .trail {
    --laid: clamp(27px, 8.65cqw, 42px);
  }
  .trail.long {
    --laid: clamp(25px, 7.5cqw, 35px);
  }

  .round-actions {
    bottom: 13px;
    left: 4%;
    width: 92%;
  }
  .turn-line {
    width: 33%;
    gap: 3px;
    flex-direction: column;
    align-items: flex-start;
    font-size: 12px;
  }
  .count {
    display: none;
  }
  .clear {
    font-size: 12px;
    padding: 3px 9px;
  }
  .choices {
    width: 66%;
    gap: 6px;
  }
  .choices .act {
    min-height: 38px;
    padding: 0 3px;
    gap: 2px;
    font-size: 14px;
  }
  .choices .act svg {
    display: none;
  }
  .play.self {
    bottom: 56px;
    height: 21%;
  }

  .play.north {
    top: 19%;
    height: 19%;
  }
}
@container (max-width:549px) and (max-height:550px) {
  .play.north {
    top: 21%;
    height: 17%;
  }
  .play.self {
    bottom: 56px;
    height: 17%;
  }
  .trail,
  .east .trail,
  .west .trail {
    --laid: 28px;
  }
  .trail.long {
    --laid: 24px;
  }
  .seat.east,
  .seat.west {
    top: 38%;
  }
}
@container (max-height:430px) {
  .layout {
    padding: 4px 8px;
  }
  .seat.north {
    top: 6px;
    width: 121px;
  }
  .seat {
    padding: 2px 5px;
    gap: 3px;
    border-radius: 10px;
  }
  .portrait {
    width: 29px;
    height: 29px;
  }
  .seat.east,
  .seat.west {
    top: 37%;
    padding: 2px 4px;
    min-width: 60px;
    gap: 1px;
  }
  .nameplate b {
    max-width: 49px;
  }
  .nameplate,
  .nameplate span {
    font-size: 11px;
    line-height: 1.08;
  }
  .levels,
  .meta {
    top: 10px;
    font-size: 12px;
  }
  .level b {
    min-width: 22px;
    font-size: 16px;
  }
  .trail {
    --laid: clamp(24px, 10.4cqh, 42px);
  }
  .play.west .trail,
  .play.east .trail {
    --laid: clamp(32px, min(14cqh, 6.4cqw), 46px);
  }
  .play.north .long,
  .play.self .long {
    --laid: clamp(18px, 7.5cqh, 30px);
  }
  .passed {
    padding: 2px 10px;
    font-size: 13px;
  }

  .round-actions {
    bottom: 10px;
  }
  .turn-line {
    font-size: 12px;
    gap: 6px;
  }
  .clear {
    padding: 4px 6px;
  }
  .choices {
    gap: 6px;
  }
  .choices .act {
    min-height: 34px;
    font-size: 14px;
    gap: 2px;
  }
  .seat.east,
  .seat.west {
    top: 27%;
  }
  .play.east,
  .play.west {
    top: 24%;
    height: 45%;
  }
  .play.north {
    top: 46px;
    height: calc(50% - 30px);
  }
  .play.self {
    bottom: 8px;
    height: calc(50% - 27px);
  }
  .hand :deep(.card-fan) {
    padding: 14px 0 3px;
  }
  .hand :deep(.held.on) {
    transform: translateY(-11px);
  }
}
</style>
