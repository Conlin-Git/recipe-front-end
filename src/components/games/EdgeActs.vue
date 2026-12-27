<script setup lang="ts">
/** 桌沿右边的按钮。单机是悔棋、提示，联机是语音、聊天，两组不会同时出现，加上「更多」一共三个；电脑侧栏里多放一个规则。 */
import { BookOpen, Ellipsis, Lightbulb, MessageCircle, Undo2 } from 'lucide-vue-next'
import { ref } from 'vue'
import type { VoiceRoom } from '../../games/core/voice'
import VoiceControl from './VoiceControl.vue'

defineProps<{ undo: boolean; canUndo: boolean; hint: boolean; hinting: boolean; pondering: boolean; myTurn: boolean; voice?: VoiceRoom | null; chat: boolean; unread: number; full?: boolean; extensions?: string[] }>()
const emit = defineEmits<{ undo: []; hint: []; rules: []; chat: []; more: [] }>()
const control = ref<InstanceType<typeof VoiceControl> | null>(null)
defineExpose({ voiceSettings: () => control.value?.settings() })
</script>

<template>
  <button v-if="extensions?.length" type="button" class="icon-button x-rules" aria-label="本局扩展" aria-haspopup="dialog" :title="extensions.join('\n')" @click="emit('rules')" @contextmenu.prevent="emit('rules')">扩{{ extensions.length }}</button>
  <button v-if="undo" class="icon-button" type="button" aria-label="悔棋，回到上一步操作之前" title="悔棋" :disabled="!canUndo" @click="emit('undo')"><Undo2 :size="19" /></button>
  <button v-if="hint" class="icon-button bulb" type="button" aria-label="让 AI 提示一步" title="提示一步" :class="{ busy: pondering }" :aria-pressed="hinting" :disabled="!myTurn" @click="emit('hint')"><Lightbulb :size="19" /></button>
  <button v-if="full" class="icon-button" type="button" aria-label="规则" title="规则" @click="emit('rules')"><BookOpen :size="19" /></button>
  <VoiceControl v-if="voice" ref="control" :voice="voice" :bare="!full" />
  <button v-if="chat" class="icon-button chat-toggle" type="button" aria-label="聊天" title="聊天" @click="emit('chat')"><MessageCircle :size="19" /><i v-if="unread" class="num">{{ unread > 9 ? '9+' : unread }}</i></button>
  <button class="icon-button" type="button" aria-label="更多：规则、排行榜、小工具" title="更多" aria-haspopup="dialog" @click="emit('more')"><Ellipsis :size="20" /></button>
</template>

<style scoped>
.x-rules { background: var(--accent-bg); color: var(--accent); font-size: clamp(12px, 3.6vmin, 15px); }
@media (hover: hover) {
  .x-rules:hover { outline: 2px solid var(--accent); }
}
.icon-button { flex: none; } .icon-button:disabled { opacity: .35; }
.bulb[aria-pressed='true'] { background: var(--accent-bg); color: var(--accent); } .busy { animation: think 1s ease-in-out infinite alternate; }
@keyframes think { to { color: var(--warning); transform: scale(1.12); } }
.chat-toggle { position: relative; }
.chat-toggle i { position: absolute; top: 3px; right: 2px; min-width: 17px; padding: 0 4px; border-radius: 9px; background: var(--danger); color: var(--ivory); font-size: 10.5px; font-style: normal; font-weight: 700; line-height: 17px; text-align: center; }
</style>
