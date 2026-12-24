<script setup lang="ts">
/** 手机上的牌友气泡：从说话那位的格子下面冒出来，不接收点击，三秒自己收。电脑上写在玩家条里，这个不出现。 */
import { nextTick, onMounted, ref, watch } from 'vue'
import type { PlayerInfo } from '../../games/core/types'
import type { PalLine } from '../../games/palTalk'
import { anchorOf } from '../../games/social/anchor'
import PlayerFace from './PlayerFace.vue'

const props = defineProps<{ line: PalLine; player: PlayerInfo | undefined }>()
const spot = ref<{ x: number; y: number } | null>(null)
async function place() {
  await nextTick()
  const r = innerWidth < 768 ? anchorOf(props.player?.id ?? null)?.getBoundingClientRect() : undefined
  // 气泡最宽 230，两头都收在屏幕里
  spot.value = r ? { x: Math.min(innerWidth - 125, Math.max(125, r.left + r.width / 2)), y: r.bottom + 7 } : null
}
onMounted(place)
watch(() => props.line, place)
</script>

<template>
  <div v-if="spot" :key="line.text" class="pal-bubble" aria-hidden="true" :style="{ left: `${spot.x}px`, top: `${spot.y}px` }"><PlayerFace :player="player" :size="30" :mood="line.glad ? 'win' : 'lose'" /><span>{{ line.text }}</span></div>
</template>

<style scoped>
.pal-bubble { position: fixed; z-index: 60; display: flex; align-items: center; gap: 7px; max-width: 230px; padding: 5px 12px 6px 7px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface); color: var(--text-h); font-size: 12.5px; font-weight: 650; line-height: 1.35; box-shadow: var(--shadow-float); transform: translateX(-50%); pointer-events: none; animation: pal-in .34s var(--ease-spring); }
@keyframes pal-in { from { opacity: 0; transform: translateX(-50%) translateY(-8px) scale(.9); } }
</style>
