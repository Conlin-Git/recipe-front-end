<script setup lang="ts">
/** 牌友气泡：从说话那位的头像旁边冒出来，不接收点击，三秒自己收。电脑上写在右侧的玩家列表里，这个不出现。 */
import { nextTick, onMounted, ref, watch, type ObjectDirective } from 'vue'
import type { PlayerInfo } from '../../games/core/types'
import type { PalLine } from '../../games/palTalk'
import PlayerFace from './PlayerFace.vue'
import { bubbleSpot, type TableForm } from './tableForm'

const props = defineProps<{ line: PalLine; player: PlayerInfo | undefined; form: TableForm; pin?: ObjectDirective<HTMLElement, string | null> }>()
// 微信小游戏由桌沿直接给位置，无需引入 Web 的 DOM 观察器。
const vPin = props.pin ?? {}
const spot = ref<Record<string, string> | null>(null)
async function place() { await nextTick(); spot.value = bubbleSpot(props.player?.id ?? null, props.form) }
onMounted(place)
watch([() => props.line, () => props.form], place)
</script>

<template>
  <div v-if="spot" v-pin="player?.id ?? null" :key="line.text" class="pal-bubble" aria-hidden="true" :style="spot"><PlayerFace :player="player" :size="30" :mood="line.glad ? 'win' : 'lose'" /><span>{{ line.text }}</span></div>
</template>

<style scoped>
.pal-bubble { position: fixed; z-index: 60; display: flex; align-items: center; gap: 7px; max-width: 230px; padding: 5px 12px 6px 7px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface); color: var(--text-h); font-size: 12.5px; font-weight: 650; line-height: 1.35; box-shadow: var(--shadow-float); pointer-events: none; animation: pal-in .34s var(--ease-spring); }
@keyframes pal-in { from { opacity: 0; transform: translateY(-8px) scale(.9); } }
</style>
