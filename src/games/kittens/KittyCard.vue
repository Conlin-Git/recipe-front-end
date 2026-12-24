<script setup lang="ts">
/** 牌面：整幅插画，左上角一条竖排牌名，手牌叠住时也认得出。kind 为 null 时是牌背。 */
import { Bomb, Cat, ChevronsRight, Eye, Gift, OctagonX, Scissors, Shuffle, Swords } from 'lucide-vue-next'
import { computed, type Component } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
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
    <CardBack v-else class="kc-back" seal="猫" />
  </span>
</template>

<style scoped>
.kitty-card { position: relative; display: block; width: 100%; aspect-ratio: 1 / 1.4; overflow: hidden; container-type: inline-size; border-radius: 9% / 6.4%; background: var(--ivory); box-shadow: 0 2.5px 0 var(--ivory-edge), 0 4px 7px -2px #21181059, var(--lift-shadow, 0 0 #0000); }
/* 牌边：外圈墨线，里面一圈象牙白，像真的卡纸 */
.kitty-card::before { content: ''; position: absolute; z-index: 2; inset: 0; border: max(2px, 4.6cqw) solid var(--ivory); border-radius: inherit; outline: clamp(1px, 2.2cqw, 2px) solid var(--ink); outline-offset: calc(-1 * clamp(1px, 2.2cqw, 2px)); pointer-events: none; }
.kc-back, .kc-art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.kc-tab { position: absolute; z-index: 3; top: 0; left: 0; display: flex; flex-direction: column; align-items: center; gap: 2cqw; width: max(17px, 24cqw); padding: 6cqw 0 6cqw; border: solid var(--ink); border-width: clamp(1px, 2.2cqw, 2px); border-radius: 0 0 9cqw 0; background: var(--tone); color: var(--ivory); }
.kc-tab b { font-size: max(11px, 15.5cqw); font-weight: 750; line-height: 1.08; writing-mode: vertical-rl; }
.kc-icon { width: max(12px, 16cqw); height: max(12px, 16cqw); stroke-width: 2.5; }
.mini { box-shadow: 0 1.5px 0 var(--ivory-edge); } .mini .kc-tab { width: 46cqw; padding: 5cqw 0; border-radius: 0 0 14cqw 0; } .mini .kc-icon { width: 34cqw; height: 34cqw; }
.back::before { border-color: transparent; }
[data-theme='dark'] .kitty-card { filter: brightness(.88); } [data-theme='dark'] .kc-back { filter: none; }
</style>
