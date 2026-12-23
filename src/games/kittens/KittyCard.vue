<script setup lang="ts">
/** 牌面：整幅插画，左上角一条竖排牌名，手牌叠住时也认得出。kind 为 null 时是牌背。 */
import { Bomb, Cat, ChevronsRight, Eye, Gift, OctagonX, Scissors, Shuffle, Swords } from 'lucide-vue-next'
import { computed, type Component } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { INFO, isCat, type Kind } from './data'
import KittyArt from './KittyArt.vue'

const props = defineProps<{ kind: Kind | null; lift?: boolean; /** 小尺寸：只留插画和图标 */ mini?: boolean }>()
const ICONS: Partial<Record<Kind, Component>> = { bomb: Bomb, defuse: Scissors, attack: Swords, favor: Gift, nope: OctagonX, shuffle: Shuffle, skip: ChevronsRight, future: Eye }
const info = computed(() => (props.kind ? INFO[props.kind] : null))
const icon = computed(() => (props.kind ? (isCat(props.kind) ? Cat : ICONS[props.kind]!) : null))
</script>

<template>
  <span class="kitty-card" :class="{ 'card-lift': lift, mini, back: !kind }" role="img" :aria-label="info?.name ?? '牌背'" :style="info ? { '--tone': info.tone } : undefined">
    <template v-if="kind && info">
      <AssetImage :src="`kittens/${kind}`" class="kc-art"><template #fallback><KittyArt :kind="kind" class="kc-art" /></template></AssetImage>
      <span class="kc-tab"><component :is="icon" class="kc-icon" aria-hidden="true" /><b v-if="!mini">{{ info.name }}</b></span>
    </template>
    <svg v-else viewBox="0 0 100 144" preserveAspectRatio="none" aria-hidden="true">
      <rect width="100" height="144" fill="#2c2350" /><g stroke="#43367a" stroke-width="5"><path v-for="i in 14" :key="i" :d="`M${i * 20 - 150} 150 ${i * 20} -6`" /></g>
      <rect x="7" y="7" width="86" height="130" rx="7" fill="none" stroke="#f0b35a" stroke-width="2" />
      <circle cx="50" cy="72" r="30" fill="#f0b35a" /><circle cx="50" cy="72" r="26" fill="#2c2350" />
      <g fill="#ff8a6b"><path d="M50 72c10 0 16 7 16 13s-7 7-16 7-16-1-16-7 6-13 16-13Z" /><ellipse cx="33" cy="68" rx="5" ry="6.500" transform="rotate(-24 33 68)" /><ellipse cx="44" cy="59" rx="5" ry="7" transform="rotate(-8 44 59)" /><ellipse cx="56" cy="59" rx="5" ry="7" transform="rotate(8 56 59)" /><ellipse cx="67" cy="68" rx="5" ry="6.500" transform="rotate(24 67 68)" /></g>
      <path d="M50 42q0-14 10-16t12-10" fill="none" stroke="#f0b35a" stroke-width="2.600" stroke-linecap="round" /><path d="m73 9 1.800 4.600 4.800.6-3.500 3.200 1 4.800-4.100-2.500-4.200 2.500 1.100-4.800-3.500-3.200 4.800-.6Z" fill="#ffe14a" />
    </svg>
  </span>
</template>

<style scoped>
.kitty-card { position: relative; display: block; width: 100%; aspect-ratio: 1 / 1.4; overflow: hidden; container-type: inline-size; border-radius: 9% / 6.4%; background: #fff; box-shadow: 0 0 0 1px #0000002e, 0 2px 5px #0004, var(--lift-shadow, 0 0 #0000); }
/* 牌边：一圈米白，像真的卡纸 */
.kitty-card::before { content: ''; position: absolute; z-index: 2; inset: 0; border: max(1.5px, 3.2cqw) solid #fffaf0; border-radius: inherit; pointer-events: none; }
.kitty-card > svg, .kc-art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.kc-tab { position: absolute; z-index: 3; top: 0; left: 0; display: flex; flex-direction: column; align-items: center; gap: 2cqw; width: max(17px, 24cqw); padding: 6cqw 0 6cqw; border-radius: 0 0 9cqw 0; background: var(--tone); color: #fff; box-shadow: 0 1px 4px #0005; }
.kc-tab b { font-size: max(11px, 15.5cqw); font-weight: 750; line-height: 1.08; writing-mode: vertical-rl; }
.kc-icon { width: max(12px, 16cqw); height: max(12px, 16cqw); stroke-width: 2.5; }
.mini .kc-tab { width: 46cqw; padding: 5cqw 0; border-radius: 0 0 14cqw 0; } .mini .kc-icon { width: 34cqw; height: 34cqw; }
.back { background: #2c2350; } .back::before { border-color: #f6ead2; }
</style>
