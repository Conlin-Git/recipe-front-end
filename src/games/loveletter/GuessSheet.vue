<script setup lang="ts">
/** 卫兵的第三步：选猜哪个角色。每个角色标出还有几张没露面，全露面的变暗但仍可以选。 */
import { ChevronLeft } from 'lucide-vue-next'
import { ref } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { GUESSES, nameOfCard, roleOf } from './data'
import RoleArt from './RoleArt.vue'

defineProps<{ kept?: number | null; name: string; left: number[]; known: number | null; /** 他这一局出过的牌，帮着推理 */ played: number[] }>()
const emit = defineEmits<{ guess: [card: number, second?: number]; cancel: [] }>()
const open = ref(false), chosen = ref<number[]>([])
function select(c: number) {
  if (!open.value) return emit('guess', c)
  chosen.value = chosen.value.includes(c) ? chosen.value.filter(x => x !== c) : [...chosen.value.slice(-1), c]
}
</script>

<template>
  <div class="veil" @click.self="emit('cancel')">
    <div class="sheet" role="dialog" :aria-label="`猜${name}手里是什么`">
      <header><button type="button" aria-label="返回上一步" @click="emit('cancel')"><ChevronLeft :size="20" /></button><div><b>第 3 步：猜{{ name }}手里是什么</b><small>{{ played.length ? `打过${played.map(nameOfCard).join('、')}` : '还没出过牌' }}，不能猜卫兵</small></div></header>
      <div v-if="kept" class="roles">
        <UiButton size="sm" :aria-pressed="open" @click="open = !open; chosen = []">{{ open ? '改为单猜' : '公开搜查' }}</UiButton>
        <UiButton v-if="open" size="sm" variant="primary" :disabled="chosen.length !== 2" @click="emit('guess', chosen[0]!, chosen[1]!)">公开{{ nameOfCard(kept) }}并猜 {{ chosen.length }}/2</UiButton>
      </div>
      <div class="roles">
        <button v-for="c in GUESSES" :key="c" type="button" class="role press" :class="{ spent: left[c]! <= 0, sure: open ? chosen.includes(c) : known === c }" :style="{ '--tone': roleOf(c).tone }" :data-guess="c" :aria-label="`${roleOf(c).name}，${known === c ? '你知道就是这张' : `还有 ${Math.max(0, left[c]!)} 张没露面`}`" @click="select(c)">
          <span class="face"><AssetImage class="bust" :src="`loveletter/roles/r${c}`"><template #fallback><RoleArt class="bust" :card="c" /></template></AssetImage><i>{{ c }}</i></span>
          <strong>{{ roleOf(c).name }}</strong><em class="num">{{ known === c ? '就是他' : left[c]! > 0 ? `剩 ${left[c]} 张` : '已全露面' }}</em>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.veil { position: absolute; z-index: 20; inset: 0; display: grid; align-items: end; justify-items: center; padding: 10px; background: linear-gradient(transparent 20%, color-mix(in srgb, var(--canvas) 78%, transparent) 62%); }
.sheet { width: min(640px, 100%); max-height: 100%; padding: 10px 12px 14px; overflow-y: auto; border: 1.5px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); }
@media (prefers-reduced-motion: no-preference) { .sheet { animation: rise .3s var(--ease-spring) backwards; } }
@keyframes rise { from { opacity: 0; transform: translateY(40px); } }
header { display: flex; align-items: center; gap: 8px; min-height: 42px; margin-bottom: 8px; color: var(--text-h); font-size: 15.5px; line-height: 1.4; } header > div { flex: 1; min-width: 0; } header b, header small { display: block; } header small { color: var(--text); font-size: 12px; }
header button { flex: none; display: grid; place-items: center; width: 42px; height: 42px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); } header button:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.roles { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.role { flex: 0 1 calc((100% - 24px) / 4); display: grid; justify-items: center; min-width: 0; padding: 4px 4px 6px; border: 1.5px solid color-mix(in srgb, var(--tone) 55%, var(--border)); border-radius: 13px; background: var(--surface-2); color: var(--text-h); box-shadow: 0 2.5px 0 color-mix(in srgb, var(--tone) 45%, var(--edge-3d)); } .role:active { box-shadow: 0 0 0 var(--edge-3d); }
.face { position: relative; overflow: hidden; width: 100%; height: clamp(46px, 11cqh, 84px); border-radius: 9px; background: var(--tone); box-shadow: 0 0 0 1.2px var(--ink); }
.bust { position: absolute; inset: -16% 0 auto; width: 100%; height: auto; aspect-ratio: 360 / 520; object-fit: cover; }
.face i { position: absolute; left: 4px; top: 4px; display: grid; place-items: center; width: 21px; height: 21px; border: 1.5px solid var(--ivory); border-radius: 50%; background: var(--tone); color: var(--ivory); font-size: 13px; font-style: normal; font-weight: 800; line-height: 1; }
.role strong { margin-top: 3px; font-size: 14px; font-weight: 700; line-height: 1.4; } .role em { color: var(--text); font-size: 11.5px; font-style: normal; line-height: 1.4; }
.spent { opacity: .5; }
.sure { border-color: var(--accent); background: var(--accent-bg); } .sure em { color: var(--accent); font-weight: 650; }
@media (hover: hover) { .role:hover { border-color: var(--tone); background: color-mix(in srgb, var(--tone) 14%, var(--surface)); } }
/* 够宽就排成一行 */
@container (min-width: 560px) { .role { flex-basis: calc((100% - 48px) / 7); } .veil { align-items: center; } .face { height: clamp(56px, 13cqh, 96px); } .bust { top: -12%; } }
</style>
