<script setup lang="ts">
/** 把炸弹猫塞回牌堆：选第几张。只有自己看得到。 */
import { ArrowDownToLine, ArrowUpToLine, Dices } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'
import KittyCard from './KittyCard.vue'

const props = defineProps<{ /** 牌堆现有张数 */ left: number; /** 这回合之后自己还要摸几个回合 */ mine: number; heir: string; busy: boolean }>()
const emit = defineEmits<{ bury: [at: number] }>()
/** 从 1 数起 */
const place = ref(Math.ceil((props.left + 1) / 2))
const total = computed(() => props.left + 1)
const name = computed(() => (place.value === 1 ? '最上面' : place.value === total.value ? '最下面' : `上面还有 ${place.value - 1} 张`))
const note = computed(() => {
  const at = place.value - 1
  if (at < props.mine) return '当心：你还有回合没走完，这个位置会先轮到你自己'
  if (at === props.mine) return props.mine ? `你摸完剩下的回合后，正好轮到${props.heir}` : `${props.heir}马上就会摸到它`
  return '塞得深一些，大家更难猜到'
})
function go(to: number) { place.value = to; play('tick') }
</script>

<template>
  <div class="bury" role="dialog" aria-label="把炸弹猫塞回牌堆">
    <header><span class="pic"><KittyCard kind="bomb" mini /></span><div><h3>把炸弹猫塞回牌堆</h3><p>别人只知道你塞回去了，不知道在哪里</p></div></header>
    <p class="spot"><b class="num">第 {{ place }} 张</b><span>共 {{ total }} 张，{{ name }}</span></p>
    <div class="slide"><span>上</span><input v-model.number="place" type="range" min="1" :max="total" step="1" aria-label="从上往下第几张" :aria-valuetext="`第 ${place} 张，${name}`" @input="play('tick')" /><span>下</span></div>
    <div class="quick">
      <button type="button" :class="{ set: place === 1 }" @click="go(1)"><ArrowUpToLine :size="17" />最上面</button>
      <button type="button" @click="go(1 + Math.floor(Math.random() * total))"><Dices :size="17" />随机</button>
      <button type="button" :class="{ set: place === total && total > 1 }" @click="go(total)"><ArrowDownToLine :size="17" />最下面</button>
    </div>
    <p class="note">{{ note }}</p>
    <UiButton variant="primary" block :loading="busy" @click="emit('bury', place - 1)">塞到第 {{ place }} 张</UiButton>
  </div>
</template>

<style scoped>
.bury { display: grid; gap: 12px; width: min(400px, 100%); max-height: 100%; padding: 18px; overflow-y: auto; border: 1.5px solid var(--border-strong); border-radius: 22px; background: var(--surface); box-shadow: var(--shadow-3); animation: up .3s var(--ease-spring); }
@keyframes up { from { transform: translateY(22px) scale(.95); opacity: 0; } }
header { display: flex; align-items: center; gap: 14px; } .pic { flex: none; width: 54px; transform: rotate(-5deg); }
h3 { margin: 0; color: var(--text-h); font-size: 17px; font-weight: 700; } header p, .note { color: var(--text); font-size: 13px; line-height: 1.5; }
.spot { display: flex; align-items: baseline; gap: 10px; color: var(--text); font-size: 13px; } .spot b { color: var(--text-h); font-size: 27px; font-weight: 800; line-height: 1.1; }
.slide { display: flex; align-items: center; gap: 10px; color: var(--text); font-size: 13px; } .slide input { flex: 1; min-width: 0; height: 40px; accent-color: #d94a2b; cursor: pointer; }
.quick { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.quick button { display: flex; align-items: center; justify-content: center; gap: 5px; min-height: 42px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); font: inherit; font-size: 14px; cursor: pointer; }
.quick button:active { transform: translateY(2px); box-shadow: none; }
.quick .set { border-color: var(--accent); background: var(--accent-soft); }
.note { min-height: 20px; }
@container (max-height: 479.98px) {
  .bury { grid-template-columns: 1.15fr 1fr; align-items: center; gap: 4px 16px; width: min(580px, 100%); padding: 8px 14px 10px; } .pic { width: 26px; } header { gap: 10px; } h3 { font-size: 15px; } header p { font-size: 11.5px; line-height: 1.35; }
  .spot { flex-wrap: wrap; gap: 0 8px; font-size: 12px; } .spot b { font-size: 22px; } .slide, .note { grid-column: 1 / -1; } .quick { gap: 6px; } .quick button { min-height: 44px; font-size: 13px; } .quick button svg { display: none; } .note { order: 1; font-size: 12px; }
}
</style>
