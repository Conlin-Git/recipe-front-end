<script setup lang="ts">
import { Plus, Refrigerator, Search, X } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { searchFridge, suggestIngredients, type FridgeResult, type RecipeCard, type SlotResult } from '../../api/life'
import DogEar from '../../components/desk/DogEar.vue'
import RecipeDialog from '../../components/life/RecipeDialog.vue'
import SlotMachine from '../../components/life/SlotMachine.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { earn } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { earsOf } from '../../utils/dogEars'

const MAX = 8
const KEY = 'afu_fridge'
const route = useRoute()
const router = useRouter()
const tab = computed({ get: () => (route.query.tab === 'slot' ? 'slot' : 'fridge'), set: (v) => { void router.replace({ query: v === 'slot' ? { tab: v } : {} }) } })
const popular = ref<string[]>([])
const matches = ref<string[]>([])
/** matches 对应的是哪个词：打字快时联想还停在上一个词 */
const matchedFor = ref('')
const keyword = ref('')
const picked = ref<string[]>(read())
const result = ref<FridgeResult | null>(null)
const loading = ref(false)
const opened = ref<number | null>(null)
const slotRecipe = ref<SlotResult | null>(null)

function read(): string[] { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, MAX) : [] } catch { return [] } }
watch(picked, (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* 下次重新选即可 */ } }, { deep: true })
onMounted(async () => {
  // 首页食材胶囊带着食材进来：直接放进冰箱
  const pick = typeof route.query.pick === 'string' ? route.query.pick.trim().slice(0, 12) : ''
  if (pick) { if (!picked.value.includes(pick)) picked.value = [...picked.value, pick].slice(-MAX); void router.replace({ query: {} }) }
  try { popular.value = await suggestIngredients() } catch (e) { toast.error(e instanceof Error ? e.message : '食材加载失败') } if (picked.value.length) void search() })

let typing: ReturnType<typeof setTimeout> | undefined
watch(keyword, (word) => {
  clearTimeout(typing)
  if (!word.trim()) { matches.value = []; return }
  typing = setTimeout(async () => { try { const list = await suggestIngredients(word.trim()); if (keyword.value === word) { matches.value = list; matchedFor.value = word } } catch { matches.value = [] } }, 180)
})
const choices = computed(() => (keyword.value.trim() ? matches.value : popular.value).filter((n) => !picked.value.includes(n)))

/** 回车：联想跟得上就取第一个，跟不上就用输入的原文 */
function submit() {
  if (!keyword.value.trim()) return
  toggle((matchedFor.value === keyword.value ? choices.value[0] : undefined) ?? keyword.value)
}

let version = 0
async function search() {
  const own = ++version
  if (!picked.value.length) { result.value = null; loading.value = false; return }
  loading.value = true
  try {
    const data = await searchFridge(picked.value)
    if (own !== version) return
    result.value = data
    if (data.full.length) { play('success'); void earn('fridge') }
  } catch (e) { if (own === version) toast.error(e instanceof Error ? e.message : '没查到，请重试') } finally { if (own === version) loading.value = false }
}
function toggle(name: string) {
  const value = name.trim().slice(0, 12)
  if (!value) return
  if (picked.value.includes(value)) picked.value = picked.value.filter((n) => n !== value)
  else if (picked.value.length >= MAX) return toast.error(`最多选 ${MAX} 样，先拿掉几样`)
  else picked.value = [...picked.value, value]
  play('pop')
  keyword.value = ''
  void search()
}
/** 折过角的菜：换了食材、关了网页都还在 */
const folded = earsOf('recipe')
const groups = computed(() => (result.value ? [
  { key: 'full', title: '现在就能做', list: result.value.full as Array<RecipeCard & { missing?: string }> },
  { key: 'almost', title: '只差一样', list: result.value.almost as Array<RecipeCard & { missing?: string }> },
].filter((g) => g.list.length) : []))
</script>

