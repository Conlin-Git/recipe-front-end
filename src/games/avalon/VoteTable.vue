<script setup lang="ts">
/** 完整的历史投票矩阵：行是玩家，列是每次组队。名字列固定，横向滚动看更早的。全部是公开信息。 */
import { Check, Crown, Minus, X } from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref } from 'vue'
import type { Seat } from '../core/types'
import { needOf } from './data'
import { type AvalonState, playersOf } from './rules'

const props = defineProps<{ state: AvalonState; me: Seat | null; name: (seat: Seat) => string }>()
interface Column { key: string; round: number; nth: number; leader: Seat; team: Seat[]; votes: boolean[] | null; yes: number; passed: boolean; fails: number | null; ok: boolean; first: boolean }
const columns = computed<Column[]>(() => {
  const s = props.state, n = playersOf(s)
  const list = s.log.map((p): Column => ({ ...p, key: `${p.round}-${p.nth}`, yes: p.votes.filter(Boolean).length, ok: p.fails !== null && p.fails < needOf(n, p.round), first: p.nth === 0 }))
  // 正在表决的这一次也列出来，票还没翻开
  if (s.phase === 'vote') list.push({ key: 'now', round: s.round, nth: s.rejects, leader: s.leader, team: s.team, votes: null, yes: 0, passed: false, fails: null, ok: false, first: s.rejects === 0 })
  return list
})
const rounds = computed(() => { const out: Array<{ round: number; span: number }> = []; for (const c of columns.value) { const last = out.at(-1); if (last?.round === c.round) last.span++; else out.push({ round: c.round, span: 1 }) } return out })
const cellText = (c: Column, seat: Seat) => `${c.votes ? (c.votes[seat] ? '同意' : '反对') : '还没翻开'}${c.team.includes(seat) ? '，在队伍里' : ''}${c.leader === seat ? '，队长' : ''}`
const box = ref<HTMLElement | null>(null)
// 最近的在右边，打开时先看最近的
onMounted(() => nextTick(() => { if (box.value) box.value.scrollLeft = box.value.scrollWidth }))
</script>

