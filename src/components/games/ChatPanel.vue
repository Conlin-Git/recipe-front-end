<script setup lang="ts">
import { SendHorizontal, Trash2 } from 'lucide-vue-next'
import { nextTick, onMounted, ref, watch } from 'vue'
import { play } from '../../design-system/sound'
import type { RoomConnection } from '../../games/core/connection'
import UserAvatar from '../common/UserAvatar.vue'

const props = defineProps<{ conn: RoomConnection }>()
const QUICK = ['快点出牌呀', '好手气！', '承让了', '再来一局', '等我一下', '漂亮']
const EMOTES = ['👍', '😂', '😱', '🎉', '🤔', '😭', '❤️', '🔥']
const text = ref('')
const list = ref<HTMLElement | null>(null)
function send(value: string, emote = false) {
  const clean = value.trim()
  if (!clean) return
  if (props.conn.send({ t: 'chat', text: clean, emote })) { if (!emote && value === text.value) text.value = ''; play('pop') }
}
const bottom = () => nextTick(() => { if (list.value) list.value.scrollTop = list.value.scrollHeight })
watch(() => props.conn.chat.at(-1)?.id, bottom) // 满 120 条后长度不再变化，要看最后一条
onMounted(bottom)
</script>

<template>
  <div class="chat">
    <div ref="list" class="log" aria-live="polite">
      <p v-if="!conn.chat.length" class="none">还没有人说话</p>
      <!-- 聊天一律按纯文本渲染 -->
      <div v-for="m in conn.chat" :key="m.id" class="msg" :class="{ mine: m.from === conn.room.you, emote: m.emote }">
        <UserAvatar role="user" :avatar-url="m.avatar" :size="26" />
        <div><small>{{ m.name }}</small><span>{{ m.text }}</span></div>
      </div>
    </div>
    <div class="emotes"><button v-for="e in EMOTES" :key="e" type="button" data-silent :aria-label="`发送表情 ${e}`" @click="send(e, true)">{{ e }}</button></div>
    <div class="quick"><button v-for="q in QUICK" :key="q" type="button" class="chip" data-silent @click="send(q)">{{ q }}</button></div>
    <form @submit.prevent="send(text)">
      <input v-model="text" class="input" maxlength="200" placeholder="说点什么" aria-label="聊天内容" enterkeyhint="send" />
      <button class="icon-button" type="submit" aria-label="发送" :disabled="!text.trim()"><SendHorizontal :size="19" /></button>
      <button v-if="conn.isHost" class="icon-button" type="button" aria-label="清空聊天" @click="conn.send({ t: 'clearchat' })"><Trash2 :size="17" /></button>
    </form>
  </div>
</template>

<style scoped>
.chat { display: flex; flex-direction: column; min-height: 0; height: 100%; gap: 12px; }
.log { flex: 1; min-height: 120px; overflow: auto; display: grid; align-content: start; gap: 15px; }
.none { padding: 18px 0; text-align: center; font-size: 13px; color: var(--text-faint); }
.msg { display: flex; gap: 11px; }
.msg small { display: block; font-size: 11.5px; color: var(--text-faint); line-height: 1.4; }
.msg span { display: inline-block; padding: 8px 14px; border-radius: 4px 14px 14px 14px; background: var(--surface-3); color: var(--text-h); font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.mine { flex-direction: row-reverse; text-align: right; }
.mine span { border-radius: 14px 4px 14px 14px; background: var(--accent-bg); text-align: left; }
.emote span { padding: 0; background: none; font-size: 30px; line-height: 1.2; }
.emotes { display: flex; justify-content: space-between; }
.emotes button { width: 34px; height: 36px; padding: 0; border: 0; border-radius: 10px; background: none; font-size: 20px; transition: transform .34s var(--ease-spring); }
.emotes button:active { transform: scale(1.35); }
.quick { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
.quick .chip { flex: none; min-height: 32px; padding: 0 11px; font-size: 13px; }
form { display: flex; align-items: center; gap: 2px; }
form .input { min-height: 42px; }
form button:disabled { opacity: .35; }
</style>
