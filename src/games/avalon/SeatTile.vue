<script setup lang="ts">
/** 一个座位：头像与座位号、队长皇冠、在不在队伍里、投票牌、我知道的身份标记；终局时头像翻成身份画像。 */
import { Check, Crown, Shield, Swords, X } from 'lucide-vue-next'
import AssetImage from '../../components/games/AssetImage.vue'
import UserAvatar from '../../components/common/UserAvatar.vue'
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
  /** 正在被我选中：组队或刺杀 */
  chosen: '' | 'team' | 'stab'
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
    :class="[info.role ? campOf(info.role) : '', { self: info.self, team: info.team, can: info.can, picked: info.chosen === 'team', marked: info.chosen === 'stab', struck: info.struck, won: info.won }]"
  >
    <span class="face" data-face>
      <span class="turn" :class="{ over: info.role }">
        <UserAvatar role="user" :avatar-url="player?.avatar" :size="40" />
        <span v-if="info.role" class="portrait" :style="{ borderColor: ROLES[info.role].tone }"><AssetImage :src="`avalon/${info.role}`"><template #fallback><RoleArt :role="info.role" /></template></AssetImage></span>
      </span>
      <i class="seat-no num">{{ info.seat + 1 }}</i>
      <span v-if="info.leader" class="crown" data-crown><Crown :size="15" /></span>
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
.seat-tile { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0 8px; width: 100%; height: 100%; min-height: 42px; padding: 2px 8px 2px 7px; border: 1.5px solid var(--border); border-radius: 13px; background: var(--surface); color: var(--text-h); text-align: left; transition: border-color .2s, box-shadow .2s, background-color .2s, transform .28s var(--ease-spring); }
.self { background: color-mix(in srgb, var(--accent) 8%, var(--surface)); }
.team, .picked { border-color: #d99a2b; background: color-mix(in srgb, #d99a2b 13%, var(--surface)); }
.can { border-color: var(--accent-border); cursor: pointer; } .can.picked { border-color: #d99a2b; box-shadow: 0 0 0 2.5px color-mix(in srgb, #d99a2b 45%, transparent); }
.can.marked { border-color: var(--rose); background: color-mix(in srgb, var(--rose) 16%, var(--surface)); box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--rose) 45%, transparent); }
.can:active { transform: scale(.97); } @media (hover: hover) { .can:hover { border-color: var(--accent); } .can.picked:hover { border-color: #d99a2b; } }
/* 队伍的金边优先，身份颜色让位 */
.good:not(.team) { border-color: color-mix(in srgb, var(--sky) 60%, transparent); } .evil:not(.team) { border-color: color-mix(in srgb, var(--rose) 60%, transparent); }
.won.good { background: color-mix(in srgb, var(--sky) 12%, var(--surface)); } .won.evil { background: color-mix(in srgb, var(--rose) 12%, var(--surface)); }
.struck { box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--rose) 50%, transparent); }

