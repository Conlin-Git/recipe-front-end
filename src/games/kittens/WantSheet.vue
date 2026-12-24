<script setup lang="ts">
/** 三张同名：选对手，再选想要的牌。五张不同名：从弃牌堆里选一种。 */
import { X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'
import type { Seat } from '../core/types'
import { INFO, type Kind, WANTED } from './data'
import KittyCard from './KittyCard.vue'

const props = defineProps<{ foes: Array<{ seat: Seat; name: string; count: number }>; /** 给了就是从弃牌堆拿：只列这几种，不用选对手 */ pile?: Kind[] }>()
const emit = defineEmits<{ ask: [target: Seat | null, want: Kind]; close: [] }>()
const target = ref<Seat | null>(props.foes.length === 1 ? props.foes[0]!.seat : null)
const want = ref<Kind | null>(null)
const title = computed(() => (props.pile ? '从弃牌堆拿一张牌' : '点名要一张牌'))
const ready = computed(() => !!want.value && (!!props.pile || target.value !== null))
const label = computed(() => {
  if (props.pile) return want.value ? `拿走${INFO[want.value].name}` : '先选一种牌'
  if (target.value === null) return '先选一名对手'
  if (!want.value) return '再选一种牌'
  return `向${props.foes.find((f) => f.seat === target.value)?.name}要${INFO[want.value].name}`
})
</script>

<template>
  <div class="want" role="dialog" :aria-label="title">
    <header><h3>{{ title }}</h3><button type="button" class="shut" aria-label="取消" @click="emit('close')"><X :size="20" /></button></header>
    <p>{{ pile ? '没人否决就归你，大家都看得到你拿了什么。' : '他有就必须给你，没有就落空。' }}</p>
    <div v-if="!pile && foes.length > 1" class="foes"><button v-for="f in foes" :key="f.seat" type="button" :class="{ set: f.seat === target }" :aria-pressed="f.seat === target" @click="target = f.seat; play('tick')"><b>{{ f.name }}</b><small class="num">{{ f.count }} 张</small></button></div>
    <div class="kinds"><button v-for="k in pile ?? WANTED" :key="k" type="button" :class="{ set: k === want }" :aria-pressed="k === want" @click="want = k; play('tick')"><span><KittyCard :kind="k" mini /></span>{{ INFO[k].name }}</button></div>
    <UiButton variant="primary" block :disabled="!ready" @click="ready && emit('ask', target, want!)">{{ label }}</UiButton>
  </div>
</template>

<style scoped>
.want { display: grid; grid-template-rows: auto auto auto minmax(0, 1fr) auto; gap: 10px; width: min(440px, 100%); max-height: 100%; padding: 14px 16px 16px; border: 1.5px solid var(--border-strong); border-radius: 22px; background: var(--surface); box-shadow: var(--shadow-3); animation: up .3s var(--ease-spring); }
@keyframes up { from { transform: translateY(22px) scale(.95); opacity: 0; } }
header { display: flex; align-items: center; justify-content: space-between; } h3 { margin: 0; color: var(--text-h); font-size: 17px; font-weight: 700; } p { color: var(--text); font-size: 13px; }
.shut { display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 12px; background: var(--surface-2); color: var(--text-h); cursor: pointer; }
.foes { display: flex; gap: 8px; }
.foes button { flex: 1 1 0; display: grid; justify-items: center; min-width: 0; min-height: 46px; padding: 4px 6px; border: 2px solid var(--border-strong); border-radius: 13px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text); font: inherit; cursor: pointer; }
.foes button:active { transform: translateY(2px); box-shadow: none; }
.foes b { max-width: 100%; overflow: hidden; color: var(--text-h); font-size: 14px; text-overflow: ellipsis; white-space: nowrap; } .foes small { flex: none; font-size: 12px; }
.kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(68px, 1fr)); gap: 8px; min-height: 0; padding: 2px; overflow-y: auto; }
.kinds button { display: grid; justify-items: center; gap: 4px; padding: 6px 2px; border: 2px solid transparent; border-radius: 13px; background: var(--surface-2); color: var(--text-h); font: inherit; font-size: 12.5px; line-height: 1.3; cursor: pointer; } .kinds span { width: 42px; }
.set { border-color: var(--accent) !important; background: var(--accent-bg) !important; }
/* 手机横屏：12 种牌排成一行 */
@container (max-height: 479.98px) {
  .want { grid-template: auto auto auto / minmax(0, 1fr) auto; width: min(640px, 100%); gap: 8px; padding: 10px; } .want > p, .want:has(.foes) h3 { display: none; } header { display: contents; } h3 { align-self: center; font-size: 15px; } .shut { grid-area: 1 / 2; } .foes { grid-area: 1 / 1; } .kinds, .want > :last-child { grid-column: 1 / -1; } .foes { gap: 6px; } .foes button { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; padding: 2px 6px; }
  .kinds { grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 3px; overflow: visible; } .kinds button { gap: 2px; padding: 4px 0; border-width: 1.5px; border-radius: 9px; font-size: 11px; letter-spacing: -.4px; white-space: nowrap; } .kinds span { width: 27px; }
}
</style>
