<script setup lang="ts">
/** 手账目录：有留言的页一点就到；拨书口像拇指刷过去；也能直接输页码。 */
import { computed, ref, watch } from 'vue'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'
import { pageLabel, TOTAL_JOURNAL_PAGES as TOTAL } from './journalAssets'

const props = defineProps<{ open: boolean; page: number; /** 正翻开的页 */ shown: number[]; counts: Record<number, number> }>()
const emit = defineEmits<{ close: []; go: [page: number] }>()
const written = computed(() => Object.entries(props.counts).map(([p, n]) => [Number(p), n] as const).filter(([, n]) => n > 0).sort((a, b) => a[0] - b[0]))
const scrub = ref(1)
/** 用手拨，松开就翻过去；用方向键拨，一格一格走，按回车才翻 */
const byHand = ref(false)
const typed = ref<string | number>('')
watch(() => props.open, (open) => { if (open) { scrub.value = props.page; typed.value = ''; byHand.value = false } }, { immediate: true })
function go(page: number) { emit('close'); emit('go', page) }
function release() { if (byHand.value) { byHand.value = false; go(scrub.value) } }
function jump() {
  const page = Number(typed.value)
  if (typed.value !== '' && Number.isInteger(page) && page >= 1 && page <= TOTAL) go(page)
  else toast.error(`请输入 1 到 ${TOTAL} 之间的页码`)
}
</script>

<template>
  <BaseDialog :open="open" icon="book" title="手账目录（共 100 页）" @close="emit('close')">
    <div class="jump">
      <h3>已有留言的页</h3>
      <div v-if="written.length" class="pages"><button v-for="[p, n] in written" :key="p" type="button" class="num" :class="{ on: shown.includes(p) }" :aria-label="`第 ${p} 页，${n} 张`" :aria-current="shown.includes(p) ? 'page' : undefined" @click="go(p)">P.{{ pageLabel(p) }}<b>{{ n }}</b></button></div>
      <p v-else>整本手账还空着，翻到哪页都能贴第一张。</p>
      <h3><label for="journal-scrub">拨书口</label><output class="num" for="journal-scrub">第 {{ scrub }} 页<template v-if="counts[scrub]"> · {{ counts[scrub] }} 张</template></output></h3>
      <input id="journal-scrub" v-model.number="scrub" type="range" min="1" :max="TOTAL" :aria-valuetext="`第 ${scrub} 页`" data-silent @pointerdown="byHand = true" @input="play('tick')" @change="release" @pointercancel="byHand = false" @keydown="byHand = false" @keydown.enter.prevent="go(scrub)" />
      <form @submit.prevent="jump"><input v-model="typed" class="input" type="number" inputmode="numeric" min="1" :max="TOTAL" :placeholder="`输入 1–${TOTAL} 页码`" aria-label="页码" enterkeyhint="go" /><UiButton type="submit" variant="primary">翻到该页</UiButton></form>
    </div>
  </BaseDialog>
</template>

<style scoped>
.jump { display: grid; gap: 12px; } h3 { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; font-weight: 700; } output { color: var(--accent); }
.pages { display: flex; flex-wrap: wrap; gap: 8px; max-height: 176px; padding: 2px; overflow-y: auto; }
.pages button { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 7px 0 10px; border: 1.5px solid var(--border-strong); border-radius: 10px; background: var(--surface-2); color: var(--text-h); font-size: 12.5px; font-weight: 700; } .pages b { min-width: 19px; padding: 1px 5px; border-radius: 99px; background: var(--accent-soft); color: var(--accent); font-size: 11px; text-align: center; } .pages .on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
input[type='range'] { width: 100%; height: 32px; accent-color: var(--accent); touch-action: none; }
form { display: flex; gap: 9px; } form .input { flex: 1; min-width: 0; }
</style>