.face { position: relative; width: var(--face, 34px); height: var(--face, 34px); perspective: 300px; }
.turn { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .6s var(--ease-out); } .turn.over { transform: rotateY(180deg); }
.turn :deep(.avatar) { position: absolute; inset: 0; width: 100% !important; height: 100% !important; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.portrait { position: absolute; inset: -2px; overflow: hidden; border: 2.5px solid; border-radius: 32%; transform: rotateY(180deg); backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.portrait :deep(.role-art), .portrait :deep(.asset) { position: absolute; left: -14%; top: -22%; width: 128%; height: auto; max-width: none; }
.seat-no { position: absolute; z-index: 1; right: -5px; bottom: -4px; display: grid; place-items: center; min-width: 18px; height: 18px; padding: 0 3px; border: 1.5px solid var(--surface); border-radius: 9px; background: var(--text-h); color: var(--surface); font-size: 11px; font-style: normal; font-weight: 700; line-height: 1; }
.crown { position: absolute; z-index: 1; top: -8px; left: -6px; display: grid; place-items: center; width: 21px; height: 21px; border-radius: 50%; background: #f2c14b; color: #5a3d05; box-shadow: 0 1px 4px #0005; }
.who { display: grid; min-width: 0; } .who b { overflow: hidden; font-size: 13.5px; font-weight: 600; line-height: 19px; text-overflow: ellipsis; white-space: nowrap; }
.line { display: flex; align-items: center; gap: 5px; min-width: 0; height: 17px; } .line small { overflow: hidden; color: var(--text); font-size: 11.5px; line-height: 17px; text-overflow: ellipsis; white-space: nowrap; }
em { flex: none; padding: 0 6px; border-radius: 6px; font-size: 11.5px; font-style: normal; font-weight: 650; line-height: 17px; white-space: nowrap; } em.good { background: var(--sky-bg); color: var(--sky); } em.evil { background: var(--rose-bg); color: var(--rose); } em.maybe { background: var(--amber-bg); color: var(--amber); }
/* 窄格子里标记和状态放不下时只留标记，投没投、出没出右边的牌已经看得出来 */
em + small { display: none; }

.marks { display: flex; align-items: center; gap: 4px; }
.shield, .blade { display: grid; place-items: center; width: 22px; height: 24px; border-radius: 7px; background: #d99a2b; color: #fff; animation: pin .36s var(--ease-spring) backwards; } .blade { background: var(--danger); color: var(--surface); }
/* 交出的任务牌：只看得到牌背 */
.shield.back { width: 18px; border: 1.5px solid #d9b866; border-radius: 4px; background: repeating-linear-gradient(45deg, #1d2c4d 0 3px, #304470 3px 6px); } .shield.ok { background: #2f6fd0; } .shield.fail { background: #c02a42; }
@keyframes pin { from { transform: scale(0); } }
.token { position: relative; width: 26px; height: 26px; transform-style: preserve-3d; transition: transform .55s var(--ease-out); } .token.up { transform: rotateY(180deg); } 
/* 上一次的票淡一些。透明度放在两个面上：放在外层会把 3D 压平，露出背面 */
.token.past i { opacity: .55; }
.token i { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 50%; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.cover { border: 2px solid #d9b866; background: repeating-linear-gradient(45deg, #1d2c4d 0 3px, #304470 3px 6px); } .empty .cover { border: 1.5px dashed var(--border-strong); background: none; }
.side { transform: rotateY(180deg); color: #fff; } .side.yes { background: #12906b; } .side.no { background: #c93a4f; }

/* 桌面圆桌：竖排的小名牌 */
@container av (min-width: 760px) and (min-height: 520px) {
  em + small { display: block; }
  .seat-tile { --face: 40px; grid-template: 'face marks' auto 'who who' auto / minmax(0, 1fr) auto; align-content: center; gap: 4px 6px; padding: 6px 11px 5px; border-radius: 17px; box-shadow: var(--shadow-1); }
  .team, .picked { box-shadow: var(--shadow-1), 0 0 0 2px color-mix(in srgb, #d99a2b 30%, transparent); }
  .face { grid-area: face; } .who { grid-area: who; } .marks { grid-area: marks; align-self: start; } .who b { font-size: 14.5px; } .line, .line small, em { height: 19px; line-height: 19px; font-size: 12.5px; }
  .token { width: 32px; height: 32px; } .shield, .blade { width: 27px; height: 30px; } .shield.back { width: 22px; } .seat-no { min-width: 20px; height: 20px; border-radius: 10px; font-size: 12px; } .crown { width: 25px; height: 25px; }
}
/* 手机横屏：格子窄，名字单独一行 */
@container av (min-width: 540px) and (max-height: 519.98px) {
  .seat-tile { --face: 27px; grid-template: 'face marks' auto 'who who' auto / minmax(0, 1fr) auto; align-content: center; gap: 4px 3px; min-height: 0; padding: 3px 6px; border-radius: 11px; } .face { grid-area: face; } .who { grid-area: who; } .marks { grid-area: marks; gap: 3px; } .who b { font-size: 12.5px; line-height: 16px; } .line { height: 15px; } .line small, em { font-size: 11px; line-height: 15px; }
  .token { width: 22px; height: 22px; } .blade { width: 19px; height: 21px; } .shield { position: absolute; right: 5px; bottom: 5px; width: 18px; height: 19px; } .shield.back { width: 14px; } .crown { top: -5px; left: -5px; width: 18px; height: 18px; }
}
@container av (min-width: 540px) and (max-height: 210px) { .seat-tile { --face: 20px; gap: 2px 3px; padding: 2px 5px; } .token { width: 17px; height: 17px; } .shield, .blade { position: static; width: 16px; height: 17px; } .who { grid-template-columns: minmax(0, 1fr) auto; gap: 4px; } .who b { font-size: 11.5px; line-height: 15px; } .line small { display: none; } em { padding: 0 3px; } .seat-no { min-width: 15px; height: 15px; } .crown { width: 15px; height: 15px; } }
</style>
