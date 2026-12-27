<script setup lang="ts">
/** 打出一张鸟卡：选栖息地、配食物、选从哪几只鸟身上取蛋。默认配好最省的付法。 */
import { Minus, Plus } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'
import BirdDetail from './BirdDetail.vue'
import { birdOf, EGG_COST, FOODS, HABITATS } from './data'
import EggIcon from './EggIcon.vue'
import FoodIcon from './FoodIcon.vue'
import { cheapest, owed, perchAt, pickEggs, playProblem, slotOf, sum, type Side, type WingAction } from './rules'

const props = defineProps<{ supplyRow?: number; card: number; side: Side; /** 现在能不能打，不能时写原因 */ blocked: string; only: number | null }>()
const emit = defineEmits<{ play: [action: WingAction] }>()
const bird = computed(() => birdOf(props.card))
const reasonOf = (row: number) => (props.only !== null && row !== props.only ? '这次只能打到刚才那一排' : playProblem(props.side, props.card, row))
const row = ref<number | null>(null)
const food = ref([0, 0, 0, 0, 0])
const eggs = ref<number[]>([])
const supply = ref<number | null>(null)
const surplus = computed(() => FOODS.flatMap((name, f) => props.side.food[f]! > food.value[f]! ? [{ f, name }] : []))
watch(food, () => { supply.value = null })
function choose(r: number) {
  supply.value = null
  row.value = r
  food.value = cheapest(bird.value.cost, props.side.food) ?? [0, 0, 0, 0, 0]
  eggs.value = pickEggs(props.side, EGG_COST[props.side.rows[r]!.length] ?? 0) ?? []
}
watch(() => [props.card, props.side], () => { const open = bird.value.homes.filter((r) => !reasonOf(r)); if (open.length) choose(row.value !== null && open.includes(row.value) ? row.value : open[0]!); else row.value = null }, { immediate: true })
const need = computed(() => (row.value === null ? 0 : EGG_COST[props.side.rows[row.value]!.length] ?? 0))
const left = computed(() => owed(bird.value.cost, food.value))
const nests = computed(() => props.side.rows.flatMap((r, y) => r.flatMap((p, x) => (p.eggs ? [{ slot: slotOf(y, x), name: birdOf(p.card).name, eggs: p.eggs }] : []))))
const taken = (slot: number) => eggs.value.filter((x) => x === slot).length
function pay(f: number, d: number) { const n = food.value[f]! + d; if (n < 0 || n > props.side.food[f]!) return; food.value = food.value.map((v, i) => (i === f ? n : v)); play('tick') }
function egg(slot: number, d: number) {
  if (d > 0) {
    if (taken(slot) >= (perchAt(props.side, slot)?.eggs ?? 0)) return
    // 已经够数时，换掉最早选的那颗
    eggs.value = [...(eggs.value.length >= need.value ? eggs.value.slice(1) : eggs.value), slot]
  } else { const i = eggs.value.indexOf(slot); if (i >= 0) eggs.value = eggs.value.filter((_, k) => k !== i) }
  play('tick')
}
const problem = computed(() => {
  if (props.blocked) return props.blocked
  if (row.value === null) return '现在哪一排都放不了，原因写在上面'
  if (left.value > 0) return `食物还差 ${left.value} 个`
  if (left.value < 0) return `食物多付了 ${-left.value} 个`
  return eggs.value.length < need.value ? `还要选 ${need.value - eggs.value.length} 颗蛋` : ''
})
const swapped = computed(() => left.value === 0 && sum(food.value) > bird.value.cost.length)
function submit() { if (!problem.value && row.value !== null) emit('play', { type: 'play', card: props.card, row: row.value, food: [...food.value], eggs: [...eggs.value], ...(row.value === props.supplyRow && supply.value !== null ? { supply: supply.value } : {}) }) }
</script>

