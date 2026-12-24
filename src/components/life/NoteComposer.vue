<script setup lang="ts">
/**
 * 写便条：首页现场贴和留言墙共用。quick 是首页的精简版，只留四种纸色。
 * 也可以按住录 5 秒语音贴一盘小磁带；有录音时可以不写字。
 */
import { computed, reactive, ref, watch } from 'vue'
import { createNote, createVoiceNote, type NoteColor } from '../../api/life'
import { announceUnlocked, trackAct } from '../../composables/useAchievements'
import { useInkTyping } from '../../composables/useInkTyping'
import { MAX_RECORD_MS, useRecorder } from '../../composables/useRecorder'
import { toast } from '../../composables/useToast'
import { echoAt, TINTS } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'
import { NOTE_COLORS } from './noteColors'

const props = defineProps<{ open: boolean; quick?: boolean; /** 贴在哪儿；不给就随机挑个位置 */ spot?: () => { x: number; y: number } }>()
const emit = defineEmits<{ close: []; posted: [id: number] }>()
const EMOJIS = ['', '❤️', '🌟', '🍀', '🎂', '🐱', '🍜', '☕️', '🌈', '🎮', '💪', '😴']
const QUICK: NoteColor[] = ['yellow', 'pink', 'blue', 'green']
const NAMES: Record<NoteColor, string> = { yellow: '奶油黄', pink: '樱花粉', blue: '晴空蓝', green: '抹茶绿', purple: '香芋紫', orange: '蜜橘橙' }
const colors = computed(() => (props.quick ? QUICK : (Object.keys(NOTE_COLORS) as NoteColor[])))
const draft = reactive({ text: '', color: 'yellow' as NoteColor, emoji: '' })
const saving = ref(false)
const ink = useInkTyping()
const { state, elapsed, clip, failed, start, stop, drop } = useRecorder()
watch(failed, (text) => { if (text) toast.error(text) })
watch(() => props.open, (open) => { if (!open) { stop(); drop() } })

async function hold(e: PointerEvent) {
  if (e.button > 0) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  vibrate(12)
  try { await start() } catch (err) { toast.error((err as Error).message) }
}
/** 键盘：按一下开始，再按一下停 */
async function press() { if (state.value === 'recording') return stop(); try { await start() } catch (err) { toast.error((err as Error).message) } }
let listening: HTMLAudioElement | null = null
function listen() { listening?.pause(); listening = new Audio(clip.value!.url); void listening.play().catch(() => {}) }

const ready = computed(() => (!!draft.text.trim() || !!clip.value) && state.value === 'idle')
async function post(e: Event) {
  if (!ready.value || saving.value) return
  saving.value = true
  const target = (e as SubmitEvent).submitter ?? (e.currentTarget as Element)
  const spot = props.spot?.() ?? { x: Math.round(8 + Math.random() * 84), y: Math.round(4 + Math.random() * 40) }
  const data = { text: draft.text.trim(), color: draft.color, emoji: draft.emoji, ...spot, rotate: Math.round((Math.random() * 10 - 5) * 10) / 10 }
  try {
    const { id, unlocked } = clip.value ? await createVoiceNote(data, clip.value.blob) : await createNote(data)
    play('stamp')
    setTimeout(() => play('win'), 120)
    echoAt(target, '啪！贴好啦', TINTS.accent, TINTS.brass)
    trackAct('note')
    draft.text = draft.emoji = ''
    drop()
    emit('posted', id)
    emit('close')
    announceUnlocked(unlocked)
  } catch (err) { toast.error(err instanceof Error ? err.message : '没有贴上，请重试') } finally { saving.value = false }
}
</script>

