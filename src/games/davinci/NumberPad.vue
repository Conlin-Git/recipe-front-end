<script setup lang="ts">
/** 数字盘：猜数字，或给这块牌记笔记。灰掉的数字下面写着为什么不可能。 */
import { Pencil, Target, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'
import { COLOR_NAMES, faceName, JOKER, tileName, type Block, type Color } from './rules'

const props = defineProps<{ /** 谁的牌 */ who: string; /** 第几块 */ order: number; c: Color; blocks: Array<Block | null>; notes: number[]; canGuess: boolean; /** 现在不能猜的原因 */ reason: string }>()
const emit = defineEmits<{ guess: [n: number]; note: [n: number]; wipe: []; close: [] }>()
const mode = ref<'guess' | 'note'>(props.canGuess ? 'guess' : 'note')
const picked = ref<number | null>(null)
watch(() => props.canGuess, (can) => { if (!can) { mode.value = 'note'; picked.value = null } })
watch(() => [props.who, props.order], () => { picked.value = null; if (props.canGuess) mode.value = 'guess' })
const open = computed(() => props.blocks.filter((b) => !b).length)
function press(n: number) {
  if (props.blocks[n]) { play('error'); return }
  play('tick')
  if (mode.value === 'note') emit('note', n)
  else picked.value = picked.value === n ? null : n
}
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') emit('close') }
onMounted(() => addEventListener('keydown', onKey))
onBeforeUnmount(() => removeEventListener('keydown', onKey))
</script>

<template>
  <section class="pad" role="dialog" :aria-label="`${who}的第 ${order} 块${COLOR_NAMES[c]}牌`">
    <header>
      <p class="whose"><b>{{ who }}</b><span>第 {{ order }} 块</span></p>
      <div class="modes" role="group" aria-label="数字盘用途">
        <button type="button" :aria-pressed="mode === 'guess'" :aria-disabled="!canGuess" :data-tip="canGuess ? undefined : reason" data-tip-tap @click="canGuess && (mode = 'guess')"><Target :size="15" />猜</button>
        <button type="button" :aria-pressed="mode === 'note'" @click="mode = 'note'; picked = null"><Pencil :size="14" />笔记</button>
      </div>
      <button type="button" class="shut" aria-label="关闭数字盘" @click="emit('close')"><X :size="19" /></button>
    </header>
    <div class="keys" :class="[c ? 'pale' : 'dark', { odd: blocks.length > 12 }]">
      <button v-for="(why, n) in blocks" :key="n" type="button" class="key" :class="{ off: why, set: mode === 'guess' ? picked === n : notes.includes(n) }" :data-n="n" :aria-disabled="!!why" :aria-pressed="mode === 'guess' ? picked === n : notes.includes(n)" :aria-label="`${faceName(n)}${why ? `，${why}` : ''}`" @click="press(n)">
        <b>{{ n === JOKER ? '–' : n }}</b><small v-if="why">{{ why }}</small><i v-else-if="mode === 'guess' && notes.includes(n)" />
      </button>
    </div>
    <footer>
      <template v-if="mode === 'guess'"><p>还有 {{ open }} 种可能</p><UiButton variant="primary" :disabled="picked === null" @click="picked !== null && emit('guess', picked)">{{ picked === null ? '先选一个数字' : `就猜${tileName(c, picked)}` }}</UiButton></template>
      <template v-else><p>记下你怀疑的数字，只有你看得到</p><UiButton :disabled="!notes.length" @click="emit('wipe')">清空</UiButton></template>
    </footer>
  </section>
</template>

<style scoped>
.pad { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; box-sizing: border-box; padding: 7px 12px 10px; border: 1.5px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); animation: pad-in .28s var(--ease-spring) backwards; }
@keyframes pad-in { from { transform: translateY(18px) scale(.96); opacity: 0; } }
header, footer { display: flex; align-items: center; gap: 8px; }
.whose { flex: 1; display: flex; gap: 6px; min-width: 0; padding-left: 4px; color: var(--text-h); font-size: 14.5px; line-height: 1.5; white-space: nowrap; }
.whose b { overflow: hidden; font-weight: 650; text-overflow: ellipsis; } .whose span { flex: none; }
.modes { flex: none; display: flex; padding: 2px; border-radius: 12px; background: var(--surface-2); }
.modes button { display: flex; align-items: center; gap: 4px; min-width: 48px; height: 40px; padding: 0 11px; border: 0; border-radius: 10px; background: none; color: var(--text); font-size: 13px; font-weight: 600; }
.modes [aria-pressed='true'] { background: var(--surface); color: var(--accent); box-shadow: var(--shadow-1); }
.modes [aria-disabled='true'] { opacity: .45; }
.shut { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 12px; background: none; color: var(--text); }
.shut:hover { background: var(--surface-3); color: var(--text-h); }
.keys { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 7px 5px; }
.odd { grid-template-columns: repeat(7, minmax(0, 1fr)); }
.key { position: relative; display: grid; align-content: center; justify-items: center; min-width: 0; height: var(--key, 45px); padding: 0; border: 0; border-radius: 10px; font-family: Palatino, 'Palatino Linotype', 'Times New Roman', serif; font-variant-numeric: lining-nums tabular-nums; line-height: 1; transition: transform .2s var(--ease-spring), box-shadow .2s; }
.key b { font-size: 21px; }
.dark .key { background: linear-gradient(158deg, #5c5046, #3b322b 40%, #2a231d); color: #fdf0d2; text-shadow: 0 -1px 0 #0d0b09; box-shadow: inset 0 0 0 1.5px #211b16, inset 0 3px 0 #8c7d6c66, 0 3px 0 #171210; }
/* 深色主题里黑键要和面板拉开 */
[data-theme='dark'] .dark .key { box-shadow: inset 0 0 0 1.5px #8c7d6c, 0 3px 0 #0d0b09; }
.pale .key { background: linear-gradient(158deg, #fffdf7, #f8f0e0 48%, #ebdfc8); color: #211b16; text-shadow: 0 1px 0 #fffdf7; box-shadow: inset 0 0 0 1.5px #211b16, 0 3px 0 #d6c4a0; }
[data-theme='dark'] .pale .key { background: linear-gradient(158deg, #efe6d5, #e4d9c4 48%, #d3c5a9); }
.key:active { transform: translateY(2px) scale(.97); }
[data-theme] .keys .off { background: var(--surface-2); box-shadow: inset 0 0 0 1.5px var(--border); color: var(--text); text-shadow: none; cursor: not-allowed; }
.off b { font-size: 16px; opacity: .6; } .off small { margin-top: 3px; font-family: var(--sans); font-size: 11px; line-height: 1.1; }
[data-theme] .keys .set { transform: translateY(-3px); box-shadow: 0 0 0 3px var(--accent), 0 6px 14px -3px var(--accent); }
.key i { position: absolute; top: 5px; right: 5px; width: 7px; height: 7px; border-radius: 50%; background: #d99a35; }
footer p { flex: 1; padding-left: 4px; font-size: 13px; line-height: 1.4; }
</style>
