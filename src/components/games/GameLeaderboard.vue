<script setup lang="ts">
/** 单款游戏的全站排行榜：card 是开局页上的前三名小卡，点开看完整榜单；不带 card 时只有弹窗，由外面控制开关。 */
import { ChevronRight, Trophy } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { getLeaderboard, type BoardMode, type BoardRow, type Leaderboard } from '../../api/rooms'
import { boardValue } from '../../games/boards'
import type { GameMeta } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import BaseDialog from '../common/BaseDialog.vue'
import UserAvatar from '../common/UserAvatar.vue'
import EmptyState from '../ui/EmptyState.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{ meta: GameMeta; card?: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const auth = useAuthStore()
const MODES: Record<BoardMode, string> = { online: '联机榜', solo: '单人榜' }

const top = ref<Leaderboard | null>(null)
onMounted(async () => { if (props.card) try { top.value = await getLeaderboard(props.meta.id, { limit: 3 }) } catch { /* 取不到就不显示这张卡，不影响开局 */ } })

const mode = ref<BoardMode>()
const period = ref<'all' | 'month'>('all')
const board = ref<Leaderboard | null>(null)
const failed = ref('')
let version = 0
async function load() {
  const own = ++version
  failed.value = ''
  try {
    const data = await getLeaderboard(props.meta.id, { mode: mode.value, period: period.value, limit: 50 })
    if (own !== version) return
    board.value = data
    mode.value = data.mode
  } catch (e) { if (own === version) failed.value = e instanceof Error ? e.message : '排行榜没有取到' }
}
watch(open, (now) => { if (now) void load() }, { immediate: true })
function pickMode(value: BoardMode) { mode.value = value; void load() }
function pickPeriod(value: 'all' | 'month') { period.value = value; void load() }

const valueOf = (b: Leaderboard, row: { score: number; wins: number }) => boardValue(b.metric === 'wins' ? row.wins : row.score, b.unit)
const note = (b: Leaderboard, row: BoardRow) => (b.metric === 'wins' ? `${row.plays} 局 · 胜率 ${row.rate}%` : `${row.plays} 局${row.wins ? ` · 赢 ${row.wins} 局` : ''}`)
const mine = computed(() => {
  const b = board.value, me = b?.me
  if (!b) return ''
  if (!me) return b.metric === 'wins' ? '你还没有上榜，赢一局就会出现在这里' : '你还没有上榜，打完一局就会出现在这里'
  if (me.rank === 1) return `你是第一名，${valueOf(b, me)}`
  const near = me.gap_to_prev ? `距上一名差 ${boardValue(me.gap_to_prev, b.unit)}` : '和上一名成绩相同'
  return `你排第 ${me.rank}，${valueOf(b, me)}，${near}`
})
</script>

<template>
  <button v-if="card && top" type="button" class="card top press" :aria-label="`${meta.name}全站排行榜`" @click="open = true">
    <span class="head"><Trophy :size="15" />全站{{ top.modes.length > 1 ? MODES[top.mode] : '排行榜' }}<ChevronRight :size="16" /></span>
    <span v-for="r in top.items" :key="r.user_id" class="line"><i class="rank num" :class="`r${r.rank}`">{{ r.rank }}</i><UserAvatar role="user" :avatar-url="r.avatar" :size="24" /><b>{{ r.name }}</b><em class="num">{{ valueOf(top, r) }}</em></span>
    <span v-if="!top.items.length" class="none">还没有人上榜，来当第一个</span>
  </button>
  <BaseDialog :open="open" :title="`${meta.name} · 全站排行`" @close="open = false">
    <div class="filters">
      <SegmentedControl v-if="board && board.modes.length > 1" :model-value="mode ?? board.mode" small label="榜单" :options="board.modes.map((m) => ({ value: m, label: MODES[m] }))" @update:model-value="pickMode" />
      <SegmentedControl :model-value="period" small label="时间范围" :options="[{ value: 'all', label: '总榜' }, { value: 'month', label: '本月' }]" @update:model-value="pickPeriod" />
    </div>
    <EmptyState v-if="failed" title="排行榜没有取到" :description="failed"><UiButton @click="load">重试</UiButton></EmptyState>
    <div v-else-if="!board" class="skeleton wait" />
    <template v-else>
      <EmptyState v-if="!board.items.length" :icon="Trophy" :title="period === 'month' ? '这个月还没有人上榜' : '还没有人上榜'" :description="board.mode === 'online' ? '和朋友联机打完一局，就会记在这里。' : '单机打完一局，就会记在这里。'" />
      <template v-else>
        <ol><li v-for="r in board.items" :key="r.user_id" :class="{ me: r.user_id === auth.user?.id }"><i class="rank num" :class="`r${r.rank}`">{{ r.rank }}</i><UserAvatar role="user" :avatar-url="r.avatar" :size="34" /><span class="who"><b>{{ r.name }}</b><small>{{ note(board, r) }}</small></span><em class="num">{{ valueOf(board, r) }}</em></li></ol>
        <p v-if="auth.isLoggedIn" class="mine">{{ mine }}</p>
      </template>
      <p v-if="board.mode === 'online' && board.modes.length > 1" class="rule">联机榜只算至少两位真人的局，对 AI 的成绩在单人榜。</p>
    </template>
  </BaseDialog>
</template>

<style scoped>
.top { display: grid; gap: 10px; width: 100%; max-width: 340px; padding: 16px 18px; text-align: left; font-size: 14px; }
@media (max-width: 760px) { .top { max-width: none; } }
.top:hover { border-color: var(--border-strong); }
.head { display: flex; align-items: center; gap: 8px; color: var(--text-h); font-weight: 600; } .head svg:first-child { color: var(--amber); } .head svg:last-child { margin-left: auto; color: var(--text-faint); }
.line { display: flex; align-items: center; gap: 10px; } .none { font-size: 13px; }
.line b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.rank { flex: none; width: 24px; color: var(--text-faint); font-style: normal; font-weight: 700; text-align: center; } .line .rank { width: 14px; } .r1 { color: #d9940f; } .r2 { color: #8894a6; } .r3 { color: #b56d3c; }
em { flex: none; color: var(--text-h); font-style: normal; font-weight: 650; }
.filters { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
.wait { height: 220px; border-radius: 16px; }
ol { display: grid; gap: 6px; max-height: min(52dvh, 460px); margin: 0; padding: 0; overflow: auto; list-style: none; }
li { display: flex; align-items: center; gap: 12px; padding: 9px 14px 9px 8px; border-radius: 14px; background: var(--surface-2); }
li.me { background: var(--accent-bg); }
.who { flex: 1; min-width: 0; } .who b { display: block; overflow: hidden; color: var(--text-h); font-size: 14.5px; text-overflow: ellipsis; white-space: nowrap; } .who small { font-size: 12.5px; }
li em { font-size: 16px; }
.mine { margin-top: 14px; color: var(--text-h); font-size: 14px; }
.rule { margin-top: 10px; font-size: 12.5px; }
</style>
