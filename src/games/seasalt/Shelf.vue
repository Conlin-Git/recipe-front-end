<script setup lang="ts">
/** 翻看弃牌堆：平时只看；打出螃蟹对之后挑一张拿走。 */
import { Check, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'
import { kindOf, nameOf, noteOf } from './data'
import SeaCard from './SeaCard.vue'

const props = defineProps<{ piles: number[][]; dig: boolean; /** 拿走后牌面分加多少 */ gainOf: (card: number) => number }>()
const emit = defineEmits<{ take: [card: number]; close: [] }>()
const picked = ref<number | null>(null)
const sides = computed(() => props.piles.map((pile, i) => ({ name: i ? '右边的弃牌堆' : '左边的弃牌堆', cards: [...pile].reverse() })))
function tap(card: number) {
  if (props.dig && picked.value === card) { emit('take', card); return }
  picked.value = card
  play('tick')
}
</script>

<template>
  <div class="veil" @click.self="!dig && emit('close')">
    <section class="shelf" role="dialog" :aria-label="dig ? '挑一张弃牌拿走' : '翻看弃牌堆'">
      <header><div><h3>{{ dig ? '螃蟹对：挑 1 张拿走' : '翻看弃牌堆' }}</h3><p>每堆第一张是堆顶。{{ dig ? '两堆里任选一张。' : '所有人都能看。' }}</p></div><button v-if="!dig" type="button" class="shut" aria-label="关闭" @click="emit('close')"><X :size="19" /></button></header>
      <div class="rows">
        <div v-for="side in sides" :key="side.name" class="row">
          <h4>{{ side.name }}<small>{{ side.cards.length }} 张</small></h4>
          <p v-if="!side.cards.length" class="none">空的</p>
          <div v-else class="spread"><button v-for="c in side.cards" :key="c" type="button" :data-dig="c" :aria-pressed="picked === c" @click="tap(c)"><SeaCard :card="c" lift plain :picked="picked === c" /><i v-if="dig && gainOf(c)" class="plus">+{{ gainOf(c) }}</i></button></div>
        </div>
      </div>
      <footer><p>{{ picked === null ? (dig ? '点一张牌，右上角是拿走后牌面分增加多少' : '点一张牌看说明') : `${nameOf(picked)}：${noteOf(kindOf(picked))}` }}</p><UiButton v-if="dig" variant="primary" :disabled="picked === null" @click="picked !== null && emit('take', picked)"><Check :size="17" />拿走</UiButton></footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: absolute; z-index: 22; inset: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; padding: 10px; background: color-mix(in srgb, var(--canvas) 60%, transparent); }
.shelf { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 10px; width: min(640px, 100%); max-height: 100%; padding: 14px 16px; border: 1.500px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); }
header { display: flex; gap: 12px; } header > div { flex: 1; } h3 { font-size: 16.500px; line-height: 1.4; } header p { font-size: 13px; line-height: 1.5; }
.shut { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 12px; background: var(--surface-2); color: var(--text); }
.rows { display: grid; align-content: start; gap: 14px; min-height: 0; padding: 2px 4px 6px; overflow-y: auto; }
h4 { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; color: var(--text-h); font-size: 13.500px; font-weight: 650; } h4 small { color: var(--text); font-size: 12px; font-weight: 500; }
.none { padding: 10px 0; color: var(--text); font-size: 13px; }
.spread { display: grid; grid-template-columns: repeat(auto-fill, minmax(60px, 1fr)); gap: 12px 10px; max-width: 100%; } .spread button { position: relative; max-width: 82px; padding: 0; border: 0; background: none; }
.plus { position: absolute; right: -5px; top: -7px; z-index: 1; min-width: 26px; padding: 0 5px; border-radius: 9px; border: 1px solid #211b16; background: #2d7353; color: var(--ivory); font-size: 12px; font-style: normal; font-weight: 750; line-height: 19px; }
footer { display: flex; align-items: center; gap: 12px; min-height: 46px; } footer p { flex: 1; min-width: 0; color: var(--text-h); font-size: 13px; line-height: 1.5; }
@media (prefers-reduced-motion: no-preference) { .veil { animation: veil .2s backwards; } .shelf { animation: arrive .32s var(--ease-spring) backwards; } }
@keyframes veil { from { opacity: 0; } } @keyframes arrive { from { opacity: 0; transform: translateY(18px) scale(.96); } }
@container (max-height: 400px) { .veil { padding: 6px; } .shelf { gap: 6px; padding: 8px 12px; } .rows { grid-template-columns: 1fr 1fr; } header p { display: none; } .shut { height: 34px; } footer { min-height: 40px; } }
</style>
