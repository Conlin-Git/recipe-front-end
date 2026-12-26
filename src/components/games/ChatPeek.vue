<script setup lang="ts">
/** 聊天收在弹窗里的时候，新来的一句从说话那位的头像旁边冒出来，四秒自己收，点它就打开聊天。表情和快捷话术舞台上已经演过，不重复。 */
import { inject, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { ChatEntry, RoomConnection } from '../../games/core/connection'
import { SOCIAL } from '../../games/social/social'
import { bubbleSpot, type TableForm } from './tableForm'
import { vTableBubble } from './tableBubbles'

const props = defineProps<{ conn: RoomConnection; form: TableForm; quiet: boolean }>()
const emit = defineEmits<{ open: [] }>()
const social = inject(SOCIAL, null)
const line = ref<ChatEntry | null>(null)
const spot = ref<Record<string, string> | null>(null)
let disposed = false
let timer: ReturnType<typeof setTimeout> | undefined
async function show(entry: ChatEntry) {
  if (props.quiet || entry.emote || entry.from === props.conn.room.you || social?.value?.muted.has(entry.from)) return
  await nextTick()
  if (disposed || props.quiet) return
  // 头像没露出来（人多收进了 +N、桌沿收薄）就从桌沿中间冒
  spot.value = bubbleSpot(entry.from, props.form) ?? (props.form === 'bar' ? { left: '50%', top: 'calc(var(--safe-t) + 54px)', translate: '-50% 0' } : { left: 'calc(env(safe-area-inset-left) + 66px)', top: '40px', translate: '0 -50%' })
  line.value = entry
  clearTimeout(timer)
  timer = setTimeout(() => { line.value = null }, 4200)
}
const off = props.conn.on('chat', ({ entry }) => void show(entry as ChatEntry))
watch(() => props.quiet, (quiet) => { if (quiet) line.value = null })
onBeforeUnmount(() => { disposed = true; off(); clearTimeout(timer) })
</script>

<template>
  <!-- 聊天一律按纯文本渲染 -->
  <button v-if="line && spot" v-table-bubble="line.from" :key="line.id" type="button" class="chat-peek" :style="spot" @click="line = null; emit('open')"><b>{{ line.name }}</b><span>{{ line.text }}</span></button>
</template>

<style scoped>
.chat-peek { position: fixed; z-index: 60; display: grid; gap: 1px; max-width: 240px; min-height: 40px; padding: 7px 14px 8px; border: 1.5px solid var(--border-strong); border-radius: 14px; background: var(--surface); color: var(--text-h); text-align: left; box-shadow: var(--shadow-float); animation: peek-in .32s var(--ease-spring); }
b { color: var(--text); font-size: 11.5px; font-weight: 700; line-height: 1.35; } span { display: -webkit-box; overflow: hidden; font-size: 13.5px; line-height: 1.45; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
@keyframes peek-in { from { opacity: 0; transform: translateY(-8px) scale(.94); } }
</style>
