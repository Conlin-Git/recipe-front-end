<script setup lang="ts">
/** 大图详情：插画、费用、巢与蛋、技能全文 */
import { computed } from 'vue'
import BirdArt from './BirdArt.vue'
import { birdOf, HABITATS, kindOf, NESTS } from './data'
import EggIcon from './EggIcon.vue'
import FoodIcon from './FoodIcon.vue'
import NestIcon from './NestIcon.vue'
import type { Perch } from './rules'
import { costText, powerLong, spanText, TINT } from './text'

const props = defineProps<{ card: number; perch?: Perch | null }>()
const bird = computed(() => birdOf(props.card))
</script>

<template>
  <article class="sheet-card" :class="bird.tint">
    <div class="pic"><BirdArt :kind="kindOf(card)" /><b class="num">{{ bird.points }}<small>分</small></b></div>
    <dl>
      <div><dt>栖息地</dt><dd><span v-for="h in bird.homes" :key="h" class="home" :class="`h${h}`">{{ HABITATS[h] }}</span></dd></div>
      <div><dt>费用</dt><dd><FoodIcon v-for="(f, i) in bird.cost" :key="i" :food="f" /><span>{{ costText(bird.cost) }}</span></dd></div>
      <div><dt>巢</dt><dd><NestIcon :nest="bird.nest" /><span>{{ NESTS[bird.nest] }}<template v-if="bird.nest === 'star'">，可当任何巢型</template></span></dd></div>
      <div><dt>蛋</dt><dd><EggIcon /><span class="num">{{ perch ? `${perch.eggs} / ${bird.eggs}` : `最多 ${bird.eggs} 颗` }}</span></dd></div>
      <div><dt>翼展</dt><dd>{{ spanText(bird.span) }}</dd></div>
      <div v-if="perch && (perch.tucked || perch.stored)"><dt>已攒下</dt><dd class="num">垫卡 {{ perch.tucked }}，储粮 {{ perch.stored }}</dd></div>
    </dl>
    <p class="skill"><b>{{ TINT[bird.tint] }}</b>{{ powerLong(bird) }}<em v-if="perch?.used">这一轮已经用过了。</em></p>
  </article>
</template>

<style scoped>
.sheet-card { --tone: #8d8273; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px 18px; align-items: center; }
.brown { --tone: #a8713a; } .pink { --tone: #d65a7b; }
.pic { position: relative; overflow: hidden; aspect-ratio: 4 / 3; border: 1.5px solid var(--ink); border-radius: 14px; box-shadow: 0 3px 0 var(--ivory-edge); }
.pic b { position: absolute; left: 10px; top: 10px; padding: 4px 11px; border-radius: 10px; border: 1.5px solid var(--ink); background: var(--ivory); color: var(--ink); font-size: 21px; font-weight: 800; line-height: 1.2; box-shadow: 0 2px 0 var(--ivory-edge); }
.pic small { margin-left: 2px; font-size: 12px; font-weight: 600; }
dl { display: grid; gap: 7px; margin: 0; }
dl > div { display: flex; align-items: center; gap: 10px; min-height: 24px; }
dt { flex: none; width: 48px; font-size: 13px; color: var(--text); }
dd { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin: 0; font-size: 14px; color: var(--text-h); --egg: 18px; --nest: 20px; }
.home { padding: 1px 9px; border-radius: 7px; color: var(--ivory); font-size: 12.5px; }
.h0 { background: #2d7353; } .h1 { background: #946810; } .h2 { background: #3a7690; }
.skill { grid-column: 1 / -1; padding: 12px 14px; border-left: 4px solid var(--tone); border-radius: 4px 12px 12px 4px; background: var(--surface-2); color: var(--text-h); font-size: 14.5px; line-height: 1.65; }
.skill b { margin-right: 10px; color: color-mix(in srgb, var(--tone) 72%, var(--text-h)); }
.skill em { margin-left: 6px; color: var(--text); font-style: normal; }
@media (max-width: 420px) { .sheet-card { gap: 12px; } dt { width: 42px; } }
</style>