<template>
  <div class="vote-table">
    <p v-if="!columns.length" class="none">还没有组过队。每次表决翻开后，这里会记下谁当队长、谁在队里、每个人投了什么。</p>
    <template v-else>
      <div ref="box" class="scroll" tabindex="0" role="region" aria-label="投票记录，可以左右滚动">
        <table>
          <thead>
            <tr><th scope="col" rowspan="2" class="name">玩家</th><th v-for="r in rounds" :key="r.round" scope="colgroup" :colspan="r.span" class="first">第 {{ r.round + 1 }} 轮</th></tr>
            <tr><th v-for="c in columns" :key="c.key" scope="col" :class="{ first: c.first }" class="num">{{ c.nth + 1 }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="(who, seat) in state.names" :key="seat" :class="{ self: seat === me }">
              <th scope="row" class="name"><i class="num">{{ seat + 1 }}</i><span>{{ name(seat) || who }}</span></th>
              <td v-for="c in columns" :key="c.key" :class="{ first: c.first, team: c.team.includes(seat) }" :aria-label="cellText(c, seat)" :title="cellText(c, seat)">
                <span class="mark" :class="c.votes ? (c.votes[seat] ? 'yes' : 'no') : 'wait'"><Check v-if="c.votes?.[seat]" :size="15" :stroke-width="3" /><X v-else-if="c.votes" :size="15" :stroke-width="3" /><Minus v-else :size="14" /></span><Crown v-if="c.leader === seat" class="crown" :size="13" />
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr><th scope="row" class="name">表决</th><td v-for="c in columns" :key="c.key" :class="{ first: c.first }"><template v-if="c.votes"><b :class="c.passed ? 'yes' : 'no'">{{ c.passed ? '通过' : '否决' }}</b><small class="num">{{ c.yes }}:{{ c.votes.length - c.yes }}</small></template><small v-else>表决中</small></td></tr>
            <tr><th scope="row" class="name">任务</th><td v-for="c in columns" :key="c.key" :class="{ first: c.first }"><template v-if="c.fails !== null"><b :class="c.ok ? 'won' : 'lost'">{{ c.ok ? '成功' : '失败' }}</b><small class="num">{{ c.fails ? `${c.fails} 败` : '0 败' }}</small></template><small v-else>{{ c.passed ? '进行中' : '' }}</small></td></tr>
          </tfoot>
        </table>
      </div>
      <p class="key"><span><Crown class="crown" :size="13" />队长</span><span><i class="swatch" />在队伍里</span><span><i class="mark yes"><Check :size="12" :stroke-width="3" /></i>同意</span><span><i class="mark no"><X :size="12" :stroke-width="3" /></i>反对</span></p>
      <p v-if="state.lady?.looks.length" class="looks"><span v-for="l in state.lady.looks" :key="l.after">第 {{ l.after }} 次任务后，{{ name(l.by) }}用湖中仙女查了{{ name(l.seat) }}</span></p>
    </template>
  </div>
</template>

<style scoped>
.vote-table { display: grid; gap: 14px; min-width: 0; }
.none { font-size: 14.5px; line-height: 1.7; }
.scroll { max-height: min(100dvh - 236px, 600px); overflow: auto; border: 1.5px solid var(--border); border-radius: 14px; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
table { border-collapse: separate; border-spacing: 0; font-size: 13px; }
/* 人多时上下也要滚：表头和结果两行始终留在视野里 */
thead { position: sticky; z-index: 3; top: 0; } tfoot { position: sticky; z-index: 3; bottom: 0; } tfoot tr:first-child > * { border-top: 1px solid var(--border-strong); }
th, td { height: 36px; padding: 0 5px; border-bottom: 1px solid var(--border); background: var(--surface); color: var(--text-h); text-align: center; white-space: nowrap; }
thead th { height: 28px; background: var(--surface-2); color: var(--text); font-size: 12px; font-weight: 600; }
td { position: relative; min-width: 50px; }
.first { border-left: 1px solid var(--border-strong); }
/* 名字列固定在左边 */
.name { position: sticky; z-index: 2; left: 0; min-width: 92px; max-width: 128px; padding: 0 10px; border-right: 1px solid var(--border-strong); text-align: left; }
tbody .name { font-weight: 600; } tbody .name i { display: inline-block; min-width: 17px; margin-right: 4px; color: var(--text-faint); font-style: normal; font-weight: 500; } tbody .name span { display: inline-block; max-width: 84px; overflow: hidden; vertical-align: middle; text-overflow: ellipsis; }
.self .name { background: color-mix(in srgb, var(--accent) 10%, var(--surface)); }
td.team { background: color-mix(in srgb, var(--brass) 24%, var(--surface)); }
.mark { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; color: var(--ivory); vertical-align: middle; } .mark.yes { background: #2d7353; } .mark.no { background: #c23f22; } .mark.wait { background: var(--surface-3); color: var(--text); }
td .crown { position: absolute; top: 3px; right: 3px; } .crown { color: #8f5c0d; fill: #ecb94f; }
tfoot td, tfoot th { background: var(--surface-2); } tfoot tr:last-child > * { border-bottom: 0; } tfoot b { display: block; font-size: 12px; line-height: 16px; } tfoot small { color: var(--text); font-size: 11px; line-height: 14px; } tfoot .name { color: var(--text); font-size: 12px; font-weight: 600; }
b.yes { color: var(--emerald); } b.no, b.lost { color: var(--accent); } b.won { color: var(--sky); }
.key { display: flex; flex-wrap: wrap; gap: 8px 18px; font-size: 12.5px; } .key span { display: inline-flex; align-items: center; gap: 6px; } .key .mark { width: 18px; height: 18px; } .swatch { width: 18px; height: 18px; border-radius: 5px; background: color-mix(in srgb, var(--brass) 34%, var(--surface)); }
.looks { display: grid; gap: 4px; font-size: 13px; line-height: 1.5; }
/* 手机横屏：高度留给玩家行，结果跟着往下滚 */
@media (max-height: 480px) { .vote-table { gap: 8px; } .scroll { max-height: calc(100dvh - 142px); } th, td { height: 32px; } thead th { height: 22px; } tfoot { position: static; } .mark { width: 22px; height: 22px; } }
</style>
