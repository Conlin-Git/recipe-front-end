<script lang="ts">
/** 列里的一格：地块可能已经拿走，国王可能还没站上来 */
export interface Stand { key: string; id: number | null; king: number | null; order: number; state: 'wait' | 'now' | 'gone' | 'free' | 'taken'; tip?: string }
</script>

<script setup lang="ts">
/** 一列地块。本轮按顺序行动，下一轮用来选；两列共用。 */
import { dominoOf } from './data'
import DominoCard from './DominoCard.vue'
import KingPawn from './KingPawn.vue'

defineProps<{ kind: 'row' | 'next'; title: string; stands: Stand[]; /** 可以选，点了站国王 */ ready?: boolean; picked?: number | null; /** 正在飞走的国王，原位先隐去 */ leaving?: string }>()
const emit = defineEmits<{ hover: [id: number | null]; press: [id: number, touch: boolean] }>()
let touch = false as boolean
/** 右边那格有三个皇冠时，国王往左让一让，别压住皇冠 */
const aside = (id: number | null) => (id !== null && dominoOf(id).halves[1].crowns > 2 ? '40%' : undefined)
function onClick(id: number | null) { if (id !== null) emit('press', id, touch); touch = false }
</script>

<template>
  <section class="lane" :class="kind" :aria-label="title">
    <h3>{{ title }}</h3>
    <ol>
      <li v-for="(s, i) in stands" :key="s.key" :class="s.state" :style="{ '--i': i }">
        <button
          v-if="kind === 'next' && s.id !== null" type="button" class="spot" :class="{ can: ready && s.state === 'free', chosen: picked === s.id }" :disabled="!ready || s.state !== 'free'" :data-next="s.id" :data-tip="s.tip" :aria-pressed="picked === s.id" :aria-label="s.tip?.replace('|', '，')"
          @pointerdown="touch = $event.pointerType !== 'mouse'" @pointerenter="$event.pointerType === 'mouse' && emit('hover', s.id)" @pointerleave="$event.pointerType === 'mouse' && emit('hover', null)" @click="onClick(s.id)"
        ><DominoCard :id="s.id" /><i class="base" :style="{ left: aside(s.id) }"><KingPawn v-if="s.king !== null" :seat="s.king" :order="s.order" /></i></button>
        <span v-else class="spot" :data-tip="s.tip" :data-row="s.id ?? undefined"><DominoCard v-if="s.id !== null" :id="s.id" /><span v-else class="hollow" /><i v-if="s.king !== null" class="base" :class="{ off: leaving === s.key }" :style="{ left: aside(s.id) }" :data-king="i"><KingPawn :seat="s.king" :order="s.order" /></i></span>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.lane { display: flex; align-items: center; gap: 6px; min-width: 0; }
h3 { flex: none; width: 18px; font-size: 12px; font-weight: 600; line-height: 1.15; text-align: center; color: var(--text); }
ol { display: flex; gap: 6px; margin: 0; padding: 0; list-style: none; }
.spot { position: relative; display: block; width: var(--tw); padding: 0; border: 0; border-radius: 9px; background: none; transition: transform .28s var(--ease-spring), opacity .25s, filter .25s; }
.hollow { display: block; aspect-ratio: 2; border: 1.5px dashed var(--border-strong); border-radius: 8px; background: var(--surface-2); }
.base { position: absolute; left: 50%; top: 50%; width: calc(var(--tw) * .29); aspect-ratio: 40 / 54; translate: -50% -54%; font-style: normal; filter: drop-shadow(0 2px 1.5px rgba(33, 27, 22, .45)); }
.base.off { opacity: 0; }
.now .spot { outline: 3px solid var(--accent); outline-offset: 2px; }
.gone .spot { opacity: .45; }
/* 地块缩小时，点击区仍有 40px 高 */
.can::after { content: ''; position: absolute; inset: -3px; }
.can { cursor: pointer; outline: 2px solid var(--accent-border); outline-offset: 2px; }
.chosen { transform: scale(1.06); outline: 3px solid var(--accent); }
@media (hover: hover) { .can:hover { transform: translateY(-3px); outline-color: var(--accent); } }
@media (prefers-reduced-motion: no-preference) {
  .next li { animation: turn-up .42s var(--ease-out) backwards; animation-delay: calc(var(--i) * 70ms); }
  .row li { animation: move-in .36s var(--ease-out) backwards; animation-delay: calc(var(--i) * 30ms); }
}
@keyframes turn-up { from { opacity: 0; transform: perspective(500px) rotateY(88deg); } }
@keyframes move-in { from { opacity: 0; transform: translate(var(--from-x, 0), var(--from-y, 40px)); } }
button.spot { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
</style>
