<script setup lang="ts">
/**
 * 抽屉里的八音盒纸带：上面是挑中的那一条，下面是全部。
 * 播放交给 player 插槽（传入 tape）；没有给插槽时，先把纸带上的孔静静摊开看。
 */
import { Trash2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from '../../composables/useToast'
import { gameById } from '../../games/catalog'
import { dropTape, loadTapes, saveTape, type Tape } from '../../utils/keepsakes'
import EmptyState from '../ui/EmptyState.vue'
import { ticketTime } from './tickets'

const emit = defineEmits<{ changed: [tapes: Tape[]] }>()
defineSlots<{ player?: (props: { tape: Tape }) => unknown }>()
const load = () => loadTapes().sort((a, b) => b.at - a.at)
const tapes = ref(load())
const picked = ref<string | null>(tapes.value[0]?.id ?? null)
const tape = computed(() => tapes.value.find((t) => t.id === picked.value) ?? null)
const nameOf = (t: Tape) => gameById(t.game)?.name ?? t.game
function refresh() {
  tapes.value = load()
  if (!tape.value) picked.value = tapes.value[0]?.id ?? null
  emit('changed', tapes.value)
}
function toss(t: Tape) {
  dropTape(t.id)
  refresh()
  toast.success(`扔掉了《${nameOf(t)}》的纸带`, { duration: 5000, action: { label: '捡回来', run: () => { saveTape(t); picked.value = t.id; refresh() } } })
}

const W = 520, H = 64
/** 纸带上的孔：横向是时间，纵向是座位，关键一步打大一点 */
const holes = computed(() => {
  const notes = tape.value?.notes ?? [], end = Math.max(1, ...notes.map(([, ms]) => ms)), rows = Math.max(1, ...notes.map(([seat]) => seat))
  return notes.map(([seat, ms, key]) => ({ x: 16 + (ms / end) * (W - 32), y: 13 + (seat / rows) * (H - 26), r: key ? 4.2 : 2.6 }))
})
</script>

<template>
  <div class="tapes">
    <EmptyState v-if="!tapes.length" class="blank" mood="puzzled" title="还没有纸带" description="打完一局，把那一局打成八音盒纸带，就会收在这里。" />
    <template v-else>
      <section v-if="tape" class="stage" :aria-label="`《${nameOf(tape)}》的纸带`">
        <slot name="player" :tape="tape"><svg class="strip" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`${tape.notes.length} 步`"><circle v-for="(o, i) in holes" :key="i" :cx="o.x" :cy="o.y" :r="o.r" /></svg></slot>
      </section>
      <ul>
        <li v-for="t in tapes" :key="t.id" :class="{ on: t.id === picked }">
          <button type="button" class="pick" :aria-pressed="t.id === picked" @click="picked = t.id"><b>{{ nameOf(t) }}</b><small><span class="num">{{ ticketTime(new Date(t.at).toISOString()) }}</span> · {{ t.notes.length }} 步</small><small class="who">{{ t.names.join('、') }}</small></button>
          <button type="button" class="toss" :aria-label="`扔掉《${nameOf(t)}》的纸带`" @click="toss(t)"><Trash2 :size="16" /></button>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.tapes { display: grid; gap: 13px; } .blank { border-radius: 14px; background: var(--surface); }
.stage { min-width: 0; padding: 12px; border: 1.5px solid #211b1633; border-radius: 14px; background: #fffaf0; color: #211b16; } [data-theme='dark'] .stage { background: #ddd2bd; }
.strip { width: 100%; border-block: 1.5px solid #211b1626; background: repeating-linear-gradient(0deg, transparent 0 11px, #211b160f 11px 12px); } .strip circle { fill: #7a4a22; }
ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; min-width: 0; border: 1.5px solid #211b162e; border-radius: 12px; background: #fffaf0; color: #211b16; box-shadow: 0 2.5px 0 #7d532a; } [data-theme='dark'] li { background: #ddd2bd; box-shadow: 0 2.5px 0 #0d0b09; } .on { border-color: #d94a2b; }
.pick { flex: 1; min-width: 0; padding: 9px 4px 10px 14px; border: 0; background: none; text-align: left; } .pick b { display: block; font-size: 14px; line-height: 1.4; } .pick small { display: block; color: #5d4f40; font-size: 11.5px; line-height: 1.5; } .who { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.toss { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border: 0; background: none; color: #7a6a58; } @media (hover: hover) { .toss:hover { color: #b92f2a; } }
</style>
