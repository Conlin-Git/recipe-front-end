<script setup lang="ts">
/** 隐藏终端：秘籍触发。输出全部是纯文本。 */
import { nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { pullSlot } from '../../api/life'
import { earn } from '../../composables/useAchievements'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import { toggleTheme } from '../../design-system/theme'
import { GAMES } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import BaseDialog from '../common/BaseDialog.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const auth = useAuthStore()
const lines = ref<Array<{ text: string; own?: boolean }>>([])
const input = ref('')
const busy = ref(false)
const history: string[] = []
let cursor = 0
const screen = ref<HTMLElement | null>(null)
const field = ref<HTMLInputElement | null>(null)
const print = (...text: string[]) => { lines.value.push(...text.map((t) => ({ text: t }))); void nextTick(() => screen.value?.scrollTo({ top: screen.value.scrollHeight })) }

const BANNER = [' _____  _    ____  _     _____ ', '|_   _|/ \\  | __ )| |   | ____|', '  | | / _ \\ |  _ \\| |   |  _|  ', '  | |/ ___ \\| |_) | |___| |___ ', '  |_/_/   \\_\\____/|_____|_____|', '', '方桌终端 1.0，输入 help 看看能做什么']
const started = Date.now()
const COMMANDS: Record<string, { help: string; run: (arg: string) => void | Promise<void> }> = {
  help: { help: '列出命令', run: () => print(...Object.entries(COMMANDS).map(([name, c]) => `${name.padEnd(9)}${c.help}`)) },
  whoami: { help: '我是谁', run: () => print(auth.user ? `${auth.user.nickname || auth.user.username}，${new Date(auth.user.created_at).toLocaleDateString('zh-CN')} 起就在这儿了` : '一位还没登录的访客') },
  eat: {
    help: '随机吃点什么', run: async () => {
      if (!auth.isLoggedIn) return print('登录以后才开火')
      try { const r = await pullSlot('', '', []); print(`今天就吃：${r.title}`, `用料：${r.ingredients.filter((i) => !i.staple).map((i) => i.name).slice(0, 6).join('、')}`) } catch { print('厨房没有回应，再试一次') }
    },
  },
  play: {
    help: 'play 游戏名，直接开玩', run: (arg) => {
      if (!arg) return print(...GAMES.map((g) => `${g.id.padEnd(12)}${g.name}`))
      const game = GAMES.find((g) => g.id === arg.toLowerCase() || g.name.includes(arg))
      if (!game) return print(`没有叫“${arg}”的游戏，输入 play 看列表`)
      print(`正在启动 ${game.name}`)
      setTimeout(() => { emit('close'); void router.push(`/games/${game.id}`) }, 500)
    },
  },
  party: { help: '撒点彩带', run: () => { print('好耶'); void celebrate('rain'); play('win') } },
  theme: { help: '切换明暗', run: () => { toggleTheme(); print('换好了') } },
  uptime: { help: '你已经玩了多久', run: () => print(`这个终端开了 ${Math.floor((Date.now() - started) / 1000)} 秒`) },
  clear: { help: '清屏', run: () => { lines.value = [] } },
  exit: { help: '关掉终端', run: () => emit('close') },
}
async function submit() {
  const raw = input.value.trim()
  input.value = ''
  if (!raw || busy.value) return
  history.push(raw)
  cursor = history.length
  lines.value.push({ text: raw, own: true })
  play('key')
  const [name = '', ...rest] = raw.split(/\s+/)
  const command = Object.hasOwn(COMMANDS, name.toLowerCase()) ? COMMANDS[name.toLowerCase()] : null
  busy.value = true
  if (command) { await command.run(rest.join(' ')); void earn('terminal') } else if (name === 'sudo') print('这里没有管理员，只有厨师'); else print(`不认识“${name.slice(0, 20)}”，输入 help 看看`)
  busy.value = false
  void nextTick(() => { screen.value?.scrollTo({ top: screen.value.scrollHeight }); field.value?.focus() })
}
function recall(step: number) { cursor = Math.max(0, Math.min(history.length, cursor + step)); input.value = history[cursor] ?? '' }
onMounted(() => print(...BANNER))
</script>

<template>
  <BaseDialog :open="open" title="终端" wide @close="emit('close')">
    <div class="crt" @click="field?.focus()">
      <div ref="screen" class="screen" aria-live="polite"><p v-for="(l, i) in lines" :key="i" :class="{ own: l.own }">{{ l.own ? `> ${l.text}` : l.text || ' ' }}</p></div>
      <form @submit.prevent="submit"><span aria-hidden="true">&gt;</span><input ref="field" v-model="input" autofocus maxlength="60" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="命令" enterkeyhint="go" @keydown.up.prevent="recall(-1)" @keydown.down.prevent="recall(1)" @input="play('key')" /></form>
    </div>
  </BaseDialog>
</template>

<style scoped>
.crt { position: relative; overflow: hidden; display: flex; flex-direction: column; height: min(58dvh, 440px); padding: 18px 20px; border-radius: 18px; background: radial-gradient(ellipse at center, #0b2413, #04100a); color: #5dff9b; font: 15px/1.6 var(--mono); text-shadow: 0 0 7px #2bff7a80; }
.crt::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(0deg, #0000 0 2px, #0003 2px 3px); pointer-events: none; }
.screen { flex: 1; min-height: 0; overflow: auto; scrollbar-width: none; } .screen p { white-space: pre-wrap; overflow-wrap: anywhere; } .own { color: #c9ffdd; }
form { display: flex; gap: 9px; } input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: inherit; font: inherit; font-size: 16px; text-shadow: inherit; caret-color: #5dff9b; }
@media (max-width: 640px) { .crt { padding: 14px; font-size: 13px; } }
</style>
