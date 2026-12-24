<script setup lang="ts">
/** 五个任务圆盘：没做的写人数，做完的显示成败和失败张数；需要两张失败的那一轮单独标出。 */
import { computed } from 'vue'
import { needOf, ROUNDS, sizeOf } from './data'
import type { Quest } from './rules'

const props = defineProps<{ players: number; round: number; quests: Quest[]; over: boolean; label: (seat: number) => string }>()
const discs = computed(() => Array.from({ length: ROUNDS }, (_, i) => {
  const quest = props.quests.find((q) => q.round === i) ?? null, size = sizeOf(props.players, i), need = needOf(props.players, i)
  const note = quest ? (quest.fails ? `${quest.fails} 张失败` : '全部成功') : need > 1 ? '2 张才败' : ''
  return {
    i, size, need, quest, note, now: !props.over && !quest && i === props.round,
    tip: `第 ${i + 1} 轮任务，派 ${size} 人|${quest ? `${quest.ok ? '任务成功' : '任务失败'}，翻出 ${quest.fails} 张失败。去的是${quest.team.map(props.label).join('、')}。` : need > 1 ? '这一轮要翻出两张失败才算失败。' : '翻出一张失败就算失败。'}`,
  }
}))
</script>

<template>
  <ol class="quest-track" aria-label="五轮任务">
    <li v-for="d in discs" :key="d.i" :class="{ now: d.now, won: d.quest?.ok, lost: d.quest && !d.quest.ok }" :data-disc="d.i" :data-tip="d.tip" data-tip-tap tabindex="0" :aria-label="d.tip.replace('|', '，')">
      <span class="disc">
        <svg v-if="d.quest?.ok" viewBox="0 0 40 40" aria-hidden="true"><path d="M12 9h16c0 11-3 16-6 17.500V31l5 3H13l5-3v-4.500C15 25 12 20 12 9z" fill="#fffdf7" /><path d="M20 9h8c0 11-3 16-6 17.500V31l5 3h-7z" fill="#f0cd7c" /></svg>
        <svg v-else-if="d.quest" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4l3.500 6v8l-7 4V10z" fill="#fffdf7" /><path d="M16.500 25l7-4v5h-7z" fill="#f3cdb8" /><path d="M11 26h18v3.500H11zM18 29.500h4V35h-4z" fill="#f6d365" /></svg>
        <b v-else class="num">{{ d.size }}</b>
        <i v-if="d.quest" class="count num">{{ d.size }}</i><i v-else-if="d.need > 1" class="twin" aria-hidden="true"><u /><u /></i>
      </span>
      <small>{{ d.note }}</small>
    </li>
  </ol>
</template>

<style scoped>
.quest-track { --disc: 44px; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; margin: 0; padding: 0; list-style: none; }
li { position: relative; display: grid; justify-items: center; gap: 2px; min-width: 0; border-radius: 12px; }
/* 圆盘之间的连线 */
li + li::before { content: ''; position: absolute; top: calc(var(--disc) / 2 - 1.5px); right: calc(50% + var(--disc) / 2); left: calc(-50% + var(--disc) / 2 - 4px); height: 3px; background: var(--border-strong); }
.disc { position: relative; display: grid; place-items: center; width: var(--disc); height: var(--disc); border: 1.5px solid var(--ink); border-radius: 50%; background: radial-gradient(circle, #fdf5e0 58%, #d9a95c 60%); color: #4a3a22; box-shadow: 0 2.5px 0 #8c6239; transition: background-color .3s; }
.disc b { font-size: calc(var(--disc) * .46); font-weight: 800; line-height: 1; } .disc svg { width: 76%; height: 76%; }
.won .disc { background: radial-gradient(circle, #2d6699 58%, #8fb9d6 60%); box-shadow: 0 2.5px 0 #1f486e; } .lost .disc { background: radial-gradient(circle, #c23f22 58%, #f0a58a 60%); box-shadow: 0 2.5px 0 #7c2411; }
.won .disc, .lost .disc { animation: settle .5s var(--ease-spring) backwards; }
@keyframes settle { from { transform: scale(.5) rotate(-24deg); opacity: 0; } }
.count, .twin { position: absolute; right: -5px; bottom: -4px; display: grid; place-items: center; min-width: 18px; height: 18px; border: 1.3px solid var(--ink); border-radius: 9px; background: #fdf5e0; color: #4a3a22; font-size: 11px; font-style: normal; font-weight: 750; line-height: 1; }
.twin { right: -11px; bottom: -6px; grid-auto-flow: column; gap: 2px; padding: 0 4px; } .twin u { width: 6px; height: 9px; border-radius: 2px; background: #c23f22; }
small { min-height: 15px; color: var(--text); font-size: 11px; line-height: 15px; white-space: nowrap; } .won small { color: var(--sky); } .lost small { color: var(--accent); }
.now .disc { box-shadow: 0 0 0 4px var(--amber-bg), 0 0 0 5.5px var(--brass); }
@media (prefers-reduced-motion: no-preference) { .now .disc { animation: halo 1.6s ease-in-out infinite alternate; } }
@keyframes halo { to { box-shadow: 0 0 0 8px var(--amber-bg), 0 0 0 5.5px var(--brass); } }
@container av (min-width: 760px) and (min-height: 520px) { .quest-track { --disc: clamp(56px, 6.6cqw, 72px); gap: 10px; } li + li::before { left: calc(-50% + var(--disc) / 2 - 10px); } small { font-size: 13px; line-height: 19px; min-height: 19px; } .count { min-width: 22px; height: 22px; border-radius: 11px; font-size: 13px; } .twin { height: 20px; } }
@container av (min-width: 540px) and (max-height: 519.98px) { .quest-track { --disc: 36px; } small { min-height: 14px; line-height: 14px; } }
@container av (min-width: 540px) and (max-height: 210px) { .quest-track { --disc: 28px; } small { display: none; } .count, .twin { right: -8px; min-width: 15px; height: 15px; } .twin u { width: 4px; height: 7px; } }
</style>
