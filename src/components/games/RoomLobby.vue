<script setup lang="ts">
/** 等待室：座位、AI 补位、房规与邀请链接。 */
import { Bot, Copy, Crown, DoorOpen, Eye, Play, Share2, Trash2, UserPlus, X } from 'lucide-vue-next'
import { computed, inject, reactive, ref, watch } from 'vue'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import type { GameMeta } from '../../games/catalog'
import type { VoiceRoom } from '../../games/core/voice'
import { vAnchor } from '../../games/social/anchor'
import { SOCIAL } from '../../games/social/social'
import type { RoomConnection } from '../../games/core/connection'
import { isCustom, type GameModule, type RoomModule } from '../../games/core/registry'
import UserAvatar from '../common/UserAvatar.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'
import ChatPanel from './ChatPanel.vue'
import GameOptions from './GameOptions.vue'
import VoiceControl from './VoiceControl.vue'

const props = defineProps<{ conn: RoomConnection; meta: GameMeta; module: RoomModule; starting: boolean; voice?: VoiceRoom | null }>()
const emit = defineEmits<{ start: []; exit: []; dissolve: [] }>()
const info = computed(() => props.conn.room.info!)
const social = inject(SOCIAL, null)
const engine = computed(() => (isCustom(props.module) ? null : (props.module as GameModule)))
const link = computed(() => `${location.origin}/games/${props.meta.id}?room=${props.conn.code}`)
const level = ref<'easy' | 'normal' | 'hard'>('normal')
const filled = computed(() => info.value.seats.filter((s) => s.kind !== 'empty').length)
const least = computed(() => (engine.value?.realtime ? 2 : props.meta.players[0]))
const enough = computed(() => filled.value >= least.value)
const seated = computed(() => props.conn.mySeat !== null)
const allowAi = computed(() => !!engine.value && props.meta.solo && engine.value.soloSeats?.[0] !== 1)
const copied = ref(false)
const options = reactive<Record<string, unknown>>({ ...(engine.value?.engine.defaultOptions ?? {}), ...info.value.options })
watch(() => info.value.options, (next) => Object.assign(options, next))
watch(options, () => { if (props.conn.isHost && JSON.stringify(options) !== JSON.stringify(info.value.options)) props.conn.send({ t: 'options', options: { ...options } }) })
watch(filled, (n, old) => { if (n > old) play('notify') })

const NAMES = ['小麦', '阿橘', '团子', '豆包', '芝麻', '年糕', '布丁', '可乐', '汤圆', '麻薯']
const addAi = (seat: number) => props.conn.send({ t: 'seat', op: 'ai', seat, difficulty: level.value, name: NAMES[seat % NAMES.length] })
function fillAi() { info.value.seats.filter((s) => s.kind === 'empty').forEach((s) => addAi(s.seat)) }
async function copy() {
  try { await navigator.clipboard.writeText(link.value); copied.value = true; play('pop'); setTimeout(() => { copied.value = false }, 1600) } catch { toast.error('复制失败，请长按链接手动复制') }
}
const canShare = 'share' in navigator
const share = () => navigator.share({ title: `来玩${props.meta.name}`, text: `我在阿福开了一桌${props.meta.name}，点开就能玩`, url: link.value }).catch(() => {})
</script>

