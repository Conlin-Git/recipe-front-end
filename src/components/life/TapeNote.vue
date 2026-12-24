<script lang="ts">
/** 同一时间只放一条留言 */
let current: { audio: HTMLAudioElement; stop: () => void } | null = null
</script>

<script setup lang="ts">
/** 留声便条：一盘手绘迷你磁带，点播放时两个磁带轮同步转，响度条跟着走。 */
import { onBeforeUnmount, ref } from 'vue'
import type { NoteVoice } from '../../api/life'
import { toast } from '../../composables/useToast'
import { audioContext, duck, play } from '../../design-system/sound'

const props = defineProps<{ voice: NoteVoice; still?: boolean }>()
const playing = ref(false)
const at = ref(0)
let frame = 0
function stop() { cancelAnimationFrame(frame); playing.value = false; at.value = 0; duck('tape', false); if (current?.stop === stop) { current.audio.pause(); current = null } }
function toggle() {
  if (playing.value) return stop()
  current?.stop()
  audioContext() // 唤醒音频会话，iPhone 静音拨片下也能听见
  const audio = new Audio(props.voice.url)
  current = { audio, stop }
  playing.value = true
  play('tick')
  duck('tape', true)
  audio.onended = stop
  audio.onerror = () => { stop(); toast.error('这段留言没有放出来') }
  void audio.play().catch(() => { if (current?.audio === audio) stop() })
  const follow = () => { frame = requestAnimationFrame(follow); at.value = Math.min(1, (audio.currentTime * 1000) / props.voice.ms) }
  follow()
}
onBeforeUnmount(stop)
</script>

<template>
  <button type="button" class="tape" :class="{ playing }" data-silent :disabled="still" :aria-label="playing ? '停止播放' : `播放 ${Math.round(voice.ms / 1000)} 秒语音留言`" @pointerdown.stop @click.stop="toggle">
    <svg viewBox="0 0 44 30" aria-hidden="true"><rect x="1" y="1" width="42" height="28" rx="4" fill="#fffdf7" stroke="#211b16" stroke-width="1.6" /><rect x="5" y="4.500" width="34" height="5" rx="1.500" fill="#d94a2b" /><rect x="9" y="12" width="26" height="11" rx="5.500" fill="#211b16" /><g v-for="x in [15, 29]" :key="x" class="reel" :style="{ transformOrigin: `${x}px 17.500px` }"><circle :cx="x" cy="17.500" r="4" fill="#f3ecde" /><path :d="`M${x} 14v7M${x - 3} 15.700l6 3.600M${x + 3} 15.700l-6 3.600`" stroke="#211b16" stroke-width="1" /></g></svg>
    <span class="wave" aria-hidden="true"><i v-for="(v, i) in voice.wave" :key="i" :class="{ on: playing && i / voice.wave.length <= at }" :style="{ height: `${16 + Number(v) * 9}%` }" /></span>
    <em class="num">{{ Math.max(1, Math.round(voice.ms / 1000)) }}″</em>
  </button>
</template>

<style scoped>
.tape { display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; padding: 3px 6px 3px 4px; border: 1.3px solid #211b1633; border-radius: 9px; background: #fffdf766; color: #2b2316; } .tape:active:enabled { transform: translateY(1px); }
svg { flex: none; width: 40px; height: 27px; } .playing .reel { animation: reel 1.1s linear infinite; } @keyframes reel { to { transform: rotate(1turn); } }
.wave { flex: 1; display: flex; align-items: center; gap: 1.5px; min-width: 0; height: 20px; overflow: hidden; } .wave i { flex: 1; min-width: 1px; max-width: 3px; border-radius: 2px; background: #2b231659; } .wave .on { background: #d94a2b; }
em { flex: none; font-size: 10.5px; font-style: normal; font-weight: 700; }
</style>
