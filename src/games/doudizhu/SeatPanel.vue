<script setup lang="ts">
/** 对手的座位：身份、名字、剩余张数、总积分。剩一两张时报警。 */
import { AlarmClock } from 'lucide-vue-next'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import PlayingCard from '../shared/PlayingCard.vue'
import RoleIcon from './RoleIcon.vue'

defineProps<{
  seat: number
  name: string
  /** 还没定地主时为 null */
  landlord: boolean | null
  count: number
  total: number
  active: boolean
  /** 他加倍了 */
  twice?: boolean
  /** 坐在右边，左右镜像 */
  right?: boolean
  /** 限时还剩几秒 */
  left: number | null
  /** 复盘拖动进度时不飘分数 */
  quiet?: boolean
}>()
const signed = (n: number) => `${n > 0 ? '+' : ''}${n} 分`
</script>

<template>
  <article class="seat" :class="{ on: active, right, few: count > 0 && count <= 2 }" :data-seat="seat" :aria-label="`${name}${landlord === null ? '' : landlord ? '，地主' : '，农民'}${twice ? '，加倍了' : ''}，剩 ${count} 张，积分 ${total}`">
    <span class="stack" data-stack><span v-for="i in Math.min(3, Math.ceil(count / 6))" :key="i" class="back" :style="{ '--i': i - 1 }"><PlayingCard /></span><b class="num">{{ count }}</b></span>
    <span class="who">
      <b>{{ name }}</b>
      <span class="line"><em v-if="landlord !== null" :class="{ lord: landlord }"><RoleIcon :landlord="landlord" />{{ landlord ? '地主' : '农民' }}</em><i v-if="twice" class="twice">×2</i><span class="total"><RollingNumber :value="total" :format="signed" /></span></span>
    </span>
    <FloatingDelta class="rise" :value="quiet ? undefined : total" />
    <i v-if="count > 0 && count <= 2" class="alarm">只剩 {{ count }} 张</i>
    <i v-if="active && left !== null" class="clock num" :class="{ late: left <= 5 }"><AlarmClock :size="13" />{{ left }}</i>
  </article>
</template>

<style scoped>
.seat { position: relative; display: flex; align-items: center; gap: 12px; min-width: 0; padding: 7px 10px 7px 8px; border: 1.5px solid var(--border-strong); border-radius: 15px; background: var(--surface); color: var(--text-h); box-shadow: 0 2.5px 0 var(--edge-3d); transition: border-color .2s, box-shadow .25s; }
.right { flex-direction: row-reverse; padding: 7px 8px 7px 10px; text-align: right; }
.on { border-color: var(--accent); box-shadow: 0 2.5px 0 var(--edge-3d), 0 0 0 4px var(--accent-bg); }
.stack { position: relative; flex: none; width: var(--stack, 32px); aspect-ratio: 5 / 7; }
.back { position: absolute; inset: 0; transform: translate(calc(var(--i) * 2px), calc(var(--i) * -2px)); }
/* 张数盖在牌背的方印上，用象牙小牌托底，压着麻叶纹也读得清 */
.stack b { position: absolute; inset: 0; display: grid; place-items: center; width: 1.62em; height: 1.4em; margin: auto; border: 1.5px solid var(--ink); border-radius: .4em; background: var(--ivory); color: var(--ink); font-size: 16px; font-weight: 800; line-height: 1; }
.who { flex: 1; min-width: 0; line-height: 1.4; } .who > b { display: block; overflow: hidden; font-size: 13px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.line { display: flex; align-items: center; gap: 7px; min-height: 20px; font-size: 12px; white-space: nowrap; } .right .line { flex-direction: row-reverse; }
em { display: inline-flex; align-items: center; gap: 3px; color: var(--emerald); font-style: normal; font-weight: 650; } em svg { font-size: 17px; } .lord { color: var(--amber); }
/* 手机竖屏名牌窄，加倍的标记挂在上沿，和倒计时各占一角 */
.twice { position: absolute; top: -8px; left: 8px; padding: 0 6px; border-radius: 8px; background: var(--danger); color: var(--surface); font-size: 11px; font-style: normal; font-weight: 750; line-height: 16px; } .right .twice { left: auto; right: 8px; }
@container ddz (min-width: 540px) { .twice { position: static; } }
.total { color: var(--text); font-weight: 600; } .rise { top: 34px; } .rise :deep(i) { font-size: 20px; }
/* 手机竖屏放不下，总分看上面的玩家条 */
@container ddz (max-width: 539.98px) { .total { display: none; } }
.alarm, .clock { position: absolute; bottom: -9px; padding: 0 8px; border-radius: 9px; background: var(--danger); color: var(--surface); font-size: 11.5px; font-style: normal; font-weight: 700; line-height: 18px; white-space: nowrap; }
.alarm { left: 8px; } .right .alarm { left: auto; right: 8px; }
.clock { top: -8px; bottom: auto; right: 8px; display: flex; align-items: center; gap: 3px; background: var(--text-h); } .right .clock { right: auto; left: 8px; } .late { background: var(--danger); }
.few { border-color: var(--danger); }
@media (prefers-reduced-motion: no-preference) { .few { animation: warn .8s ease-in-out infinite alternate; } }
@keyframes warn { to { box-shadow: 0 2.5px 0 var(--edge-3d), 0 0 0 4px color-mix(in srgb, var(--danger) 22%, transparent); } }
@container ddz (min-width: 760px) and (min-height: 480px) {
  .seat { --stack: 46px; gap: 16px; min-width: 210px; padding: 12px 18px 12px 14px; border-radius: 19px; } .right { padding: 12px 14px 12px 18px; }
  .stack b { font-size: 23px; } .who > b { font-size: 15px; } .line { min-height: 25px; gap: 11px; font-size: 14px; } em svg { font-size: 21px; } .alarm { font-size: 12.5px; line-height: 21px; bottom: -11px; } .clock { font-size: 13px; line-height: 21px; }
}
@container ddz (max-height: 479.98px) and (min-width: 410px) {
  .seat { --stack: 26px; padding: 3px 8px; gap: 7px; }
  .stack b { font-size: 14px; }
  .who { line-height: 1.25; }
  .total, .alarm { display: none; }
  .few .stack b { color: var(--on-accent); background: var(--accent-solid); }
  .line { min-height: 17px; gap: 3px; }
  .clock { position: static; padding: 0 4px; }
}
@container ddz (max-height: 244px) and (min-width: 410px) {
  .seat { --stack: 20px; gap: 5px; padding: 2px 7px; }
  .stack b { font-size: 12px; }
  .who { display: flex; align-items: center; gap: 5px; }
  .right .who { flex-direction: row-reverse; }
  .who > b { min-width: 0; font-size: 12px; }
  .line em svg, .twice { display: none; }
}
@container ddz (max-width: 380px) {
  .seat { --stack: 25px; padding-inline: 6px; gap: 6px; }
  .stack b { font-size: 13px; }
  .who > b { font-size: 12px; }
}
</style>
