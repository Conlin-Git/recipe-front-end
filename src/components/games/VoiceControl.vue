<script setup lang="ts">
/**
 * 语音开关：没加入时一键加入（先只听）；加入后主按钮开麦、闭麦，按住说话模式下是「按住说」。
 * 旁边的小箭头打开弹窗：说话方式、降噪、每个人的音量与屏蔽，房主还能禁麦和放开观战发言。
 */
import { ChevronDown, Headphones, Mic, MicOff, PhoneOff, VolumeX } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from '../../composables/useToast'
import { play, vibrate } from '../../design-system/sound'
import type { VoicePeer, VoiceQuality, VoiceRoom } from '../../games/core/voice'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'
import UiSwitch from '../ui/UiSwitch.vue'

/** bare：只留麦克风一个按钮，设置从别处打开（对局的「更多」、回桌小牌） */
const props = defineProps<{ voice: VoiceRoom; labelled?: boolean; bare?: boolean }>()
const s = computed(() => props.voice.state)
const on = computed(() => s.value.phase === 'on')
const people = computed(() => [...props.voice.peers.values()])
const open = ref(false)
defineExpose({ settings: () => { open.value = true } })
const live = computed(() => on.value && s.value.allowed && (s.value.ptt ? s.value.holding : !s.value.muted))
/** 现在为什么不能说话；能说时为空 */
const barred = computed(() => {
  if (!on.value || s.value.allowed || s.value.retrying) return ''
  if (props.voice.silenced()) return '房主关闭了你的麦克风，你仍然可以听。'
  return props.voice.seated ? '现在只能听，稍等一下再试。' : '观战时只能听。坐下来，或请房主允许观战发言，就能说话。'
})
const caption = computed(() => {
  if (s.value.phase === 'joining') return '连接中…'
  if (!on.value) return '语音'
  if (s.value.retrying) return '重连中…'
  if (barred.value) return '只听'
  if (s.value.opening) return '打开中…'
  return s.value.ptt ? '按住说' : s.value.muted ? '已闭麦' : '说话中'
})
const label = computed(() => {
  if (!on.value) return people.value.length ? `加入语音，${people.value.map((p) => p.name).join('、')}在里面` : '加入语音'
  if (s.value.retrying) return '语音断开了，正在重连'
  if (barred.value) return '只能听，点开看原因'
  return s.value.ptt ? '按住说话' : s.value.muted ? '打开麦克风' : '闭麦'
})
async function main() {
  if (!on.value) {
    play('pop')
    await props.voice.join()
    if (on.value && !barred.value) toast.success('已加入语音，点麦克风开始说话')
  } else if (barred.value) open.value = true
  else if (!s.value.ptt && !s.value.retrying) { props.voice.setMuted(!s.value.muted); play('tick') }
}
watch(() => on.value && props.voice.silenced(), (now, was) => {
  if (now && !was) toast.error('房主关闭了你的麦克风')
  else if (was && !now && on.value) toast.success('房主恢复了你的麦克风')
})

