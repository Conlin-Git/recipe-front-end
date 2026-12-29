<script setup lang="ts">
/** 只读画面：观战看实时，复盘和收场后看双方最后的场地。 */
import { computed, onBeforeUnmount, onMounted, reactive } from 'vue'
import { vAnchor } from '../social/anchor'
import type { RoomConnection } from '../core/connection'
import type { GameSession } from '../core/types'
import { decodeBoard, emptyBoard } from './board'
import { clock, totalOf, type Action, type State } from './engine'
import Cabinet from './Cabinet.vue'
import MiniBoard from './MiniBoard.vue'
import Mino from './Mino.vue'
import { CHANNEL, readMessage, type Frame } from './net'

const props = defineProps<{ session: GameSession<State, Action>; conn: RoomConnection | null }>()
const frames = reactive<Record<string, Frame>>({})
const EMPTY = emptyBoard()
const FATE = { play: '对局中', dead: '顶满了', alive: '撑到最后', gone: '掉线', quit: '离开了' }

const panels = computed(() => props.session.players.map((p) => {
  const report = props.session.state.reports[p.seat] ?? null, fate = props.session.state.fate[p.seat] ?? 'play', live = props.session.mode === 'online' && fate === 'play' ? frames[p.id] : undefined
  return {
    ...p, fate, live, board: live?.board ?? (report ? decodeBoard(report.board) ?? EMPTY : EMPTY), dead: fate === 'dead' || !!live?.dead,
    score: live?.score ?? totalOf(report), lines: live?.lines ?? report?.lines ?? 0, sent: live?.sent ?? report?.sent ?? 0, combo: live?.combo ?? 0, ms: live?.ms ?? report?.ms ?? 0,
  }
}))
const hint = computed(() => {
  if (props.session.state.over?.unranked) return props.session.state.over.reason
  if (props.session.mode === 'replay') return props.session.state.over ? '终局画面' : '实时对战只记录开局和收场，过程不能逐步回放'
  if (props.session.result) return '这一局已经结束'
  if (props.session.mySeat !== null) return '你的成绩已交，正在等结算'
  return '' // 外壳在这里显示「你在观战」，不要叠在一起
})
onMounted(() => {
  const off = props.conn?.onRelay(CHANNEL, (data, from) => {
    const m = readMessage(data)
    if (m?.k === 'f' && m.g === props.session.state.seed && !(frames[from] && frames[from].at >= m.frame.at)) frames[from] = m.frame
  })
  onBeforeUnmount(() => off?.())
})
</script>

<template>
  <div class="tetris">
    <Cabinet />
    <p class="line">{{ hint }}</p>
    <div class="panels">
      <section v-for="p in panels" :key="p.seat" class="panel" :class="{ won: session.state.over?.winners.includes(p.seat) }">
        <header><b v-anchor.main="p.id">{{ p.name }}</b><small>{{ session.state.over?.unranked ? '待复核' : p.fate === 'play' && session.mode === 'online' && !p.live ? '正在等画面…' : FATE[p.fate] }}</small></header>
        <div class="screen">
          <MiniBoard class="field" :board="p.board" :piece="p.live && !p.dead ? p.live.piece : null" :incoming="p.live?.incoming ?? 0" :dead="p.dead" :label="`${p.name}的场地`" />
          <aside>
            <div v-if="p.live" class="queue"><small>暂存</small><Mino :type="p.live.hold" /><small>接下来</small><Mino v-for="(type, i) in p.live.next.slice(0, 3)" :key="i" :type="type" /></div>
            <dl><div><dt>分数</dt><dd class="num">{{ p.score }}</dd></div><div><dt>行数</dt><dd class="num">{{ p.lines }}</dd></div><div><dt>发送</dt><dd class="num">{{ p.sent }}</dd></div><div><dt>用时</dt><dd class="num">{{ clock(p.ms) }}</dd></div></dl>
            <p v-if="p.combo > 0" class="combo">连击 ×{{ p.combo }}</p>
          </aside>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.tetris { container: tetris / size; position: relative; isolation: isolate; display: flex; flex-direction: column; height: 100%; min-height: 0; padding: 8px 14px 12px; }
.line { flex: none; min-height: 32px; padding-bottom: 8px; font-size: 13px; text-align: center; }
.panels { flex: 1; display: flex; justify-content: center; gap: clamp(12px, 5cqw, 64px); min-height: 0; }
.panel { flex: 0 1 460px; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
header { flex: none; display: flex; align-items: baseline; justify-content: center; gap: 8px; padding-bottom: 6px; }
header b { overflow: hidden; color: var(--text-h); font-size: 15px; text-overflow: ellipsis; white-space: nowrap; } header small { flex: none; font-size: 12px; } .won header small { color: var(--success); font-weight: 650; }
.screen { flex: 1; display: flex; justify-content: center; gap: 14px; min-height: 0; }
.field { flex: 0 1 auto; width: min(100%, 54cqh); }
aside { flex: none; width: 74px; display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow: hidden; }
.queue { display: grid; gap: 6px; } .queue small { font-size: 11px; } .queue .mino { width: 52px; }
dl { display: grid; gap: 7px; margin: 0; } dt { font-size: 11px; line-height: 1.3; } dd { margin: 0; color: var(--text-h); font-size: 15px; font-weight: 700; line-height: 1.25; }
.combo { color: var(--warning); font-size: 13px; font-weight: 700; }
@container tetris (max-width: 560px) {
  .screen { flex-direction: column; gap: 8px; } .field { flex: 1 1 0; width: 100%; } .queue { display: none; }
  /* 数字放在场地上面：底部要留给外壳的「查看结果」 */
  aside { order: -1; width: 100%; } dl { grid-template-columns: repeat(2, 1fr); gap: 4px 10px; text-align: center; } .combo { text-align: center; }
}
@container tetris (max-height: 300px) { .queue, .line { display: none; } dl { gap: 2px; } }
</style>