<template>
  <div class="page">
    <header class="head"><div><h1 class="page-title">{{ tab === 'slot' ? '今天吃什么' : '冰箱清道夫' }}</h1><p class="page-lead">{{ tab === 'slot' ? '拿不定主意，就交给手气。' : '点几样冰箱里剩下的，看看能做什么。盐糖油酱这些不算缺。' }}</p></div>
      <SegmentedControl v-model="tab" label="玩法" :options="[{ value: 'fridge', label: '翻冰箱' }, { value: 'slot', label: '摇老虎机' }]" /></header>

    <SlotMachine v-if="tab === 'slot'" class="slot-area" @open="slotRecipe = $event" />
    <template v-else>
      <section class="card fridge">
        <div class="door"><TransitionGroup name="food" tag="div" class="shelf"><button v-for="n in picked" :key="n" type="button" class="food" :aria-label="`拿走${n}`" @click="toggle(n)">{{ n }}<X :size="14" /></button><span v-if="!picked.length" key="none" class="none">冰箱还是空的</span></TransitionGroup>
          <UiButton v-if="picked.length > 1" size="sm" variant="ghost" @click="picked = []; search()">清空</UiButton></div>
        <form class="find" @submit.prevent="submit"><Search :size="18" /><input v-model="keyword" maxlength="12" placeholder="找别的食材" aria-label="搜索食材" enterkeyhint="done" /></form>
        <div class="choices"><button v-for="n in choices" :key="n" type="button" class="chip" data-silent @click="toggle(n)"><Plus :size="14" />{{ n }}</button>
          <button v-if="keyword.trim() && !matches.length" type="button" class="chip" @click="toggle(keyword)"><Plus :size="14" />就用“{{ keyword.trim() }}”</button></div>
      </section>

      <p v-if="result?.unknown.length" class="unknown">菜谱里没有找到：{{ result.unknown.join('、') }}</p>
      <section v-for="g in groups" :key="g.key" class="group" :class="{ stale: loading }"><h2>{{ g.title }}<small class="num">{{ g.list.length }}</small></h2>
        <ul><li v-for="r in g.list" :key="r.id"><button type="button" class="card pressable dish" @click="opened = r.id"><span class="pic"><img v-if="r.thumb" :src="r.thumb" alt="" loading="lazy" @error="($event.target as HTMLElement).hidden = true" /></span><span class="copy"><b>{{ r.title }}</b><small>{{ [r.costtime, r.difficulty].filter(Boolean).join('，') }}</small><em v-if="r.missing">还差{{ r.missing }}</em></span></button><DogEar kind="recipe" :id="r.id" :name="r.title" /></li></ul></section>
      <div v-if="loading && !result" class="group"><ul><li v-for="n in 6" :key="n" class="skeleton ghost-card" /></ul></div>
      <EmptyState v-else-if="picked.length && result && !groups.length" :icon="Refrigerator" title="冰箱里只剩一只打哈欠的小番茄" mood="sleepy" description="这几样凑不出一道菜，再加一两样常见的，比如鸡蛋、土豆。"><template #scene><svg class="yawn" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="23" r="14" fill="#d94a2b" stroke="#211b16" stroke-width="2" /><path d="M20 11q-7-5-10 0 6 0 10 2 4-2 10-2-3-5-10 0V5" fill="#52b386" stroke="#211b16" stroke-width="1.6" stroke-linejoin="round" /><path d="M12 21q2 2 5 0M23 21q3 2 5 0" stroke="#211b16" stroke-width="1.8" fill="none" stroke-linecap="round" /><ellipse cx="20" cy="29" rx="3" ry="4" fill="#5c1a0c" /></svg></template><UiButton @click="tab = 'slot'">去摇一把</UiButton></EmptyState>
    </template>
    <section v-if="folded.length" class="group folded"><h2>折过角的菜<small class="num">{{ folded.length }}</small></h2><div><button v-for="f in folded" :key="f.id" type="button" class="chip" @click="opened = Number(f.id)">{{ f.name || '一道菜' }}</button></div></section>
    <RecipeDialog :open="opened !== null || !!slotRecipe" :id="opened" :recipe="slotRecipe" @close="opened = null; slotRecipe = null" />
  </div>
