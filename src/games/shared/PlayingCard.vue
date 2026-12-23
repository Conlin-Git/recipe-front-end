<script setup lang="ts">
/**
 * 通用牌：不给 card 是牌背；给标准扑克编号画扑克牌面；用默认插槽可以整张换成自己的牌面。
 * 尺寸由外层宽度决定，牌面里的字号用 cqw。lift：桌面悬停抬起并扫光。
 */
import { computed } from 'vue'
import { cardName, faceOf, isJoker, isRed } from './cards'

const props = defineProps<{ card?: string | null; lift?: boolean; dim?: boolean; label?: string }>()
const SHAPE: Record<string, string> = {
  S: 'M12 2C9 7 3 10 3 15a4.500 4.500 0 0 0 7.500 3.300L9 22h6l-1.500-3.700A4.500 4.500 0 0 0 21 15c0-5-6-8-9-13Z',
  H: 'M12 21C5 15 2 11.500 2 8a5 5 0 0 1 10-1.500A5 5 0 0 1 22 8c0 3.500-3 7-10 13Z',
  D: 'M12 1.500 20 12l-8 10.500L4 12Z',
  C: 'M12 2a4.500 4.500 0 0 1 4 6.600A4.500 4.500 0 1 1 13.500 16l1.500 6H9l1.500-6A4.500 4.500 0 1 1 8 8.600 4.500 4.500 0 0 1 12 2Z',
}
const suit = computed(() => (props.card ? SHAPE[props.card[0]!] : undefined))
const court = computed(() => !!props.card && 'JQK'.includes(props.card[1]!))
const aria = computed(() => props.label ?? (props.card ? cardName(props.card) : '牌背'))
</script>

<template>
  <span class="playing-card" :class="{ 'card-lift': lift, dim, red: card && isRed(card), back: !card && !$slots.default }" role="img" :aria-label="aria">
    <slot>
      <template v-if="card && isJoker(card)"><span class="corner joker">JOKER</span><svg class="center" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.800 6.200 6.700.700-5 4.500 1.400 6.600L12 16.600 6.100 20l1.400-6.600-5-4.500 6.700-.700Z" /></svg></template>
      <template v-else-if="card">
        <span class="corner"><b>{{ faceOf(card) }}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="suit" /></svg></span>
        <span v-if="court" class="court"><b>{{ faceOf(card) }}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="suit" /></svg></span>
        <svg v-else class="center" viewBox="0 0 24 24" aria-hidden="true"><path :d="suit" /></svg>
        <span class="corner turned" aria-hidden="true"><b>{{ faceOf(card) }}</b><svg viewBox="0 0 24 24"><path :d="suit" /></svg></span>
      </template>
    </slot>
  </span>
</template>

<style scoped>
.playing-card { --ink: #1b1c21; position: relative; display: block; width: 100%; aspect-ratio: 5 / 7; overflow: hidden; border: 1px solid #0f172a2e; border-radius: 9% / 6.500%; background: linear-gradient(160deg, #ffffff, #eef1f6); color: var(--ink); container-type: inline-size; }
.playing-card { box-shadow: 0 1px 2px #0003, 0 3px 8px #0002, var(--lift-shadow, 0 0 #0000); }
.red { --ink: #d02f2a; }
.dim { filter: brightness(.68) saturate(.75); }
.back { border-color: #ffffff40; background: repeating-linear-gradient(45deg, #ffffff14 0 5cqw, transparent 5cqw 10cqw), linear-gradient(160deg, #4f46e5, #312e81); }
.back::before { content: ''; position: absolute; inset: 6%; border: 1.500px solid #ffffff59; border-radius: inherit; }
svg { fill: var(--ink); }
.corner { position: absolute; left: 7%; top: 4.500%; display: grid; justify-items: center; line-height: 1; }
.corner b { font-size: 27cqw; font-weight: 800; letter-spacing: -.060em; }
.corner svg { width: 17cqw; height: 17cqw; margin-top: 2cqw; }
.turned { left: auto; top: auto; right: 7%; bottom: 4.500%; transform: rotate(180deg); }
.center { position: absolute; left: 50%; top: 54%; width: 46cqw; height: 46cqw; transform: translate(-50%, -50%); }
.court { position: absolute; left: 50%; top: 54%; display: grid; place-items: center; width: 50cqw; height: 66cqw; border: 1.500px solid color-mix(in srgb, var(--ink) 45%, transparent); border-radius: 7cqw; background: color-mix(in srgb, var(--ink) 9%, transparent); transform: translate(-50%, -50%); }
.court b { font: 700 36cqw/1 Georgia, 'Times New Roman', serif; } .court svg { width: 17cqw; height: 17cqw; margin-top: -8cqw; }
.joker { font-size: 12cqw; font-weight: 800; line-height: 1.080; writing-mode: vertical-rl; text-orientation: upright; letter-spacing: -.080em; }
</style>
