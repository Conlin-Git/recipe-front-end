<script setup lang="ts">
/** 一个座位：头像与座位号、队长皇冠、在不在队伍里、投票牌、我知道的身份标记；终局时头像翻成身份画像。 */
import { Check, Crown, Shield, Swords, Waves, X } from 'lucide-vue-next'
import AssetImage from '../../components/games/AssetImage.vue'
import PlayerFace from '../../components/games/PlayerFace.vue'
import type { PlayerInfo, Seat } from '../core/types'
import { campOf, type Role, ROLES } from './data'
import RoleArt from './RoleArt.vue'

export interface SeatInfoView {
  seat: Seat
  name: string
  self: boolean
  leader: boolean
  /** 在当前队伍里 */
  team: boolean
  /** 正在被我选中：组队、用湖中仙女查、刺杀 */
  chosen: '' | 'team' | 'look' | 'stab'
  /** 湖中仙女在他手里 */
  lady: boolean
  can: boolean
  /** 投票牌：空位、盖着、翻开 */
  token: { state: 'none' | 'empty' | 'back' | 'yes' | 'no'; past: boolean }
  /** 任务牌：只在复盘全明牌时有正反 */
  card: '' | 'wait' | 'back' | 'ok' | 'fail'
  role: Role | null
  tag: { text: string; tone: 'good' | 'evil' | 'maybe' } | null
  status: string
  tip: string
  struck: boolean
  won: boolean
}
defineProps<{ info: SeatInfoView; player: PlayerInfo | undefined }>()
</script>

<template>
  <component
    :is="info.can ? 'button' : 'div'" class="seat-tile" :type="info.can ? 'button' : undefined" :aria-pressed="info.can ? !!info.chosen : undefined" :data-tip="info.can ? undefined : info.tip" :aria-label="info.tip.replace('|', '，')"
    :class="[info.role ? campOf(info.role) : '', { self: info.self, team: info.team, can: info.can, picked: info.chosen === 'team' || info.chosen === 'look', marked: info.chosen === 'stab', struck: info.struck, won: info.won }]"
  >
    <span class="face" data-face>
      <span class="turn" :class="{ over: info.role }">
        <PlayerFace :player="player" :size="40" />
        <span v-if="info.role" class="portrait" :style="{ borderColor: ROLES[info.role].tone }"><AssetImage :src="`avalon/${info.role}`"><template #fallback><RoleArt :role="info.role" /></template></AssetImage></span>
      </span>
      <i class="seat-no num">{{ info.seat + 1 }}</i>
      <span v-if="info.leader" class="crown" data-crown><Crown :size="15" /></span>
      <span v-if="info.lady" class="lady" data-lady><Waves :size="12" :stroke-width="3" /></span>
    </span>
    <span class="who"><b>{{ info.name }}</b><span class="line"><em v-if="info.tag" :class="info.tag.tone">{{ info.tag.text }}</em><small v-if="info.status">{{ info.status }}</small></span></span>
    <span class="marks">
      <span v-if="info.struck" class="blade"><Swords :size="15" /></span>
      <span v-if="info.team || info.chosen === 'team'" class="shield" :class="info.card"><Shield v-if="!info.card || info.card === 'wait'" :size="15" /><Check v-else-if="info.card === 'ok'" :size="14" /><X v-else-if="info.card === 'fail'" :size="14" /></span>
      <span v-if="info.token.state !== 'none'" class="token" :class="{ up: info.token.state === 'yes' || info.token.state === 'no', past: info.token.past, empty: info.token.state === 'empty' }"><i class="cover" /><i class="side" :class="info.token.state"><Check v-if="info.token.state === 'yes'" :size="16" :stroke-width="3" /><X v-else-if="info.token.state === 'no'" :size="16" :stroke-width="3" /></i></span>
    </span>
  </component>
</template>

