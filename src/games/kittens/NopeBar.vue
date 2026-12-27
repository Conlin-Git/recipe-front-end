<script setup lang="ts">
/** 否决窗口：谁对谁用了什么、现在有没有效、还剩多久，以及「否决 / 不否决」。 */
import { Check, OctagonX } from 'lucide-vue-next'
import { computed } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import type { Seat } from '../core/types'
import CountBar from './CountBar.vue'
import { phrase } from './explain'
import { lastActor, type Pending, standing, WINDOW } from './rules'

const props = defineProps<{
  pending: Pending
  who: (seat: Seat) => string
  /** 如果是攻击：由谁连续进行几个回合 */
  hit: { seat: Seat; turns: number }
  now: () => number
  /** 我的座位；观战、复盘为 null */
  me: Seat | null
  alive: boolean
  /** 现在轮得到我表态 */
  can: boolean
  /** 已经按下，等确认 */
  busy: boolean
  /** 我手里的否决张数，只显示给自己 */
  cards: number
  replay: boolean
}>()
const emit = defineEmits<{ nope: []; pass: [] }>()
const valid = computed(() => standing(props.pending))
const chain = computed(() => props.pending.nopes.map((n) => props.who(n.seat)).join('、'))
/** 不能表态时说明原因 */
const waitText = computed(() => {
  if (props.replay) return ''
  if (props.me === null) return '等大家表态'
  if (!props.alive) return '你已出局，等其他人表态'
  if (lastActor(props.pending) === props.me) return '等其他人表态，没人否决就这样结算'
  return props.can ? '' : '你选了不否决，等其他人'
})
</script>

<template>
  <section class="nope-bar" :class="{ off: !valid }" aria-live="polite">
    <div class="what">
      <p>{{ who(pending.seat) + ' ' + phrase(pending, who, hit) }}</p>
      <span :key="pending.nopes.length" class="state"><Check v-if="valid" :size="15" /><OctagonX v-else :size="15" />{{ valid ? (pending.nopes.length ? '又有效了' : '现在有效') : '已被否决' }}</span>
    </div>
    <CountBar v-if="!replay" :key="pending.until" class="clock" :until="pending.until" :total="WINDOW" :now="now" label="否决倒计时" />
    <div v-if="!replay || chain" class="ops" :class="{ slim: replay }">
      <template v-if="can">
        <button v-if="cards" type="button" class="big" data-nope :disabled="busy" @click="emit('nope')"><OctagonX :size="22" /><span>{{ pending.nopes.length ? '再否决' : '否决' }}</span><small class="num">{{ cards }} 张</small></button>
        <UiButton data-pass :disabled="busy" @click="emit('pass')">不否决</UiButton>
        <span v-if="!cards" class="none">你手里没有否决</span>
      </template>
      <span v-else-if="waitText" class="none">{{ waitText }}</span>
      <span v-if="chain" class="none chain">否决 {{ pending.nopes.length }} 张：{{ chain }}</span>
    </div>
  </section>
</template>

<style scoped>
.nope-bar { display: grid; gap: 9px; width: min(560px, 100%); padding: 10px 14px 11px; border: 2px solid var(--border-strong); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow-2); animation: rise .28s var(--ease-spring); transition: border-color .2s; }
.off { border-color: var(--danger); }
@keyframes rise { from { transform: translateY(12px) scale(.97); opacity: 0; } }
.what { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.what p { min-width: 0; color: var(--text-h); font-size: 15px; line-height: 1.4; } .what p b { margin-right: 3px; font-weight: 750; }
.state { flex: none; display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 99px; background: var(--emerald-bg); color: var(--emerald); font-size: 13px; font-weight: 700; white-space: nowrap; animation: pop .3s var(--ease-spring); }
.off .state { background: #b92f1c; color: var(--ivory); }
@keyframes pop { from { transform: scale(1.5); } }
.ops { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; min-height: 44px; }
.slim { min-height: 0; } .big { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 128px; min-height: 46px; padding: 0 20px; border: 1.5px solid var(--ink); border-radius: 23px; background: #c9321f; color: var(--ivory); font-size: 18px; font-weight: 800; box-shadow: 0 3px 0 #7c1f10; cursor: pointer; }
.big small { padding: 1px 7px; border-radius: 9px; background: #5a140a80; font-size: 12px; font-weight: 650; }
.big:active { transform: translateY(3px); animation: none; box-shadow: none; }
@media (prefers-reduced-motion: no-preference) { .big { animation: call .6s ease-in-out infinite alternate; } @keyframes call { to { box-shadow: 0 3px 0 #7c1f10, 0 0 0 5px #ef7e4640, 0 0 20px 2px #f6b45a; } } }
.none { color: var(--text); font-size: 13px; line-height: 1.4; }
.chain { margin-left: auto; }
/* 宽屏：按钮放到右边，少占一行 */
@container (min-width: 540px) { .nope-bar { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px 18px; width: min(720px, 100%); } .clock { grid-row: 2; } .ops { grid-column: 2; grid-row: 1 / 3; justify-content: flex-end; gap: 5px 10px; max-width: 330px; } .chain { flex-basis: 100%; text-align: right; } .none { text-align: right; } }
/* 手机横屏：第一行说事，第二行是状态加倒计时 */
@container (min-width: 540px) and (max-height: 479.98px) {
  .nope-bar { grid-template-columns: auto minmax(0, 1fr) auto; gap: 4px 8px; padding: 5px 9px; border-radius: 13px; } .what { display: contents; } .what p { grid-column: 1 / 3; font-size: 13px; line-height: 1.3; } .state { grid-row: 2; padding: 1px 7px; font-size: 12px; } .clock { grid-column: 2; grid-row: 2; gap: 5px; } .ops { grid-column: 3; gap: 5px; max-width: 178px; min-height: 0; }
  .ops :deep(.ui-button) { min-height: 42px; padding: 0 12px; } .big { min-width: 0; min-height: 42px; padding: 0 12px; font-size: 15px; } .big small, .chain { display: none; } .none { max-width: 150px; font-size: 11.5px; line-height: 1.3; }
}
.what p { flex: 1; overflow-wrap: anywhere; }
</style>