<template>
  <BaseDialog :open="open" title="📌 贴一张新冰箱贴" @close="emit('close')">
    <form class="compose" @submit.prevent="post">
      <div class="paper" :style="{ background: NOTE_COLORS[draft.color] }"><textarea v-model="draft.text" v-on="ink" maxlength="140" :rows="quick ? 3 : 5" placeholder="写点给家人的留言吧，比如：晚上带杯奶茶～" aria-label="便条内容" /><span class="num">{{ draft.text.length }}/140</span><b v-if="draft.emoji">{{ draft.emoji }}</b></div>
      <div class="row"><small>纸色</small><div class="swatches" role="radiogroup" aria-label="纸色"><button v-for="k in colors" :key="k" type="button" role="radio" data-silent :aria-checked="draft.color === k" :aria-label="NAMES[k]" :style="{ background: NOTE_COLORS[k] }" @click="draft.color = k; play('tick', colors.indexOf(k))" /></div></div>
      <div v-if="!quick" class="emojis" role="radiogroup" aria-label="贴纸"><button v-for="e in EMOJIS" :key="e" type="button" role="radio" :aria-checked="draft.emoji === e" :aria-label="e || '不贴'" @click="draft.emoji = e">{{ e || '无' }}</button></div>
      <div class="voice">
        <template v-if="clip"><button type="button" class="mini-btn" @click="listen">▶ 试听 {{ Math.max(1, Math.round(clip.ms / 1000)) }} 秒</button><button type="button" class="mini-btn" @click="drop">重录</button><small>贴上去会变成一盘小磁带</small></template>
        <template v-else><button type="button" class="mini-btn mic" :class="{ on: state === 'recording' }" data-silent :aria-label="state === 'recording' ? '松手结束录音' : '按住录音'" @pointerdown.prevent="hold" @pointerup="stop" @pointercancel="stop" @contextmenu.prevent @keydown.enter.prevent="press" @keydown.space.prevent="press">🎙️ {{ state === 'recording' ? `松手结束 ${Math.ceil((MAX_RECORD_MS - elapsed) / 1000)}″` : state === 'working' ? '正在处理…' : '按住说 5 秒' }}<i :style="{ transform: `scaleX(${state === 'recording' ? elapsed / MAX_RECORD_MS : 0})` }" /></button><small>不想打字，就留句话</small></template>
      </div>
      <UiButton type="submit" variant="primary" size="lg" block :loading="saving" :disabled="!ready">啪！贴上去</UiButton>
    </form>
  </BaseDialog>
</template>

<style scoped>
.compose { display: grid; gap: 14px; }
.paper { position: relative; padding: 13px; border: 1.5px solid rgba(43, 35, 22, .14); border-radius: 5px 5px 20px 5px; box-shadow: 0 2.5px 0 var(--edge-3d); transition: background-color .2s; }
.paper::before { content: ''; position: absolute; left: 50%; top: -7px; width: 58px; height: 14px; margin-left: -29px; border-radius: 2px; background: rgba(255, 255, 255, .62); box-shadow: 0 1px 2px rgba(0, 0, 0, .1); transform: rotate(-2deg); }
.paper textarea { width: 100%; border: 0; outline: 0; resize: none; background: none; color: #2b2316; font-size: 16px; line-height: 1.5; } .paper textarea::placeholder { color: #2b231680; } .paper span { font-size: 12px; color: #2b2316a0; } .paper b { position: absolute; right: 12px; bottom: 8px; font-size: 30px; }
.row, .voice { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; } small { font-size: 12px; }
.swatches, .emojis { display: flex; flex-wrap: wrap; gap: 9px; }
.swatches button { width: 36px; height: 36px; border: 1.5px solid rgba(43, 35, 22, .18); border-radius: 10px; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .2s var(--ease-spring); } .swatches [aria-checked='true'] { border: 2.5px solid var(--text-h); transform: scale(1.1); }
.emojis button { width: 40px; height: 40px; padding: 0; border: 1.5px solid transparent; border-radius: 11px; background: var(--surface-2); font-size: 19px; } .emojis button:first-child { font-size: 13px; } .emojis [aria-checked='true'] { border-color: var(--accent); background: var(--accent-soft); }
.mic { position: relative; min-height: 42px; padding: 0 16px; overflow: hidden; font-size: 13.5px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; } .mic.on { border-color: var(--accent); color: var(--accent); }
.mic i { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: var(--accent); transform-origin: left; }
</style>
