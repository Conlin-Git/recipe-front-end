<script setup lang="ts">
/** 一个动态表情，id 可以是编号，也可以直接是表情字符；没有对应动画的原样显示字符。播放器和动画都是用到才下载；没加载好、加载失败或减少动态效果时显示静态字符。 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { reducedMotion } from '../../design-system/motion'
import { emoteByGlyph, emoteById } from './emotes'
import { loadPlayer } from './lottie'

const props = withDefaults(defineProps<{ id: string; size?: number; loop?: boolean }>(), { size: 64 })
const def = emoteById(props.id) ?? emoteByGlyph(props.id)
const canvas = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)
let player: { destroy(): void } | null = null
let gone = false
onMounted(async () => {
  if (!def || reducedMotion()) return
  try {
    const DotLottie = await loadPlayer()
    if (gone || !canvas.value) return
    const k = Math.min(2, devicePixelRatio || 1)
    canvas.value.width = canvas.value.height = Math.round(props.size * k)
    const p = new DotLottie({ canvas: canvas.value, src: def.url, autoplay: true, loop: props.loop ?? true, renderConfig: { autoResize: false, freezeOnOffscreen: true } })
    player = p
    p.addEventListener('load', () => { ready.value = true })
  } catch { /* 播放器不可用：保持静态字符 */ }
})
onBeforeUnmount(() => { gone = true; player?.destroy() })
</script>

<template>
  <span v-if="def" class="lottie-emote" role="img" :aria-label="def.label" :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.76}px` }"><canvas ref="canvas" :class="{ ready }" /><i v-if="!ready" aria-hidden="true">{{ def.glyph }}</i></span>
  <span v-else :style="{ fontSize: `${size * 0.7}px` }">{{ id }}</span>
</template>

<style scoped>
.lottie-emote { position: relative; display: inline-grid; place-items: center; line-height: 1; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; } .ready { opacity: 1; }
i { font-style: normal; }
</style>