// ---- 按住说话 ----
function hold(e: PointerEvent, down: boolean) {
  if (!on.value || !s.value.ptt || barred.value) return
  if (down) { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); vibrate(10) }
  props.voice.hold(down)
}
const NOT_TYPING = ['range', 'checkbox', 'radio', 'button', 'submit', 'color', 'file']
function typing() {
  const el = document.activeElement as HTMLElement | null
  if (!el) return false
  return el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !NOT_TYPING.includes((el as HTMLInputElement).type))
}
let byKey = false
/** 按住空格说话；正在打字时空格还是空格。松开不看焦点在哪，免得按着空格点进输入框后一直开着麦 */
function key(e: KeyboardEvent) {
  if (e.code !== 'Space') return
  if (e.type === 'keyup') {
    if (!byKey) return
    byKey = false
    e.preventDefault()
    props.voice.hold(false)
  } else if (on.value && s.value.ptt && !barred.value && !typing()) {
    e.preventDefault()
    if (!e.repeat) { byKey = true; props.voice.hold(true) }
  }
}
// 按着空格或按钮切走时收不到松开，主动停下
function release() { byKey = false; props.voice.hold(false) }
const hidden = () => { if (document.hidden) release() }
onMounted(() => { window.addEventListener('keydown', key); window.addEventListener('keyup', key); window.addEventListener('blur', release); document.addEventListener('visibilitychange', hidden) })
onBeforeUnmount(() => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', hidden); release() })

// ---- 其他人 ----
const SIGNAL = ['信号断开', '信号差', '信号一般', '信号良好']
const signal = (q: VoiceQuality) => (q === null ? '信号未知' : SIGNAL[q])
function status(p: VoicePeer) {
  if (!p.linked) return '连接中…'
  if (p.blocked) return '你已屏蔽'
  if (props.voice.silenced(p.id)) return props.voice.gagged(p.id) ? '禁言中' : '已被房主禁麦'
  return p.speaking ? '正在说话' : p.mic ? '麦克风开着' : '在听'
}
const percent = (p: VoicePeer) => Math.round(p.volume * 100)
</script>

<template>
  <div v-if="voice.available" class="voice" :class="{ on, labelled, talking: s.speaking }">
    <!-- 鼠标点按钮时不抢焦点：否则掌机的键盘会失灵，接着按空格、回车还会误开麦。键盘 Tab 照常能选中 -->
    <button class="icon-button mic" type="button" :aria-label="label" :title="label" :aria-pressed="on && !barred ? live : undefined" :disabled="s.phase === 'joining'" @mousedown.prevent @click="main" @pointerdown="hold($event, true)" @pointerup="hold($event, false)" @pointercancel="hold($event, false)" @contextmenu.prevent>
      <component :is="!on || barred ? Headphones : live ? Mic : MicOff" :size="19" /><span v-if="labelled">{{ caption }}</span><i v-if="!on && people.length" class="num">{{ people.length }}</i>
    </button>
    <button v-if="on && !bare" class="more" type="button" aria-label="语音设置" title="语音设置" @mousedown.prevent @click="open = true"><ChevronDown :size="15" /></button>
    <BaseDialog :open="open && on" title="语音" @close="open = false">
      <p v-if="barred" class="notice"><Headphones :size="17" />{{ barred }}</p>
      <p v-else-if="s.retrying" class="notice">语音断开了，正在自动重连…</p>
      <UiSwitch :model-value="s.ptt" :disabled="!s.allowed" label="按住说话" description="平时静音，按住空格键或麦克风按钮才出声" @update:model-value="voice.setPtt($event)" />
      <UiSwitch :model-value="s.denoise" :disabled="!s.allowed" label="降噪" description="滤掉键盘声、风扇声，只留人声" @update:model-value="voice.setDenoise($event)" />
      <UiSwitch v-if="voice.isHost" :model-value="voice.openFloor" label="允许观战的人发言" description="关闭时，观战的人只能听" @update:model-value="voice.setOpenFloor($event)" />
      <p v-if="!people.length" class="none">还没有其他人加入语音。</p>
      <ul v-else aria-label="语音里的人">
        <li v-for="p in people" :key="p.id" :class="{ quiet: p.blocked, loud: p.speaking }">
          <span class="signal" :class="`q${p.quality ?? 'x'}`" role="img" :aria-label="signal(p.quality)" :title="signal(p.quality)"><i v-for="n in 3" :key="n" :class="{ lit: n <= (p.quality ?? 0) }" /></span>
          <span class="who"><b>{{ p.name }}</b><small>{{ status(p) }}</small></span>
          <span class="acts">
            <button type="button" class="chip" :aria-pressed="p.blocked" :aria-label="p.blocked ? `取消屏蔽${p.name}` : `屏蔽${p.name}，只有你听不到`" @click="voice.setBlocked(p.id, !p.blocked)"><VolumeX :size="15" />屏蔽</button>
            <button v-if="voice.isHost" type="button" class="chip" :aria-pressed="voice.silenced(p.id)" :aria-label="voice.silenced(p.id) ? `恢复${p.name}的麦克风` : `给${p.name}禁麦，所有人都听不到`" @click="voice.silence(p.id, !voice.silenced(p.id))"><MicOff :size="15" />禁麦</button>
          </span>
          <label class="volume"><input type="range" min="0" max="150" step="5" :value="percent(p)" :disabled="p.blocked" :aria-label="`${p.name}的音量`" @input="voice.setVolume(p.id, Number(($event.target as HTMLInputElement).value) / 100)" /><span class="num">{{ percent(p) }}%</span></label>
        </li>
      </ul>
      <div class="foot"><span class="mine"><span class="signal" :class="`q${s.quality ?? 'x'}`" aria-hidden="true"><i v-for="n in 3" :key="n" :class="{ lit: n <= (s.quality ?? 0) }" /></span>我的{{ signal(s.quality) }}</span><UiButton variant="danger" @click="open = false; voice.leave()"><PhoneOff :size="16" />退出语音</UiButton></div>
    </BaseDialog>
  </div>
</template>

<style scoped>
.voice { flex: none; display: inline-flex; align-items: center; border-radius: 12px; }
.on { background: var(--surface-3); }
.mic { position: relative; touch-action: none; user-select: none; -webkit-touch-callout: none; }
.mic i { position: absolute; top: 3px; right: 2px; min-width: 17px; padding: 0 4px; border-radius: 9px; background: var(--success); color: #fff; font-size: 10.5px; font-style: normal; font-weight: 700; line-height: 17px; text-align: center; }
.mic[aria-pressed='true'] { color: var(--cyan); }
.talking .mic { box-shadow: inset 0 0 0 2px var(--cyan); }
.mic:disabled { opacity: .5; }
.more { display: grid; place-items: center; width: 26px; height: 40px; padding: 0; border: 0; background: none; color: var(--text); }
.labelled { border: 1px solid var(--border-strong); background: var(--surface); }
.labelled .mic { display: inline-flex; align-items: center; gap: 8px; width: auto; min-height: 44px; padding: 0 16px; color: var(--text-h); font-size: 14px; font-weight: 550; white-space: nowrap; }
.labelled.on .mic { padding-right: 8px; }
/* 等待室里和「复制链接」「分享」同排，窄屏放不下时自己换到下一行、占满一行 */
@media (max-width: 820px) { .labelled { flex: 1 1 auto; } .labelled .mic { flex: 1; justify-content: center; } }
.notice { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 12px; padding: 12px 14px; border-radius: 12px; background: var(--accent-bg); color: var(--text-h); font-size: 14px; line-height: 1.6; }
.notice svg { flex: none; margin-top: 3px; color: var(--accent); }
.none { margin-top: 18px; font-size: 14px; }
ul { display: grid; gap: 12px; margin: 18px 0 0; padding: 0; list-style: none; }
li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 4px 12px; padding: 12px 14px 8px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface-2); }
.loud { border-color: var(--cyan); }
.quiet .who, .quiet .volume { opacity: .55; }
.signal { flex: none; display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; }
.signal i { width: 4px; height: 6px; border-radius: 1.5px; background: var(--border-strong); } .signal i:nth-child(2) { height: 10px; } .signal i:nth-child(3) { height: 14px; }
.q3 .lit, .q2 .lit { background: var(--success); } .q1 .lit { background: var(--warning); } .q0 i { background: color-mix(in srgb, var(--danger) 55%, transparent); }
.who { min-width: 0; }
.who b { display: block; overflow: hidden; color: var(--text-h); font-size: 14.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.who small { display: block; color: var(--text); font-size: 12.5px; white-space: nowrap; }
.acts { display: flex; gap: 6px; }
.chip { display: inline-flex; align-items: center; gap: 5px; min-height: 38px; padding: 0 11px; border: 1px solid var(--border-strong); border-radius: 10px; background: var(--surface); color: var(--text-h); font-size: 13px; white-space: nowrap; }
.chip[aria-pressed='true'] { border-color: transparent; background: var(--rose-bg); color: var(--rose); }
.volume { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; }
.volume input { flex: 1; min-width: 0; height: 36px; accent-color: var(--accent-solid); }
.volume span { width: 44px; color: var(--text); font-size: 13px; text-align: right; }
.foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 22px; }
.mine { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; }
</style>
