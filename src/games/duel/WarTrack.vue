<script setup lang="ts">
/** 军事轨道：左边是自己的首都，右边是对方的。标记往右走说明自己占优。 */
import { Castle } from 'lucide-vue-next'
import { computed } from 'vue'
import { CAPITAL, FINES } from './data'

const props = defineProps<{ lead: number; mine: boolean[]; theirs: boolean[]; names: [string, string] }>()
const cells = Array.from({ length: CAPITAL * 2 + 1 }, (_, i) => i - CAPITAL)
/** 第 n 格的中心 */
const at = (n: number) => `${((n + CAPITAL + 0.5) / cells.length) * 100}%`
const fines = computed(() => FINES.flatMap((f, i) => [{ at: -f.at, coins: f.coins, on: props.mine[i]! }, { at: f.at, coins: f.coins, on: props.theirs[i]! }]))
const left = computed(() => CAPITAL - Math.abs(props.lead))
/** 离首都 3 格以内就报警 */
const danger = computed(() => (left.value > 3 ? 0 : props.lead < 0 ? -1 : 1))
const text = computed(() => (props.lead === 0 ? '冲突标记在正中' : `${props.lead > 0 ? props.names[0] : props.names[1]}占优，离${props.lead > 0 ? props.names[1] : props.names[0]}的首都还有 ${left.value} 格`))
</script>

<template>
  <div class="war" :class="{ hot: danger }" role="img" :aria-label="`军事：${text}`" :data-tip="`军事|${text}。标记第一次进到第 3、第 6 格时，那一侧的玩家分别失去 2 金、5 金；终局按位置得 2、5、10 分`" data-tip-tap>
    <span class="cap home" :class="{ siege: danger < 0 }"><Castle :size="20" /></span>
    <span class="lane">
      <i v-for="n in cells" :key="n" class="cell" :class="[n < 0 ? 'l' : n > 0 ? 'r' : 'mid', Math.abs(n) >= 6 ? 'deep' : Math.abs(n) >= 3 ? 'near' : '']" />
      <b v-for="f in fines" :key="f.at" class="fine num" :class="{ used: !f.on }" :style="{ left: at(f.at) }">-{{ f.coins }}</b>
      <span class="pawn" :style="{ left: at(lead) }"><svg viewBox="-1 -1 26 34" aria-hidden="true"><path d="M12 1c4 0 6 2.500 6 5.500 0 2-1 3.500-2.500 4.500L18 22h2.500v4H3.500v-4H6l2.500-11C7 10 6 8.500 6 6.500 6 3.500 8 1 12 1Z" fill="#e0603f" /><path d="M12 1c4 0 6 2.500 6 5.500 0 2-1 3.500-2.500 4.500L18 22h2.500v4H12Z" fill="#b53a1d" /><path d="M12 1c4 0 6 2.500 6 5.500 0 2-1 3.500-2.500 4.500L18 22h2.500v4H3.500v-4H6l2.500-11C7 10 6 8.500 6 6.500 6 3.500 8 1 12 1Z" fill="none" stroke="#211b16" stroke-width="1.700" stroke-linejoin="round" /><rect x="2" y="26" width="20" height="5" rx="2" fill="#c98f4c" stroke="#211b16" stroke-width="1.700" /><circle cx="10" cy="5.500" r="1.600" fill="#fff3da" fill-opacity=".75" /></svg></span>
    </span>
    <span class="cap away" :class="{ siege: danger > 0 }"><Castle :size="20" /></span>
  </div>
</template>

<style scoped>
.war { display: flex; align-items: center; gap: 6px; min-width: 0; height: 40px; }
.cap { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border: 1.5px solid var(--ink); border-radius: 11px; color: var(--ivory); box-shadow: 0 2.5px 0 var(--base); }
.home { --base: #1f486e; background: linear-gradient(160deg, #4c86b8, #2d6699); } .away { --base: #7c2411; background: linear-gradient(160deg, #e06a48, #b53a1d); }
/* 轨道是一条木槽，彩格嵌在里面。
   格子之间的缝用内描边画，宽度才是严格的十九等分，标记能对准格子中心 */
.lane { position: relative; flex: 1; min-width: 0; display: flex; height: 26px; margin: 0 4px; border-radius: 5px; background: #c98f4c; box-shadow: 0 0 0 3px #c98f4c, 0 0 0 4.5px var(--ink), 0 2.5px 0 4.5px #6b4e38; }
.cell { flex: 1; min-width: 0; border: solid transparent; border-width: 0 1px; border-radius: 5px; background: #f6e2ae; background-clip: padding-box !important; }
.l { background: #bcd3e0; } .r { background: #f3c9b3; } .l.near { background: #7ea9c8; } .r.near { background: #e48f6d; } .l.deep { background: #2d6699; } .r.deep { background: #b53a1d; } .mid { background: #fdf3d6; }
.fine { position: absolute; z-index: 1; top: 50%; display: grid; place-items: center; min-width: 21px; height: 17px; padding: 0 2px; border-radius: 6px; border: 1px solid var(--ink); background: #ecb94f; color: #3a2606; font-size: 11px; font-weight: 800; translate: -50% -50%; transition: opacity .3s, scale .3s var(--ease-spring); }
.used { opacity: 0; scale: .4; }
.pawn { position: absolute; z-index: 2; bottom: -3px; width: 24px; height: 34px; translate: -50% 0; transition: left .17s linear; filter: drop-shadow(0 2px 1px #211b1666); }
.pawn svg { display: block; width: 100%; height: 100%; }
@container du (max-width: 859px) { .war { height: 34px; } .cap { width: 32px; height: 32px; } .lane { height: 22px; } .pawn { width: 21px; height: 30px; } }
@media (prefers-reduced-motion: no-preference) { .siege { animation: siege .8s ease-in-out infinite alternate; } }
.siege { --base: #7a1d18; background: linear-gradient(160deg, #e8694f, #b92f2a); }
@keyframes siege { to { box-shadow: 0 0 0 4px #d94a2b73, 0 0 14px #d94a2b99; } }
</style>
