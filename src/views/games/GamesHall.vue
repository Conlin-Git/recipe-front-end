<script lang="ts">
import type { DeckCategory } from '../../games/deck'
/** 从一局里出来还停在原来那张牌上 */
const memory = { category: 'all' as DeckCategory, id: '' }
</script>

<script setup lang="ts">
/** 开桌：分类、房间码、TCG 扇形牌堆，一屏放完。正在进行的房间收在「在玩」里，亲友总榜收在「总榜」里。 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getBoardOverview, listRooms, type Champion, type RoomPreview } from '../../api/rooms'
import BaseDialog from '../../components/common/BaseDialog.vue'
import FanDeckSelector from '../../components/games/FanDeckSelector.vue'
import FriendBoard from '../../components/games/FriendBoard.vue'
import GameArt from '../../components/games/GameArt.vue'
import GameLeaderboard from '../../components/games/GameLeaderboard.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import HandIcon from '../../components/ui/HandIcon.vue'
import '../../components/ui/handIconsMore'
import { toast } from '../../composables/useToast'
import { takeOff } from '../../design-system/coverFlight'
import { play } from '../../design-system/sound'
import { boardValue } from '../../games/boards'
import { gameById, type GameMeta } from '../../games/catalog'
import { loadGame } from '../../games/core/registry'
import { DECK_CATEGORIES, deckOf, type DeckCard } from '../../games/deck'
import { brokenGames, prefetch } from '../../router/prefetch'
import { useUiStore } from '../../stores/ui'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const category = ref<DeckCategory>(memory.category)
const cards = computed(() => deckOf(category.value))
const picked = typeof route.query.pick === 'string' ? route.query.pick : memory.id
const at = ref(Math.max(0, cards.value.findIndex((c) => c.id === picked)))
function pick(next: DeckCategory) {
  if (next === category.value) return
  play('wood')
  category.value = next
  at.value = 0
}
watch([category, at], () => { memory.category = category.value; memory.id = cards.value[at.value]?.id ?? '' })

const rooms = ref<RoomPreview[]>([])
const champions = ref<Record<string, Champion>>({})
/** 有人在玩就写人数，否则写全站冠军 */
const seals = computed(() => {
  const live: Record<string, number> = {}
  for (const r of rooms.value) live[r.kind] = (live[r.kind] ?? 0) + r.seated
  return {
    ...Object.fromEntries(Object.entries(champions.value).map(([id, c]) => [id, { icon: 'crown' as const, text: `${boardValue(c.score, c.unit)} · ${c.name}` }])),
    ...Object.fromEntries(Object.entries(live).map(([id, n]) => [id, { icon: 'flame' as const, text: `${n} 人热玩中` }])),
  }
})
// 慢请求完成后再排下一次。切到后台或离开大厅时，让在途回包也一并失效。
let timer: ReturnType<typeof setTimeout> | undefined, generation = 0
function stopRefresh() { clearTimeout(timer); generation++ }
async function refresh() {
  stopRefresh()
  if (document.hidden) return
  const own = generation
  try {
    const next = await listRooms()
    if (own === generation) rooms.value = next
  } catch { /* 保留上一次列表，不影响开局 */ }
  if (own === generation) timer = setTimeout(refresh, 12_000)
}
onMounted(() => {
  getBoardOverview().then((data) => { champions.value = data }, () => {})
  document.addEventListener('visibilitychange', refresh)
  void refresh()
})
onBeforeUnmount(() => { stopRefresh(); document.removeEventListener('visibilitychange', refresh) })

const code = ref('')
function join() {
  const value = code.value.trim().toUpperCase()
  if (value.length !== 6) { play('wood'); toast.error('请输入 6 位房间码', { silent: true }); return }
  play('win')
  const room = rooms.value.find((r) => r.code === value)
  // 房间码里不含游戏类型，交给对局页去查
  void router.push(`/games/${room?.kind ?? 'gomoku'}?room=${value}`)
}
/** 停在一张牌上就先把这一局的代码下载好（多数二三十 KB），点开时封面有地方落；断网、省流量或网很慢时，等按下再说 */
const warmed = new Map<string, Promise<unknown>>()
function warm({ id, meta }: DeckCard) {
  if (brokenGames.has(id)) return // 没下成过的，点开时会换新页面重来
  let job = warmed.get(id)
  if (!job && meta) {
    warmed.set(id, (job = loadGame(meta.id).then((m) => m.view())))
    job.catch(() => { warmed.delete(id); brokenGames.add(meta.id) })
  }
  return job
}
const warmNow = () => { const card = cards.value[at.value]; if (card) { void warm(card); void prefetch(card.to) } }
const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
let settle: ReturnType<typeof setTimeout> | undefined
const thrifty = () => !navigator.onLine || !!net?.saveData || /2g/.test(net?.effectiveType ?? '')
/** iPhone 不告诉网页是不是在用流量：手机上来回翻牌，最多替他先下三款 */
const touch = matchMedia('(pointer: coarse)').matches
let dwelt = 0
watch([cards, at], () => { clearTimeout(settle); settle = setTimeout(() => { if (!document.hidden && !thrifty() && (!touch || ++dwelt <= 3)) warmNow() }, 600) }, { immediate: true })
const pressed = () => { if (!thrifty()) warmNow() }
onBeforeUnmount(() => clearTimeout(settle))
function launch(card: DeckCard) {
  // 小玩具没有开局页；打字练习的开局设置收在「联机」那一页里，进去时看不到封面
  const loaded = card.id === 'typing' ? undefined : warm(card)
  if (loaded) takeOff(card.id, loaded)
  void router.push(card.to)
}
const board = ref<GameMeta | null>(null)
const boardOpen = ref(false)
function openBoard(card: DeckCard) { board.value = card.meta ?? null; boardOpen.value = true }
const friends = ref(false)
const lobby = ref(false)
const STATUS = (r: RoomPreview) => (r.status === 'waiting' ? `${r.seated}/${r.capacity} 等人` : r.status === 'playing' ? '对局中，可观战' : '刚结束')
</script>