<style scoped>
.seat-tile { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0 8px; width: 100%; height: 100%; min-height: 42px; padding: 2px 8px 2px 7px; border: 1.5px solid var(--border); border-radius: 13px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); text-align: left; transition: border-color .2s, box-shadow .2s, background-color .2s, transform .28s var(--ease-spring); }
/* 自己的座位用中性的深一档纸色：朱砂留给坏人阵营 */
.self { border-color: var(--border-strong); background: var(--surface-2); }
.team, .picked { border-color: var(--brass); background: color-mix(in srgb, var(--brass) 13%, var(--surface)); }
/* 可点的座位也用黄铜，不用朱砂，免得看成坏人 */
.can { border-color: color-mix(in srgb, var(--brass) 60%, transparent); cursor: pointer; } .can.picked { border-color: var(--brass); box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--brass) 45%, transparent); }
.can.marked { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, var(--surface)); box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--accent) 45%, transparent); }
.can:active { transform: scale(.97); } @media (hover: hover) { .can:hover { border-color: var(--brass); } .can.picked:hover { border-color: var(--brass); } }
/* 队伍的金边优先，身份颜色让位 */
.good:not(.team) { border-color: color-mix(in srgb, var(--sky) 60%, transparent); } .evil:not(.team) { border-color: color-mix(in srgb, var(--accent) 60%, transparent); }
.won.good { background: color-mix(in srgb, var(--sky) 12%, var(--surface)); } .won.evil { background: color-mix(in srgb, var(--accent) 12%, var(--surface)); }
.struck { box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--accent) 50%, transparent); }