<template>
  <div class="panel-play">
    <BirdDetail :card="card" />
    <section>
      <h3>放到哪一排</h3>
      <div class="rows"><button v-for="r in bird.homes" :key="r" type="button" class="place" :class="[`p${r}`, { on: row === r }]" :disabled="!!reasonOf(r)" :aria-pressed="row === r" @click="choose(r); play('tick')"><b>{{ HABITATS[r] }}</b><small>{{ reasonOf(r) ?? (EGG_COST[side.rows[r]!.length] ? `第 ${side.rows[r]!.length + 1} 格，付 ${EGG_COST[side.rows[r]!.length]} 颗蛋` : '第 1 格，不用付蛋') }}</small></button></div>
    </section>
    <template v-if="row !== null">
      <section>
        <h3>付食物<small>{{ swapped ? '缺的食物用 2 个顶 1 个' : '已配好最省的付法，可以改' }}</small></h3>
        <div class="foods"><div v-for="(name, f) in FOODS" :key="f" class="pay" :class="{ none: !side.food[f] }"><FoodIcon :food="f" /><span class="num">{{ food[f] }}<small>/{{ side.food[f] }}</small></span><span class="keys"><button type="button" :aria-label="`少付 1 个${name}`" :disabled="!food[f]" @click="pay(f, -1)"><Minus :size="15" /></button><button type="button" :aria-label="`多付 1 个${name}`" :disabled="food[f]! >= side.food[f]!" @click="pay(f, 1)"><Plus :size="15" /></button></span></div></div>
      </section>
      <section v-if="row === supplyRow && left === 0">
        <h3>迁徙补给<small>{{ surplus.length ? '从余粮里选一份储存，或直接打出' : '没有余粮，打出后移除标记' }}</small></h3>
        <div class="rows"><UiButton v-for="x in surplus" :key="x.f" size="sm" :aria-pressed="supply === x.f" :variant="supply === x.f ? 'primary' : 'secondary'" @click="supply = supply === x.f ? null : x.f">{{ x.name }}</UiButton></div>
      </section>
      <section v-if="need">
        <h3>从谁身上取 {{ need }} 颗蛋<small class="num">已选 {{ eggs.length }} / {{ need }}</small></h3>
        <div class="nests"><div v-for="x in nests" :key="x.slot" class="nest-row"><EggIcon /><b>{{ x.name }}</b><span class="num">{{ x.eggs - taken(x.slot) }} 颗</span><span class="keys"><button type="button" :aria-label="`${x.name}少取 1 颗`" :disabled="!taken(x.slot)" @click="egg(x.slot, -1)"><Minus :size="15" /></button><i class="num">{{ taken(x.slot) }}</i><button type="button" :aria-label="`${x.name}多取 1 颗`" :disabled="taken(x.slot) >= x.eggs" @click="egg(x.slot, 1)"><Plus :size="15" /></button></span></div></div>
      </section>
    </template>
    <footer><p>{{ problem || `打到${HABITATS[row!]}，得 ${bird.points} 分` }}</p><UiButton variant="primary" data-play-confirm :disabled="!!problem" @click="submit">打出</UiButton></footer>
  </div>
</template>

<style scoped>
.panel-play { display: grid; gap: 18px; }
h3 { display: flex; align-items: baseline; gap: 10px; margin: 0 0 9px; font-size: 14.5px; font-weight: 650; color: var(--text-h); }
h3 small { font-size: 12.5px; font-weight: 400; color: var(--text); }
.rows { display: grid; grid-template-columns: repeat(auto-fit, minmax(128px, 1fr)); gap: 9px; }
.place { --tone: #2d7353; display: grid; gap: 2px; min-height: 54px; padding: 8px 13px; border: 2px solid var(--border-strong); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text-h); text-align: left; transition: border-color .2s, background-color .2s, transform .18s var(--ease-spring), box-shadow .14s; }
.place:active:enabled { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
.p1 { --tone: #c4821a; } .p2 { --tone: #3a7690; }
.place.on { border-color: var(--tone); background: color-mix(in srgb, var(--tone) 18%, var(--surface)); }
.place:disabled { opacity: .62; }
.place b { font-size: 14.5px; } .place small { font-size: 12px; color: var(--text); }
.foods { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 8px; }
.pay { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 6px; padding: 8px; border-radius: 12px; background: var(--surface-2); --food: 24px; }
.pay.none { opacity: .5; }
.pay > span { font-size: 17px; font-weight: 750; color: var(--text-h); } .pay small { font-size: 12.5px; font-weight: 500; color: var(--text); }
.pay .keys { grid-column: 1 / -1; }
.keys { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.keys button { flex: 1; display: grid; place-items: center; min-width: 40px; height: 40px; padding: 0; border: 1.5px solid var(--border-strong); border-radius: 10px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); }
.keys button:active:enabled { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.keys button:disabled { opacity: .35; }
.keys i { min-width: 18px; font-style: normal; font-weight: 700; text-align: center; color: var(--text-h); }
.nests { display: grid; gap: 6px; }
.nest-row { display: flex; align-items: center; gap: 9px; padding: 4px 6px 4px 12px; border-radius: 12px; background: var(--surface-2); font-size: 14px; }
.nest-row b { flex: 1; min-width: 0; color: var(--text-h); font-weight: 600; } .nest-row > span:not(.keys) { font-size: 13px; color: var(--text); }
footer { position: sticky; bottom: -28px; display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 -4px -28px; padding: 12px 4px 20px; background: var(--surface); }
footer p { font-size: 14px; color: var(--text-h); }
</style>
