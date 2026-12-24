<script setup lang="ts">
/** 开局：5 张鸟卡和 5 个食物一共留 5 件，再选 1 张奖励卡。 */
import { Check } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'
import BirdCard from './BirdCard.vue'
import { birdOf, BONUSES, FOODS, HAND } from './data'
import FoodIcon from './FoodIcon.vue'
import type { Side, WingAction } from './rules'
import { powerLong, TINT } from './text'

defineProps<{ side: Side; busy: boolean }>()
const emit = defineEmits<{ keep: [action: WingAction]; look: [card: number] }>()
const birds = ref<number[]>([])
const foods = ref<number[]>([0, 1, 2, 3, 4])
const bonus = ref<number | null>(null)
const total = computed(() => birds.value.length + foods.value.length)
const flip = (list: number[], x: number) => (list.includes(x) ? list.filter((v) => v !== x) : [...list, x])
function bird(card: number) { birds.value = flip(birds.value, card); play('tick') }
function food(f: number) { foods.value = flip(foods.value, f); play('tick') }
const say = computed(() => (total.value > HAND ? `多了 ${total.value - HAND} 件：再放弃一些鸟卡或食物` : total.value < HAND ? `还能再留 ${HAND - total.value} 件` : bonus.value === null ? '再选 1 张奖励卡' : `留 ${birds.value.length} 张鸟卡、${foods.value.length} 个食物`))
</script>

<template>
  <section class="opening" data-opening>
    <header><h2>选好开局的 5 件</h2><p>每留 1 张鸟卡，就要放弃 1 个食物。以后缺哪种食物，可以用任意 2 个顶 1 个。</p></header>
    <div class="scroll">
      <div class="deal"><div v-for="c in side.hand" :key="c" class="cell"><button type="button" class="pick" :class="{ on: birds.includes(c) }" :data-keep-bird="c" :aria-pressed="birds.includes(c)" :aria-label="`${birdOf(c).name}，${birdOf(c).points} 分`" :data-tip="`${birdOf(c).name} · ${TINT[birdOf(c).tint]}|${powerLong(birdOf(c))}`" @click="bird(c)"><BirdCard :card="c" /><Check v-if="birds.includes(c)" class="tick" :size="15" /></button><button type="button" class="look" @click="emit('look', c)">看详情</button></div></div>
      <div class="foods"><button v-for="(name, f) in FOODS" :key="f" type="button" class="food-pick" :class="{ on: foods.includes(f) }" :data-keep-food="f" :aria-pressed="foods.includes(f)" @click="food(f)"><FoodIcon :food="f" />{{ name }}</button></div>
      <div class="bonus"><button v-for="b in side.offer" :key="b" type="button" class="bonus-pick" :class="{ on: bonus === b }" :data-keep-bonus="b" :aria-pressed="bonus === b" @click="bonus = b; play('tick')"><b>{{ BONUSES[b - 1]!.name }}</b><small>{{ BONUSES[b - 1]!.text }}</small></button></div>
    </div>
    <footer><p aria-live="polite"><b class="num" :class="{ over: total > HAND }">{{ total }}/{{ HAND }}</b>{{ say }}</p><UiButton variant="primary" data-keep-go :disabled="total !== HAND || bonus === null || busy" @click="emit('keep', { type: 'keep', birds, foods, bonus: bonus! })">就这样开始</UiButton></footer>
  </section>
</template>

<style scoped>
.opening { display: flex; flex-direction: column; gap: 12px; width: min(860px, 100%); height: 100%; max-height: 640px; margin: auto; padding: 16px 20px; border: 1.5px solid var(--border); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-2); }
h2 { font-size: 18px; color: var(--text-h); }
header p { margin-top: 3px; font-size: 13.5px; line-height: 1.5; color: var(--text); }
.scroll { flex: 1; display: grid; align-content: space-evenly; gap: 14px; min-height: 0; overflow-y: auto; padding: 4px; }
.deal { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
.cell { display: grid; gap: 4px; }
.pick { position: relative; height: 188px; padding: 0; border: 0; border-radius: 11px; background: none; outline: 3px solid transparent; outline-offset: 2px; transition: transform .28s var(--ease-spring), outline-color .2s; }
.pick.on { outline-color: var(--accent); transform: translateY(-3px); }
.tick { position: absolute; right: 50%; top: 6px; padding: 3px; width: 23px; height: 23px; border-radius: 50%; z-index: 3; background: var(--accent-solid); box-shadow: 0 0 0 1.5px var(--ivory); color: var(--on-accent); translate: 50% 0; }
.look { min-height: 40px; border: 0; border-radius: 9px; background: none; color: var(--text); font-size: 12.5px; }
.foods { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
.food-pick { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; border: 2px solid var(--border-strong); border-radius: 13px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text); font-size: 14px; opacity: .6; transition: opacity .2s, border-color .2s; --food: 26px; }
.food-pick.on { border-color: var(--accent); color: var(--text-h); opacity: 1; }
.bonus { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.bonus-pick { display: grid; gap: 3px; min-height: 58px; padding: 9px 14px; border: 2px solid var(--border-strong); border-radius: 13px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); text-align: left; }
.food-pick:active, .bonus-pick:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
.bonus-pick.on { border-color: var(--accent); background: var(--accent-bg); }
.bonus-pick b { font-size: 14.5px; color: var(--text-h); } .bonus-pick small { font-size: 12.5px; line-height: 1.45; color: var(--text); }
footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
footer p { font-size: 14px; line-height: 1.4; color: var(--text-h); } footer b { margin-right: 9px; font-size: 17px; } .over { color: var(--danger); }
@container (max-width: 560px) {
  .opening { gap: 8px; padding: 10px 11px; border-radius: 15px; }
  h2 { font-size: 16px; } header p { font-size: 12.5px; }
  .scroll { gap: 10px; align-content: start; padding: 3px; }
  .deal { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; } .pick { height: 134px; } .look { font-size: 12px; margin-top: -2px; min-height: 40px; }
  .foods { gap: 6px; } .food-pick { flex-direction: column; gap: 1px; min-height: 50px; font-size: 12px; --food: 22px; }
  .bonus { gap: 7px; } .bonus-pick { padding: 8px 10px; }
}
@container (max-height: 420px) and (min-width: 561px) {
  .opening { gap: 6px; padding: 8px 12px; } header { display: flex; align-items: baseline; gap: 12px; } h2 { flex: none; font-size: 15px; } header p { margin: 0; overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
  .scroll { gap: 8px; align-content: start; } .pick { height: 116px; } .deal, .foods { gap: 8px; } .food-pick { min-height: 40px; --food: 20px; } .bonus-pick { min-height: 48px; padding: 5px 12px; }
}
</style>