<template>
  <div class="lobby">
    <section class="card invite">
      <div><small>房间码</small><strong class="num">{{ conn.code }}</strong></div>
      <div class="acts"><UiButton :done="copied" variant="primary" @click="copy"><Copy v-if="!copied" :size="16" />{{ copied ? '已复制' : '复制邀请链接' }}</UiButton><UiButton v-if="canShare" @click="share"><Share2 :size="16" />分享</UiButton><VoiceControl v-if="voice" :voice="voice" labelled /></div>
      <p class="link">{{ link }}</p>
      <p v-if="info.hasPassword" class="tip">这个房间有密码，记得一起告诉朋友。</p>
    </section>

    <section class="card seats" aria-label="座位">
      <header><h2>座位 <span class="num">{{ filled }}/{{ info.seats.length }}</span></h2>
        <div v-if="conn.isHost && allowAi" class="ai"><SegmentedControl v-model="level" small label="AI 水平" :options="[{ value: 'easy', label: '轻松' }, { value: 'normal', label: '普通' }, { value: 'hard', label: '大师' }]" /><UiButton size="sm" :disabled="filled === info.seats.length" @click="fillAi"><Bot :size="15" />补满 AI</UiButton></div></header>
      <TransitionGroup name="seat" tag="ul">
        <li v-for="s in info.seats" :key="`${s.seat}-${s.kind}-${s.id}`" :class="s.kind">
          <template v-if="s.kind !== 'empty'">
            <component :is="s.id === conn.room.you ? 'span' : 'button'" v-anchor.main="s.id" class="face" :type="s.id === conn.room.you ? undefined : 'button'" :aria-label="s.id === conn.room.you ? undefined : `和${s.name}互动`" @click="s.id !== conn.room.you && social?.openRing(s.id, $event.currentTarget)"><UserAvatar role="user" :avatar-url="s.avatar" :size="42" /></component>
            <span class="name"><b>{{ s.name }}<Crown v-if="s.id === info.host" :size="14" aria-label="房主" /></b><small>{{ s.kind === 'ai' ? `AI · ${{ easy: '轻松', normal: '普通', hard: '大师' }[s.difficulty]}` : s.connected ? (s.id === conn.room.you ? '你' : '已就位') : '掉线' }}</small></span>
            <button v-if="conn.isHost && s.id !== conn.room.you" class="icon-button" type="button" :aria-label="s.kind === 'ai' ? '移除 AI' : `请 ${s.name} 离开`" @click="conn.send(s.kind === 'ai' ? { t: 'seat', op: 'clear', seat: s.seat } : { t: 'kick', member: s.id })"><X :size="17" /></button>
            <UiButton v-else-if="s.id === conn.room.you" size="sm" variant="ghost" @click="conn.send({ t: 'seat', op: 'leave' })">改为观战</UiButton>
          </template>
          <template v-else>
            <span class="vacant" /><span class="name"><b class="faint">空位</b></span>
            <UiButton v-if="!seated" size="sm" @click="conn.send({ t: 'seat', op: 'take', seat: s.seat })"><UserPlus :size="15" />坐下</UiButton>
            <UiButton v-else-if="conn.isHost && allowAi" size="sm" variant="ghost" @click="addAi(s.seat)"><Bot :size="15" />AI</UiButton>
          </template>
        </li>
      </TransitionGroup>
      <p v-if="info.spectators.length" class="watchers"><Eye :size="14" />观战：{{ info.spectators.map((s) => s.name).join('、') }}</p>
      <GameOptions v-if="engine?.options?.length" v-model="options" :fields="engine.options" :disabled="!conn.isHost" class="opts" />
      <UiButton v-if="conn.isHost" size="lg" variant="primary" block :loading="starting" :disabled="!enough" @click="emit('start')"><Play :size="18" />{{ enough ? '开始' : `还差 ${least - filled} 人` }}</UiButton>
      <p v-else class="tip wait">等房主 {{ info.seats.find((s) => s.id === info.host)?.name }} 开始</p>
      <div class="quit"><UiButton size="sm" variant="ghost" @click="emit('exit')"><DoorOpen :size="15" />离开房间</UiButton><UiButton v-if="conn.isHost" size="sm" variant="ghost" @click="emit('dissolve')"><Trash2 :size="15" />解散房间</UiButton></div>
    </section>
    <section class="card talk" aria-label="聊天"><ChatPanel :conn="conn" /></section>
  </div>
</template>

<style scoped>
.lobby { display: grid; grid-template-columns: minmax(0, 1fr) 320px; grid-template-rows: auto minmax(0, 1fr); gap: 20px; max-width: 1040px; height: 100%; margin: 0 auto; padding: 26px 20px; overflow: auto; }
.invite { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 13px 24px; padding: 24px 28px; }
.invite small { font-size: 13px; }
.invite strong { display: block; font: 700 34px/1.15 var(--mono); letter-spacing: .12em; color: var(--text-h); }
.acts { display: flex; flex-wrap: wrap; gap: 11px; }
.link { flex-basis: 100%; overflow: hidden; font-size: 13px; color: var(--text-faint); text-overflow: ellipsis; white-space: nowrap; user-select: all; }
.seats { display: flex; flex-direction: column; gap: 20px; padding: 26px 28px; }
.seats header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
h2 { font-size: 18px; } h2 span { color: var(--text-faint); font-weight: 500; }
.ai { display: flex; gap: 8px; }
ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: 14px; min-height: 72px; padding: 11px 14px 11px 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface-2); }
li.empty { border-style: dashed; background: none; }
.vacant { width: 42px; height: 42px; border: 1.5px dashed var(--border-strong); border-radius: 50%; }
.face { flex: none; display: grid; padding: 0; border: 0; border-radius: 50%; background: none; } button.face { transition: transform .24s var(--ease-spring); } button.face:active { transform: scale(.9); }
.name { flex: 1; min-width: 0; }
.name b { display: flex; align-items: center; gap: 5px; font-size: 15px; color: var(--text-h); }
.name b svg { color: var(--warning); }
.name small { font-size: 12.5px; }
.faint { color: var(--text-faint) !important; font-weight: 400; }
.watchers { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.opts { padding-top: 12px; border-top: 1px solid var(--border); }
.seats > .ui-button { margin-top: auto; }
.quit { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.tip { font-size: 13px; } .wait { text-align: center; font-size: 15px; }
.talk { grid-column: 2; grid-row: 1 / 3; min-height: 0; padding: 20px; }
.seat-enter-active { transition: transform .34s var(--ease-spring), opacity .2s; }
.seat-enter-from { opacity: 0; transform: scale(.85); }
.seat-leave-active { display: none; }
@media (max-width: 820px) { .lobby { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; padding: 16px 14px; gap: 16px; } .talk { grid-column: 1; grid-row: auto; min-height: 320px; } .invite, .seats { padding: 20px 18px; } .acts { flex: 1 1 100%; } .acts .ui-button { flex: 1; } }
</style>