<template>
  <div class="hub-page hall">
    <h1 class="sr-only">开桌</h1>
    <div class="top">
      <div class="cats" role="tablist" aria-label="游戏分类">
        <button type="button" class="find" aria-label="找游戏" title="找游戏" @click="ui.commandOpen = true"><HandIcon name="search" :size="17" /></button>
        <button v-for="c in DECK_CATEGORIES" :key="c.value" type="button" role="tab" data-silent :aria-selected="category === c.value" @click="pick(c.value)">{{ c.label }}</button>
      </div>
      <div class="quick">
        <form class="code" @submit.prevent="join"><span aria-hidden="true">#</span><input v-model="code" maxlength="6" placeholder="输入 6 位房间码加入" aria-label="房间码" autocapitalize="characters" autocomplete="off" spellcheck="false" /><button type="submit" class="mini-btn accent" data-silent>加入</button></form>
        <button v-if="rooms.length" type="button" class="mini-btn live" @click="lobby = true"><i class="pulse" />{{ rooms.length }} 桌</button>
        <button type="button" class="mini-btn" @click="friends = true"><HandIcon name="trophy" :size="16" />总榜</button>
      </div>
    </div>
    <FanDeckSelector v-model="at" :cards="cards" :seals="seals" @pointerdown.passive="pressed" @launch="launch" @board="openBoard" />

    <GameLeaderboard v-if="board" :key="board.id" v-model:open="boardOpen" :meta="board" />
    <BaseDialog :open="friends" icon="trophy" title="全站亲友战绩总榜" wide @close="friends = false"><FriendBoard bare /></BaseDialog>
    <BaseDialog :open="lobby" icon="cards" title="正在进行的桌子" @close="lobby = false">
      <ul v-if="rooms.length" class="rooms"><li v-for="r in rooms" :key="r.code"><button type="button" class="card pressable" @pointerdown="prefetch(`/games/${r.kind}`)" @click="router.push(`/games/${r.kind}?room=${r.code}`)"><GameArt v-if="gameById(r.kind)" :kind="gameById(r.kind)!.id" /><span><b>{{ gameById(r.kind)?.name ?? r.title }}</b><small>{{ r.host }} 的房间 · <span class="num">{{ r.code }}</span></small></span><em :class="r.status">{{ STATUS(r) }}</em></button></li></ul>
      <EmptyState v-else mood="sleepy" title="大家都散场了" description="挑一张牌，自己开一桌吧。" />
    </BaseDialog>
  </div>
</template>

<style scoped>
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.top { flex: none; display: flex; flex-direction: column; gap: 8px; }
.cats { display: flex; gap: 6px; margin-inline: -15px; padding: 2px 15px 4px; overflow-x: auto; scrollbar-width: none; } .cats::-webkit-scrollbar { display: none; }
.cats button { flex: none; min-height: 30px; padding: 0 12px; border: 1.5px solid var(--border); border-radius: 99px; background: var(--surface); color: var(--text); font-size: 12px; font-weight: 650; line-height: 1.2; white-space: nowrap; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .2s var(--ease-spring), box-shadow .14s, background-color .2s, color .2s; } .cats button:active, .cats [aria-selected='true'] { transform: translateY(1.5px); box-shadow: 0 0 0 var(--edge-3d); } .cats [aria-selected='true'] { border-color: var(--text-h); background: var(--text-h); color: var(--surface); } .cats .find { padding: 0 10px; }
.quick { display: flex; align-items: center; gap: 7px; }
.code { flex: 1; display: flex; align-items: center; gap: 6px; min-width: 0; padding: 3px 4px 5px 11px; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface); } .code:focus-within { border-color: var(--accent); } .code > span { color: var(--accent); font: 800 13px/1 var(--mono); }
.code input { flex: 1; min-width: 0; height: 30px; padding: 0; border: 0; outline: 0; background: none; color: var(--text-h); font: 700 16px/1 var(--mono); letter-spacing: .08em; text-transform: uppercase; } .code input::placeholder { font: 400 12px var(--sans); letter-spacing: 0; text-transform: none; color: var(--text-faint); }
.quick > .mini-btn { min-height: 36px; } .live { border-image-source: none; border-color: color-mix(in srgb, var(--pine) 40%, transparent); background: var(--pine-soft); color: var(--pine); }
.rooms { display: grid; gap: 10px; margin: 0; padding: 0 0 3px; list-style: none; } .rooms button { display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px 13px 9px 9px; text-align: left; } .rooms :deep(.art) { flex: none; width: 74px; } .rooms span:not(.num) { flex: 1; min-width: 0; } .rooms b { display: block; color: var(--text-h); font-size: 14.5px; } .rooms small { font-size: 12px; } .rooms em { flex: none; color: var(--text); font-size: 12px; font-style: normal; font-weight: 600; } .rooms .waiting { color: var(--pine); }
@media (min-width: 768px) { .cats { margin-inline: -20px; padding-inline: 20px; } }
@media (min-width: 1024px) { .top { flex-direction: row; align-items: center; justify-content: space-between; gap: 16px; } .cats { min-width: 0; margin: 0; padding: 2px 0 4px; } .cats button { font-size: 12.5px; min-height: 32px; padding: 0 13px; } .quick { flex: none; width: 340px; } }
@media (max-height: 520px) { .hall { min-height: 460px; } }
</style>
