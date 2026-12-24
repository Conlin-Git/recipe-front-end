<script setup lang="ts">
/** 挑车票：点一张切换留或退，同时在地图上亮出它的两端。 */
import { Check } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import TicketCard from './TicketCard.vue'
import { TICKETS } from './data'

const props = defineProps<{ offer: number[]; least: number; notes: Record<number, string>; ready: boolean; opening: boolean }>()
const emit = defineEmits<{ keep: [tickets: number[]]; look: [ticket: number] }>()
const chosen = ref<Set<number>>(new Set())
watch(() => props.offer.join(), () => { chosen.value = new Set() }, { immediate: true })
function toggle(t: number) { const next = new Set(chosen.value); if (!next.delete(t)) next.add(t); chosen.value = next; emit('look', t) }
const short = computed(() => props.least - chosen.value.size)
const worth = computed(() => [...chosen.value].reduce((n, t) => n + TICKETS[t]!.points, 0))
</script>

<template>
  <section class="pick" aria-label="选车票">
    <p class="head"><b>{{ opening ? '开局车票' : '刚抽到的车票' }}</b><small>至少留 {{ least }} 张。完成加分，没完成扣同样的分</small></p>
    <div class="list" :style="{ '--n': offer.length }">
      <button v-for="t in offer" :key="t" type="button" class="one" :aria-pressed="chosen.has(t)" :data-offer="t" @click="toggle(t)"><TicketCard :ticket="t" :picked="chosen.has(t)" :note="notes[t]" tall /><i class="tick" :class="{ on: chosen.has(t) }"><Check v-if="chosen.has(t)" :size="14" :stroke-width="3" /></i></button>
    </div>
    <UiButton class="go" variant="primary" :disabled="!ready || short > 0" data-keep @click="emit('keep', offer.filter((t) => chosen.has(t)))">{{ short > 0 ? `还要选 ${short} 张` : `留下 ${chosen.size} 张，共 ${worth} 分` }}</UiButton>
  </section>
</template>

<style scoped>
.pick { display: flex; flex-direction: column; gap: 8px; min-height: 0; padding: 11px 12px 12px; overflow-y: auto; border: 1.5px solid var(--accent-border); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow-3); }
.head b { color: var(--text-h); font-size: 15px; } .head small { margin-left: 8px; color: var(--text); font-size: 12px; }
.list { display: grid; gap: 7px; }
.one { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 30px; align-items: center; gap: 8px; min-height: 44px; padding: 0; border: 0; background: none; text-align: left; }
.tick { display: grid; place-items: center; width: 26px; height: 26px; border: 2px solid var(--border-strong); border-radius: 9px; color: var(--on-accent); } .on { border-color: var(--accent-solid); background: var(--accent-solid); }
.go { width: 100%; flex: none; }
@container ttr ((max-width: 859px) or (max-height: 519px)) {
  .pick { gap: 7px; padding: 8px 10px 9px; } .head { line-height: 19px; } .head b { font-size: 13.5px; }
  .list { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 6px; } .one { grid-template-columns: minmax(0, 1fr); }
  .tick { position: absolute; right: 6px; bottom: 5px; width: 21px; height: 21px; border-radius: 7px; background: var(--ivory); border-color: #8c6239; } .on { border-color: var(--accent-solid); background: var(--accent-solid); }
  .go { min-height: 42px; }
}
</style>
