<script setup lang="ts">
/** 铺在路上的一张探险牌：宝石牌上画着分剩的宝石，遗物没人带走时留在牌上，陷阱第 2 次出现时变红。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { GEM_ART, RELIC_ART, TRAP_ART } from './art'
import Gem from './Gem.vue'
import { RELIC_NAME, TRAP_NAME, type Tile } from './rules'

/** dealing：正在分宝石，先不显示零头；nth：同种陷阱里的第几张；points：遗物现在带走值几分 */
const props = defineProps<{ tile: Tile; nth: number; points: number; dealing?: boolean; fresh?: boolean }>()
const look = computed(() => {
  const t = props.tile
  if (t.kind === 'gem') return { src: 'incan/gem', art: GEM_ART, name: `${t.value} 颗宝石`, note: props.dealing ? '平分中' : t.left ? `路上还剩 ${t.left} 颗` : '已经分完' }
  if (t.kind === 'trap') return { src: `incan/hazards/${t.trap}`, art: TRAP_ART[t.trap], name: TRAP_NAME[t.trap], note: props.nth > 1 ? '第 2 张，塌方' : '第 1 张，警告' }
  return { src: `incan/relic-${t.id + 1}`, art: RELIC_ART[t.id]!, name: RELIC_NAME[t.id]!, note: t.left ? `${props.points} 分，独自回营可带走` : '已被带走' }
})
</script>

<template>
  <div class="cave-tile card-lift" :class="[tile.kind, { fresh, deadly: nth > 1, gone: tile.kind === 'relic' && !tile.left }]" role="img" :aria-label="`${look.name}，${look.note}`" :data-tip="`${look.name}|${look.note}`">
    <span class="art"><AssetImage class="pic" :src="look.src"><template #fallback><svg class="pic vector" viewBox="0 0 64 64" aria-hidden="true" v-html="look.art" /></template></AssetImage></span>
    <b v-if="tile.kind === 'gem'" class="value num">{{ tile.value }}</b>
    <b v-else-if="tile.kind === 'relic' && tile.left" class="value num">{{ points }}<small>分</small></b>
    <span class="foot">
      <template v-if="tile.kind === 'gem'">
        <span v-if="tile.left && !dealing" class="rest"><Gem v-for="n in tile.left" :key="n" data-rest /></span>
        <small v-else>{{ dealing ? '平分中' : '已分完' }}</small>
      </template>
      <small v-else-if="tile.kind === 'relic' && !tile.left">已被带走</small>
      <b v-else>{{ look.name }}</b>
    </span>
    <!-- 宝石从牌心飞向各人，平时看不见 -->
    <span class="seed" data-seed><Gem /></span>
  </div>
</template>

<style scoped>
.cave-tile {
  --rim: #7fae93; --tag: #dcebdf; --face: linear-gradient(var(--ivory), #faf1de); --word: var(--ink); --well: radial-gradient(90% 90% at 50% 35%, #eaf3e6, #a9cbb1);
  display: flex; flex-direction: column; width: 100%; height: 100%; padding: 5px; border: 1.5px solid var(--ink); border-radius: 11px; background: var(--face); color: var(--word);
  box-shadow: 0 2.5px 0 var(--ivory-edge), 0 9px 14px -6px rgba(33, 21, 12, .6), var(--lift-shadow);
}
.trap { --rim: #a63218; --face: linear-gradient(#fbe3d6, #f3c3ab); --word: #7c2411; --well: radial-gradient(90% 90% at 50% 35%, #f6dcc8, #cf8d6c); }
.relic { --rim: #c4821a; --tag: #f9e3a6; --face: linear-gradient(#fdf0c8, #f0cd7c); --word: #5a3a08; --well: radial-gradient(90% 90% at 50% 35%, #fff7e2, #d9bd8a); }
.deadly { --face: linear-gradient(#d94a2b, #a63218); --word: #fffdf7; }
.gone .art { filter: grayscale(.9); opacity: .45; }
.art { flex: 1; min-height: 0; display: grid; overflow: hidden; border: 1.5px solid var(--rim); border-radius: 7px; background: var(--well); }
.pic { width: 100%; height: 100%; min-height: 0; object-fit: cover; }
.vector { padding: 7%; }
.value { position: absolute; left: 1px; top: 1px; min-width: 30px; padding: 0 7px; border: 1.5px solid var(--ink); border-radius: 10px 4px 10px 4px; background: var(--tag); font-size: clamp(16px, 9cqh, 24px); font-weight: 800; line-height: 1.35; text-align: center; }
.value small { margin-left: 1px; font-size: 11.5px; font-weight: 700; }
.foot { flex: none; display: flex; align-items: center; justify-content: center; gap: 5px; height: 24px; padding-top: 3px; white-space: nowrap; }
.foot b { overflow: hidden; font-size: 13px; font-weight: 700; line-height: 1.4; text-overflow: ellipsis; }
.foot small { font-size: 11.5px; font-weight: 600; line-height: 1.4; opacity: .8; }
@container (max-height: 165px) { .foot b { font-size: 12px; } }
.rest { display: flex; justify-content: center; gap: 1px; --gem: clamp(11px, 1.9cqw + 6px, 15px); }
.seed { position: absolute; left: calc(50% - 9px); top: calc(45% - 9px); width: 18px; height: 18px; opacity: 0; --gem: 18px; pointer-events: none; }
.fresh { animation: turn .52s var(--ease-out) backwards; }
@keyframes turn { from { transform: perspective(700px) translateX(26px) rotateY(96deg) scale(.86); } 60% { transform: perspective(700px) rotateY(-9deg) scale(1.03); } }
</style>
