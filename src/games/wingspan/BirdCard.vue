<script setup lang="ts">
/**
 * 鸟卡。根据自己的大小换排版：够高就上图下文，扁的左图右文，很小时只留图、分数和数字。
 * perch 有值时是栖息地里的鸟，显示蛋、垫卡、储粮；没有时是手牌或明牌，显示费用和栖息地。
 */
import { Feather, Layers, Package, Zap } from 'lucide-vue-next'
import { computed } from 'vue'
import BirdArt from './BirdArt.vue'
import { birdOf, HABITATS, kindOf } from './data'
import EggIcon from './EggIcon.vue'
import FoodIcon from './FoodIcon.vue'
import NestIcon from './NestIcon.vue'
import type { Perch } from './rules'
import { powerShort, TINT } from './text'

const props = defineProps<{ card: number; perch?: Perch | null; extra?: number; note?: string; dim?: boolean; skip?: boolean }>()
const bird = computed(() => birdOf(props.card))
const eggs = computed(() => (props.perch?.eggs ?? 0) + (props.extra ?? 0))
</script>

<template>
  <span class="bird-box">
    <span class="bird" :class="[bird.tint, { dim, sat: !!perch }]">
      <span class="shot"><BirdArt :kind="kindOf(card)" /><b class="pts num">{{ bird.points }}</b><span class="nestbox"><NestIcon :nest="bird.nest" /></span></span>
      <span class="text">
        <b class="name">{{ bird.name }}</b>
        <span class="power"><Zap v-if="bird.tint === 'brown'" :size="11" /><Feather v-else :size="11" /><em>{{ powerShort(bird) }}</em></span>
        <span v-if="perch" class="stats num">
          <i class="stat" :class="{ full: eggs >= bird.eggs, more: !!extra }" :aria-label="`蛋 ${eggs}，最多 ${bird.eggs}`"><EggIcon />{{ eggs }}/{{ bird.eggs }}</i>
          <i v-if="perch.tucked" class="stat" :aria-label="`垫卡 ${perch.tucked}`"><Layers :size="12" />{{ perch.tucked }}</i>
          <i v-if="perch.stored" class="stat" :aria-label="`储粮 ${perch.stored}`"><Package :size="12" />{{ perch.stored }}</i>
        </span>
        <span v-else class="stats">
          <i v-for="(f, i) in bird.cost" :key="i"><FoodIcon :food="f" /></i>
          <i class="homes"><u v-for="h in bird.homes" :key="h" :class="`h${h}`" :title="HABITATS[h]" /></i>
        </span>
      </span>
      <span v-if="note" class="note">{{ note }}</span>
      <span v-if="skip" class="note off">跳过</span>
      <span class="sr">{{ TINT[bird.tint] }}</span>
    </span>
  </span>
</template>

