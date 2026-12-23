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
      <span class="pawn" :style="{ left: at(lead) }"><svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 1c4 0 6 2.500 6 5.500 0 2-1 3.500-2.500 4.500L18 22h2.500v4H3.500v-4H6l2.500-11C7 10 6 8.500 6 6.500 6 3.500 8 1 12 1Z" fill="#e0483f" /><path d="M12 1c4 0 6 2.500 6 5.500 0 2-1 3.500-2.500 4.500L18 22h2.500v4H12Z" fill="#a82822" /><rect x="2" y="26" width="20" height="5" rx="2" fill="#7a1a16" /><circle cx="10" cy="5.500" r="1.600" fill="#fff" fill-opacity=".75" /></svg></span>
    </span>
    <span class="cap away" :class="{ siege: danger > 0 }"><Castle :size="20" /></span>
  </div>
</template>

<style scoped>
.war { display: flex; align-items: center; gap: 6px; min-width: 0; height: 40px; }
.cap { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 11px; color: #fff; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .25), 0 2px 5px rgba(0, 0, 0, .3); }
.home { background: linear-gradient(160deg, #4f7fe0, #2b4fa8); } .away { background: linear-gradient(160deg, #e07a4f, #a8452b); }
/* 格子之间的缝用内描边画，宽度才是严格的十九等分，标记能对准格子中心 */
.lane { position: relative; flex: 1; min-width: 0; display: flex; height: 26px; margin: 0 4px; }
.cell { flex: 1; min-width: 0; border: solid transparent; border-width: 0 1px; border-radius: 5px; background: #56657f; background-clip: padding-box !important; }
.l { background: #6d8fc9; } .r { background: #cf9478; } .l.near { background: #4d74bd; } .r.near { background: #c4704b; } .l.deep { background: #3355a0; } .r.deep { background: #a84a2a; } .mid { background: #d8c28a; }
.fine { position: absolute; z-index: 1; top: 50%; display: grid; place-items: center; min-width: 21px; height: 17px; padding: 0 2px; border-radius: 6px; background: #f3c64b; color: #573904; font-size: 11px; font-weight: 800; translate: -50% -50%; box-shadow: 0 1px 3px rgba(0, 0, 0, .4); transition: opacity .3s, scale .3s var(--ease-spring); }
.used { opacity: 0; scale: .4; }
.pawn { position: absolute; z-index: 2; bottom: -3px; width: 24px; height: 34px; translate: -50% 0; transition: left .17s linear; filter: drop-shadow(0 3px 3px rgba(0, 0, 0, .45)); }
.pawn svg { display: block; width: 100%; height: 100%; }
@container du (max-width: 859px) { .war { height: 34px; } .cap { width: 32px; height: 32px; } .lane { height: 22px; } .pawn { width: 21px; height: 30px; } }
@media (prefers-reduced-motion: no-preference) { .siege { animation: siege .8s ease-in-out infinite alternate; } }
.siege { background: linear-gradient(160deg, #ff6a5c, #c0201a); }
@keyframes siege { to { box-shadow: 0 0 0 4px rgba(239, 68, 68, .45), 0 0 18px rgba(239, 68, 68, .8); } }
</style>
