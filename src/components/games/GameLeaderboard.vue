<script setup lang="ts">
/** 单款游戏的全站排行榜：card 是开局页上的前三名小卡，点开看完整榜单；不带 card 时只有弹窗，由外面控制开关。 */
import { ChevronRight } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { getLeaderboard, type BoardMode, type BoardRow, type Leaderboard } from '../../api/rooms'
import { boardValue } from '../../games/boards'
import type { GameMeta } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import BaseDialog from '../common/BaseDialog.vue'
import UserAvatar from '../common/UserAvatar.vue'
import EmptyState from '../ui/EmptyState.vue'
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'
import RollingNumber from '../ui/RollingNumber.vue'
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
const amount = (b: Leaderboard, row: BoardRow) => (b.metric === 'wins' ? row.wins : row.score)
/** 进度条以榜首为满格；比谁低的榜反过来算 */
const part = (b: Leaderboard, row: BoardRow) => { const top = amount(b, b.items[0]!), own = amount(b, row); return Math.max(0.04, Math.min(1, b.metric === 'low_score' ? (top + 1) / (own + 1) : own / Math.max(1, top))) }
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
  <button v-if="card && top" type="button" class="card pressable top" :aria-label="`${meta.name}全站排行榜`" @click="open = true">
    <span class="head"><HandIcon name="trophy" :size="18" />全站{{ top.modes.length > 1 ? MODES[top.mode] : '排行榜' }}<ChevronRight :size="16" /></span>
    <span v-for="r in top.items" :key="r.user_id" class="line"><i class="medal-wax" :class="`wax-${r.rank}`">{{ r.rank }}</i><b>{{ r.name }}</b><em class="num">{{ valueOf(top, r) }}</em></span>
    <span v-if="!top.items.length" class="none">还没有人上榜，来当第一个</span>
  </button>
  <BaseDialog :open="open" icon="trophy" :title="`《${meta.name}》全站榜`" @close="open = false">
    <div class="filters">
      <SegmentedControl :model-value="period" block label="时间范围" :options="[{ value: 'month', label: '本月榜' }, { value: 'all', label: '全部时间' }]" @update:model-value="pickPeriod" />
      <SegmentedControl v-if="board && board.modes.length > 1" :model-value="mode ?? board.mode" block small label="榜单" :options="board.modes.map((m) => ({ value: m, label: MODES[m] }))" @update:model-value="pickMode" />
    </div>
    <EmptyState v-if="failed" title="排行榜没有取到" mood="mend" :description="failed"><UiButton @click="load">重试</UiButton></EmptyState>
    <div v-else-if="!board" class="skeleton wait" />
    <template v-else>
      <EmptyState v-if="!board.items.length" mood="cheer" :title="period === 'month' ? '这个月还没有人上榜' : '还没有人上榜'" :description="board.mode === 'online' ? '和朋友联机打完一局，就会记在这里。' : '单机打完一局，就会记在这里。'" />
      <template v-else>
        <!-- 手账领奖台：第一名居中，2、3 分列两侧 -->
        <ol :key="`p-${board.mode}-${board.period}`" class="podium"><li v-for="r in board.items.slice(0, 3)" :key="r.user_id" :class="[`p${r.rank}`, { me: r.user_id === auth.user?.id }]"><i class="medal-wax" :class="`wax-${r.rank}`">{{ r.rank }}</i><UserAvatar role="user" :avatar-url="r.avatar" :size="r.rank === 1 ? 46 : 38" /><b>{{ r.name }}</b><em class="num"><RollingNumber :value="amount(board, r)" :duration="600" :format="(n) => boardValue(n, board!.unit)" /></em><small>{{ note(board, r) }}</small></li></ol>
        <ol v-if="board.items.length > 3" :key="`r-${board.mode}-${board.period}`" class="rows"><li v-for="(r, i) in board.items.slice(3)" :key="r.user_id" :class="{ me: r.user_id === auth.user?.id }" :style="{ '--ri': Math.min(i, 10), '--part': part(board, r) }"><i class="num">{{ r.rank }}</i><UserAvatar role="user" :avatar-url="r.avatar" :size="30" /><span class="who"><b>{{ r.name }}</b><small>{{ note(board, r) }}</small></span><u class="bar"><s /></u><em class="num">{{ valueOf(board, r) }}</em></li></ol>
        <p v-if="auth.isLoggedIn" class="mine">{{ mine }}</p>
      </template>
      <p v-if="board.mode === 'online' && board.modes.length > 1" class="rule">联机榜只算至少两位真人的局，对 AI 的成绩在单人榜。</p>
    </template>
  </BaseDialog>
