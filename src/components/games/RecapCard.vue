<script setup lang="ts">
/** 回桌小结：离开了多久、桌上走了几手、谁加了几分、AI 替了几手。九秒自己收。 */
import { X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted } from 'vue'
import type { Recap } from '../../games/core/keeper'

const props = defineProps<{ recap: Recap }>()
const emit = defineEmits<{ close: [] }>()
const spent = computed(() => { const s = Math.round(props.recap.ms / 1000); return s < 60 ? `${s} 秒` : `${Math.floor(s / 60)} 分${s % 60 ? ` ${s % 60} 秒` : '钟'}` })
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const others = computed(() => [...props.recap.gains].filter((g) => !g.me).sort((a, b) => Math.abs(b.by) - Math.abs(a.by)).slice(0, 3).map((g) => `${g.name} ${signed(g.by)}`).join('、'))
const mine = computed(() => { const by = props.recap.gains.find((g) => g.me)?.by; return props.recap.covers ? `AI 替你走了 ${props.recap.covers} 手${by ? `，你 ${signed(by)}` : ''}` : by ? `你 ${signed(by)}` : '没有错过你的回合' })
let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => { timer = setTimeout(() => emit('close'), 9000) })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="recap" role="status"><div><b>离开了 {{ spent }}，桌上走了 {{ recap.moves }} 手</b><small>{{ [others, mine].filter(Boolean).join('；') }}</small></div><button class="icon-button" type="button" aria-label="知道了" @click="emit('close')"><X :size="18" /></button></div>
</template>

<style scoped>
.recap { position: absolute; z-index: 19; top: 10px; left: 50%; display: flex; align-items: center; gap: 10px; width: min(420px, calc(100% - 20px)); padding: 10px 8px 11px 15px; border: 1.5px solid var(--border-strong); border-radius: 15px; background: var(--surface); box-shadow: var(--shadow-float); transform: translateX(-50%); animation: recap-in .36s var(--ease-spring); }
.recap div { flex: 1; min-width: 0; } b { display: block; color: var(--text-h); font-size: 14px; font-weight: 800; line-height: 1.45; } small { display: block; font-size: 12.5px; line-height: 1.55; }
@keyframes recap-in { from { opacity: 0; transform: translateX(-50%) translateY(-14px); } }
</style>