<style scoped>
.bird-box { display: block; width: 100%; height: 100%; container-type: size; }
.bird { --tone: #7c8794; position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; overflow: hidden; border-radius: 9px; background: #fbf7ee; color: #33291c; box-shadow: 0 0 0 1px #0000001f, 0 2px 6px #00000026; text-align: left; transition: filter .2s; }
.bird.brown { --tone: #9a6a3c; }
.bird.pink { --tone: #c65f86; }
.bird.dim { filter: saturate(.45) brightness(.86); }
.shot { position: relative; flex: 1 1 0; min-height: 0; overflow: hidden; }
.pts { position: absolute; left: 4px; top: 4px; display: grid; place-items: center; min-width: 20px; height: 20px; padding: 0 4px; border-radius: 7px; background: #fffaf0; color: #2c2418; font-size: 13px; font-weight: 800; line-height: 1; box-shadow: 0 1px 3px #0005; }
.nestbox { position: absolute; right: 4px; top: 4px; display: grid; place-items: center; width: 21px; height: 21px; border-radius: 7px; background: #fffaf0e6; --nest: 16px; }
.text { flex: none; display: grid; gap: 2px; min-width: 0; padding: 4px 6px 5px; border-top: 3px solid var(--tone); }
.name { overflow: hidden; font-size: 12.5px; font-weight: 700; line-height: 1.25; text-overflow: ellipsis; white-space: nowrap; }
.power { display: flex; align-items: flex-start; gap: 3px; min-width: 0; color: color-mix(in srgb, var(--tone) 78%, #1d150a); }
.power svg { flex: none; margin-top: 2px; }
.power em { display: -webkit-box; overflow: hidden; font-size: 11px; font-style: normal; line-height: 1.3; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.stats { display: flex; align-items: center; gap: 5px; min-height: 16px; font-size: 11.5px; font-weight: 700; line-height: 1; --food: 16px; --egg: 14px; }
.stats i { display: inline-flex; align-items: center; gap: 2px; font-style: normal; white-space: nowrap; }
.stat.full { color: #8a6a1c; }
.stat.more { color: #0f7a53; }
.homes { gap: 3px !important; margin-left: auto; }
.homes u { width: 9px; height: 9px; border-radius: 3px; }
.h0 { background: #4b7f55; } .h1 { background: #cfa63c; } .h2 { background: #3f8ba6; }
.note { position: absolute; left: 50%; top: 32%; max-width: calc(100% - 8px); padding: 3px 7px; overflow: hidden; border-radius: 7px; background: #2b2218e0; color: #fff; font-size: 11px; font-weight: 600; line-height: 1.3; white-space: nowrap; text-overflow: ellipsis; translate: -50% -50%; }
.note.off { background: #a3413be8; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

/* 扁长：左图右文 */
@container (min-aspect-ratio: 3 / 2) and (max-height: 128px) {
  .bird { flex-direction: row; }
  .shot { flex: 0 0 42%; }
  .text { flex: 1; align-content: center; padding: 3px 5px; border-top: 0; border-left: 3px solid var(--tone); }
  .power em { line-height: 1.2; }
  .nestbox { display: none; }
}
@container (min-aspect-ratio: 3 / 2) and (max-width: 120px) { .shot { flex-basis: 34%; } .text { gap: 1px; } .power svg { display: none; } .stats { min-height: 14px; --food: 14px; } }
@container (min-width: 150px) and (max-height: 128px) { .name { font-size: 13.5px; } .power em { font-size: 12px; } .stats { font-size: 12.5px; } }
/* 又窄又矮（手机上的一格）：只留图、分数、名字和数字 */
@container ((max-width: 84px) and (max-height: 96px)) or ((max-width: 106px) and (max-height: 70px)) {
  .power, .nestbox { display: none; }
  .text { gap: 1px; padding: 2px 3px 3px; border-top-width: 3px; }
  .name { font-size: 11px; letter-spacing: -.4px; text-overflow: clip; }
  .stats { gap: 3px; min-height: 13px; font-size: 11px; --egg: 11px; --food: 14px; }
  .stats svg { width: 10px; }
  .pts { left: 2px; top: 2px; min-width: 17px; height: 17px; padding: 0 3px; border-radius: 6px; font-size: 11.5px; }
}
/* 高度只剩一两行字（横屏复盘）：不放图 */
@container (max-height: 46px) {
  .shot { flex: 0 0 auto; position: static; overflow: visible; }
  .shot > :first-child { display: none; }
  .bird { flex-direction: column; justify-content: center; }
  .pts { left: auto; right: 2px; top: 2px; box-shadow: none; }
  .text { padding: 0 3px; border: 0; }
  .power { display: none; }
}
/* 只够一行：名字和数字排在一起 */
@container (max-height: 34px) {
  .text { display: flex; align-items: center; gap: 6px; padding-right: 26px; }
  .name { flex: 0 1 auto; font-size: 12px; }
  .stats { flex: none; min-height: 0; }
  .pts { top: 50%; translate: 0 -50%; min-width: 18px; height: 18px; font-size: 12px; }
}
</style>