.face { position: relative; width: var(--face, 34px); height: var(--face, 34px); perspective: 300px; }
.turn { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .6s var(--ease-out); } .turn.over { transform: rotateY(180deg); }
.turn :deep(.avatar) { position: absolute; inset: 0; width: 100% !important; height: 100% !important; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.portrait { position: absolute; inset: -2px; overflow: hidden; border: 2.5px solid; border-radius: 32%; transform: rotateY(180deg); backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.portrait :deep(.role-art), .portrait :deep(.asset) { position: absolute; left: -14%; top: -22%; width: 128%; height: auto; max-width: none; }
.seat-no { position: absolute; z-index: 1; right: -5px; bottom: -4px; display: grid; place-items: center; min-width: 18px; height: 18px; padding: 0 3px; border: 1.5px solid var(--surface); border-radius: 9px; background: var(--text-h); color: var(--surface); font-size: 11px; font-style: normal; font-weight: 700; line-height: 1; }
.crown { position: absolute; z-index: 1; top: -8px; left: -6px; display: grid; place-items: center; width: 21px; height: 21px; border-radius: 50%; border: 1.3px solid var(--ink); background: #ecb94f; color: #4a3206; box-shadow: 0 1.5px 0 #8f5c0d; }
/* 湖中仙女：水青色，不用晴空和朱砂，免得看成阵营 */
.lady { position: absolute; z-index: 1; top: -7px; right: -7px; display: grid; place-items: center; width: 20px; height: 20px; border: 1.3px solid var(--ink); border-radius: 50%; background: #4a9a94; color: var(--ivory); box-shadow: 0 1.5px 0 #2b625d; animation: pin .36s var(--ease-spring) backwards; }
.who { display: grid; min-width: 0; } .who b { overflow: hidden; font-size: 13.5px; font-weight: 600; line-height: 19px; text-overflow: ellipsis; white-space: nowrap; }
.line { display: flex; align-items: center; gap: 5px; min-width: 0; height: 17px; } .line small { overflow: hidden; color: var(--text); font-size: 11.5px; line-height: 17px; text-overflow: ellipsis; white-space: nowrap; }
em { flex: none; padding: 0 6px; border-radius: 6px; font-size: 11.5px; font-style: normal; font-weight: 650; line-height: 17px; white-space: nowrap; } em.good { background: var(--sky-bg); color: var(--sky); } em.evil { background: var(--accent-soft); color: var(--accent); } em.maybe { background: var(--amber-bg); color: var(--amber); }
/* 窄格子里标记和状态放不下时只留标记，投没投、出没出右边的牌已经看得出来 */
em + small { display: none; }

.marks { display: flex; align-items: center; gap: 4px; }
.shield, .blade { display: grid; place-items: center; width: 22px; height: 24px; border: 1.3px solid var(--ink); border-radius: 7px 7px 11px 11px; background: #c4821a; color: var(--ivory); animation: pin .36s var(--ease-spring) backwards; } .blade { border-radius: 7px; background: #b92f2a; }
/* 交出的任务牌：只看得到牌背 */
.shield.back { width: 18px; border-radius: 4px; background: radial-gradient(circle at 50% 52%, #c23f22 0 3.6px, #211b16 4px 4.600px, transparent 5px), linear-gradient(#fdf5e0, #f3dfb2); } .shield.ok { background: #2d6699; } .shield.fail { background: #c23f22; }
@keyframes pin { from { transform: scale(0); } }
.token { position: relative; width: 26px; height: 26px; transform-style: preserve-3d; transition: transform .55s var(--ease-out); } .token.up { transform: rotateY(180deg); } 
/* 上一次的票淡一些。透明度放在两个面上：放在外层会把 3D 压平，露出背面 */
.token.past i { opacity: .55; }
.token i { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 50%; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
/* 盖着的票是一枚木签 */
.cover { border: 1.5px solid var(--ink); background: radial-gradient(circle, transparent 42%, #8c6239 44% 52%, transparent 54%), linear-gradient(#e2b574, #c98f4c); } .empty .cover { border: 1.5px dashed var(--border-strong); background: none; }
.side { border: 1.5px solid var(--ink); transform: rotateY(180deg); color: var(--ivory); } .side.yes { background: #2d7353; } .side.no { background: #c23f22; }

/* 桌面圆桌：竖排的小名牌 */
@container av (min-width: 760px) and (min-height: 520px) {
  em + small { display: block; }
  .seat-tile { --face: 40px; grid-template: 'face marks' auto 'who who' auto / minmax(0, 1fr) auto; align-content: center; gap: 4px 6px; padding: 6px 11px 5px; border-radius: 17px; box-shadow: var(--shadow-1); }
  .team, .picked { box-shadow: var(--shadow-1), 0 0 0 2px color-mix(in srgb, var(--brass) 30%, transparent); }
  .face { grid-area: face; } .who { grid-area: who; } .marks { grid-area: marks; align-self: start; } .who b { font-size: 14.5px; } .line, .line small, em { height: 19px; line-height: 19px; font-size: 12.5px; }
  .token { width: 32px; height: 32px; } .shield, .blade { width: 27px; height: 30px; } .shield.back { width: 22px; } .seat-no { min-width: 20px; height: 20px; border-radius: 10px; font-size: 12px; } .crown { width: 25px; height: 25px; } .lady { width: 23px; height: 23px; }
}
/* 手机横屏：格子窄，名字单独一行 */
@container av (min-width: 540px) and (max-height: 519.98px) {
  .seat-tile { --face: 27px; grid-template: 'face marks' auto 'who who' auto / minmax(0, 1fr) auto; align-content: center; gap: 4px 3px; min-height: 0; padding: 3px 6px; border-radius: 11px; } .face { grid-area: face; } .who { grid-area: who; } .marks { grid-area: marks; gap: 3px; } .who b { font-size: 12.5px; line-height: 16px; } .line { height: 15px; } .line small, em { font-size: 11px; line-height: 15px; }
  .token { width: 22px; height: 22px; } .blade { width: 19px; height: 21px; } .shield { position: absolute; right: 5px; bottom: 5px; width: 18px; height: 19px; } .shield.back { width: 14px; } .crown { top: -5px; left: -5px; width: 18px; height: 18px; } .lady { top: -5px; right: -6px; width: 17px; height: 17px; }
}
@container av (min-width: 540px) and (max-height: 210px) { .seat-tile { --face: 20px; gap: 2px 3px; padding: 2px 5px; } .token { width: 17px; height: 17px; } .shield, .blade { position: static; width: 16px; height: 17px; } .who { grid-template-columns: minmax(0, 1fr) auto; gap: 4px; } .who b { font-size: 11.5px; line-height: 15px; } .line small { display: none; } em { padding: 0 3px; } .seat-no { min-width: 15px; height: 15px; } .crown { width: 15px; height: 15px; } .lady { width: 14px; height: 14px; } }
</style>