</template>

<style scoped>
.top { display: grid; gap: 9px; width: 100%; max-width: 340px; padding: 13px 15px; text-align: left; font-size: 13.5px; }
@media (max-width: 760px) { .top { max-width: none; } }
.head { display: flex; align-items: center; gap: 6px; color: var(--text-h); font-weight: 800; } .head svg:last-child { margin-left: auto; color: var(--text-faint); }
.line { display: flex; align-items: center; gap: 10px; } .line .medal-wax { width: 24px; height: 24px; font-size: 11px; box-shadow: 0 1.5px 4px rgba(0, 0, 0, .2); } .none { font-size: 13px; }
.line b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
em { flex: none; color: var(--accent); font-style: normal; font-weight: 800; }
.filters { display: grid; gap: 8px; margin-bottom: 14px; }
.wait { height: 240px; border-radius: 16px; }
ol { margin: 0; padding: 0; list-style: none; }
.podium { display: grid; grid-template-columns: 1fr 1.15fr 1fr; align-items: end; gap: 8px; padding: 8px 0 6px; }
.podium li { position: relative; display: grid; justify-items: center; gap: 5px; min-width: 0; padding: 20px 6px 11px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface-2); text-align: center; box-shadow: 0 2.5px 0 var(--edge-3d); animation: rise .46s var(--ease-spring) backwards; }
.podium .medal-wax { position: absolute; top: -12px; width: 30px; height: 30px; }
.p2 { order: 1; animation-delay: 70ms !important; } .p1 { order: 2; padding: 24px 6px 18px !important; border-color: var(--brass) !important; background: linear-gradient(180deg, var(--brass-soft), var(--surface)) !important; } .p1 .medal-wax { top: -15px; width: 36px; height: 36px; font-size: 16px; } .p3 { order: 3; animation-delay: 140ms !important; }
.podium b { max-width: 100%; overflow: hidden; color: var(--text-h); font-size: 13px; font-weight: 750; text-overflow: ellipsis; white-space: nowrap; } .podium em { font-size: 14.5px; } .podium small { font-size: 10.5px; line-height: 1.35; } .podium .me { border-color: var(--sakura); }
@keyframes rise { from { opacity: 0; transform: translateY(22px) scale(.92); } }
.rows { display: grid; gap: 7px; max-height: min(34dvh, 300px); margin-top: 8px; padding-bottom: 2px; overflow: auto; }
.rows li { display: flex; align-items: center; gap: 10px; padding: 7px 12px 7px 9px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2); animation: rise .36s var(--ease-spring) backwards; animation-delay: calc(var(--ri) * 40ms + 160ms); } .rows .me { position: sticky; z-index: 1; bottom: 0; border-color: var(--sakura); background: linear-gradient(var(--sakura-soft), var(--sakura-soft)), var(--surface); }
.rows i { flex: none; width: 22px; color: var(--text-faint); font-size: 13px; font-style: normal; font-weight: 800; text-align: center; } .rows em { color: var(--text-h); font-size: 13.5px; }
.who { flex: 1; min-width: 0; } .who b { display: block; overflow: hidden; color: var(--text-h); font-size: 13.5px; font-weight: 700; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; } .who small { display: block; font-size: 11px; line-height: 1.35; }
.bar { flex: none; width: 64px; height: 7px; overflow: hidden; border-radius: 99px; background: var(--surface-3); } .bar s { display: block; height: 100%; border-radius: 99px; background: var(--pine); transform: scaleX(var(--part)); transform-origin: left; animation: grow .6s var(--ease-out) backwards .2s; } @keyframes grow { from { transform: scaleX(0); } }
.mine { margin-top: 13px; padding: 9px 13px; border-radius: 11px; background: var(--sakura-soft); color: var(--text-h); font-size: 13px; font-weight: 600; }
.rule { margin-top: 10px; font-size: 12px; }
</style>