</template>

<style scoped>
.head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 18px 28px; margin-bottom: 18px; }
.slot-area { padding-top: 8px; }
.fridge { padding: 18px 20px; }
.door { display: flex; align-items: center; gap: 14px; min-height: 76px; padding: 15px 18px; border-radius: 16px; background: linear-gradient(180deg, color-mix(in srgb, #6ea5d8 16%, var(--surface)), color-mix(in srgb, #6ea5d8 7%, var(--surface))); border-bottom: 4px solid color-mix(in srgb, #6ea5d8 34%, var(--surface)); }
.shelf { flex: 1; display: flex; flex-wrap: wrap; gap: 11px; }
.food { display: inline-flex; align-items: center; gap: 9px; min-height: 42px; padding: 0 14px 0 18px; border: 0; border: 1.5px solid var(--border-strong) !important; border-radius: 12px; background: var(--surface); color: var(--text-h); font-weight: 700; font-size: 14px; box-shadow: 0 2.5px 0 var(--edge-3d); }
.food svg { color: var(--text-faint); }
.none { align-self: center; font-size: 14px; }
.food-enter-active { transition: transform .34s var(--ease-spring), opacity .2s; } .food-enter-from { opacity: 0; transform: translateY(-22px) scale(.8); } .food-leave-active { display: none; }
.find { display: flex; align-items: center; gap: 13px; margin: 20px 0 17px; padding: 0 18px; border: 1px solid var(--border); border-radius: var(--radius-ctl); background: var(--surface-2); } .find:focus-within { border-color: var(--accent); }
.find input { flex: 1; min-width: 0; height: 44px; border: 0; outline: 0; background: none; color: var(--text-h); font-size: 16px; }
.choices { display: flex; flex-wrap: wrap; gap: 11px; max-height: 144px; padding: 2px 0; overflow: auto; }
.chip svg { color: var(--text-faint); }
.unknown { margin-top: 12px; font-size: 14px; }
.group { margin-top: 24px; transition: opacity .2s; } .stale { opacity: .5; }
h2 { display: flex; align-items: baseline; gap: 8px; font-size: 16px; font-weight: 800; } h2 small { font-size: 14px; font-weight: 400; color: var(--text-faint); }
.group ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px; margin: 12px 0 0; padding: 0; list-style: none; }
.group li { position: relative; } .folded div { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 12px; }
.dish { display: block; width: 100%; height: 100%; overflow: hidden; text-align: left; }
.pic { display: block; aspect-ratio: 16 / 10; background: var(--surface-3); } .pic img { width: 100%; height: 100%; object-fit: cover; }
.copy { display: block; padding: 11px 13px 14px; } .copy b { display: block; overflow: hidden; color: var(--text-h); font-size: 15px; text-overflow: ellipsis; white-space: nowrap; } .copy small { display: block; margin-top: 5px; font-size: 13px; } .copy em { display: block; margin-top: 7px; font-style: normal; font-size: 13.5px; font-weight: 600; color: var(--warning); }
.ghost-card { height: 190px; border-radius: 16px; } .yawn { position: absolute; right: -40px; bottom: 6px; width: 34px; animation: yawn 3s ease-in-out infinite; } @keyframes yawn { 50% { transform: scale(1.06, .95) translateY(1px); } }
@media (max-width: 640px) { .fridge { padding: 15px; } .choices { flex-wrap: nowrap; margin-inline: -15px; padding: 0 15px 3px; overflow-x: auto; scrollbar-width: none; } .choices .chip { flex: none; } .group ul { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 13px; } .copy { padding: 12px 14px 15px; } .copy b { font-size: 15px; } }
</style>
