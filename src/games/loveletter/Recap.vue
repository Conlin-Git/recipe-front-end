<script setup lang="ts">
/** 一局的结果：谁得了徽章、为什么、每个人最后手里是什么。局间等真人确认，多人时带倒计时。 */
import { Check, Heart, Minimize2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { nameOfCard } from './data'
import MiniCard from './MiniCard.vue'
import { alive, type LoveState } from './rules'

const props = defineProps<{ s: LoveState; nameOf: (seat: number) => string; canGo: boolean; clock: () => number; waiting: string }>()
const emit = defineEmits<{ go: []; fold: [] }>()
const r = computed(() => props.s.recap!)
const over = computed(() => props.s.phase === 'over')
const names = computed(() => r.value.winners.map(props.nameOf).join('、'))
const why = computed(() => {
  const { how, winners, hands, sums } = r.value, seat = winners[0]!, card = hands[seat]
  if (how === 'last') return '其他人都出局了'
  const held = card ? `${nameOfCard(card)}（${card} 点）` : ''
  if (how === 'high') return `牌堆摸空，${held}点数最大`
  if (how === 'sum') return `都是${held}，弃牌点数和 ${sums[seat]} 更大`
  return `都是${held}，弃牌点数和也相同，各得一枚`
})
/** 赢家在前，其次存活的，再按亮出的点数 */
const rows = computed(() => {
  const live = alive(props.s)
  return props.s.players.map((p, seat) => ({ seat, p, win: r.value.winners.includes(seat), live: live.includes(seat), card: r.value.hands[seat] ?? null }))
    .sort((a, b) => Number(b.win) - Number(a.win) || Number(b.live) - Number(a.live) || (b.card ?? 0) - (a.card ?? 0))
})
const lastCard = (seat: number) => props.s.players[seat]!.pile.at(-1)?.card ?? null

const left = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
const tick = () => { left.value = props.s.restUntil ? Math.max(0, Math.ceil((props.s.restUntil - props.clock()) / 1000)) : 0 }
onMounted(() => { tick(); timer = setInterval(tick, 500) })
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="cover">
    <section class="recap" aria-live="polite">
      <header>
        <span class="seal"><Heart :size="22" fill="currentColor" /></span>
        <div><h3>{{ names }}{{ over ? '集齐徽章，赢得整场' : r.winners.length > 1 ? '各得一枚徽章' : '得一枚徽章' }}</h3><p>第 {{ s.round }} 局 · {{ why }}</p></div>
        <button type="button" class="fold" aria-label="收起，看牌桌" data-tip="收起，看看牌桌" @click="emit('fold')"><Minimize2 :size="17" /></button>
      </header>
      <ul>
        <li v-for="row in rows" :key="row.seat" :class="{ win: row.win, gone: !row.live }">
          <MiniCard v-if="row.card ?? (row.live ? null : lastCard(row.seat))" class="last" :card="(row.card ?? lastCard(row.seat))!" /><span v-else class="last unseen" data-tip="没有比牌，不用亮出手牌">未亮</span>
          <span class="name"><b>{{ nameOf(row.seat) }}</b><small>{{ row.live ? r.how === 'last' ? '存活' : `弃牌和 ${r.sums[row.seat]}` : '出局' }}</small></span>
          <span class="badges" :aria-label="`${s.badges[row.seat]} 枚徽章，目标 ${s.goal} 枚`"><Heart v-for="i in s.goal" :key="i" :size="s.goal > 5 ? 12 : 15" :class="{ got: i <= s.badges[row.seat]!, fresh: row.win && i === s.badges[row.seat] }" /></span>
        </li>
      </ul>
      <footer v-if="!over">
        <UiButton v-if="canGo" variant="primary" @click="emit('go')"><Check :size="17" />下一局</UiButton>
        <p v-else>{{ waiting }}</p>
        <small v-if="left" class="num">{{ left }} 秒后自动开始</small>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.cover { position: absolute; z-index: 18; inset: 0; display: grid; place-items: center; padding: 10px; background: color-mix(in srgb, var(--canvas) 52%, transparent); }
.recap { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 10px; width: min(430px, 100%); max-height: 100%; padding: 14px 16px; border: 1.5px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); }
@media (prefers-reduced-motion: no-preference) { .cover { animation: veil .2s backwards; } .recap { animation: arrive .36s var(--ease-spring) backwards; } .fresh { animation: beat .6s .35s var(--ease-spring) backwards; } }
@keyframes veil { from { opacity: 0; } }
@keyframes arrive { from { opacity: 0; transform: scale(.9) translateY(18px); } }
@keyframes beat { from { opacity: 0; transform: scale(3) rotate(-24deg); } }
header { display: flex; align-items: center; gap: 12px; } header > div { flex: 1; min-width: 0; }
.seal { flex: none; display: grid; place-items: center; width: 42px; height: 42px; border: 1.5px solid var(--ink); border-radius: 50%; background: var(--paint-red); color: #ffd9d0; box-shadow: inset 0 0 0 3px #a63218, 0 2px 0 #7d2311; }
h3 { font-size: 16.5px; line-height: 1.4; } header p { font-size: 13px; line-height: 1.5; }
.fold { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); } .fold:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
ul { display: grid; gap: 6px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
li { --mini: 34px; display: flex; align-items: center; gap: 10px; min-width: 0; padding: 4px 12px 4px 6px; border-radius: 12px; background: var(--surface-2); }
.win { background: var(--rose-bg); }
li .last { flex: none; width: 38px; } .unseen { display: grid; place-items: center; height: 38px; border: 1.5px dashed var(--border-strong); border-radius: 6px; color: var(--text); font-size: 11.5px; }
.gone .last { filter: saturate(.5); opacity: .7; }
.name { flex: 1; min-width: 0; line-height: 1.35; } .name b { display: block; overflow: hidden; color: var(--text-h); font-size: 14px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; } .name small { font-size: 11.5px; }
.badges { flex: none; display: flex; gap: 2px; color: var(--text-faint); } .badges .got { color: var(--rose); fill: currentColor; }
footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 14px; min-height: 44px; } footer p { color: var(--text-h); font-size: 14px; } footer small { font-size: 12.5px; }
/* 手机横屏：名单排两列 */
@container (min-width: 540px) and (max-height: 400px) { .recap { width: min(620px, 100%); padding: 8px 14px; gap: 6px; } ul { grid-template-columns: 1fr 1fr; } li { --mini: 29px; padding-block: 2px; } li .last { width: 34px; } .unseen { height: 33px; } .seal { width: 34px; height: 34px; } }
</style>
