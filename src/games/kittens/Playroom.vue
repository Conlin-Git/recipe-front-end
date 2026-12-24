<script setup lang="ts">
/** 桌景：猫的地盘。瓦楞纸猫抓板、滚远了的毛线球、布老鼠，角落里还有一只睡着的。 */
import TableScene from '../shared/TableScene.vue'

/** 猫爪印：横、纵、转角 */
const PAWS = [[388, 700, 24], [446, 646, 40], [520, 616, 58], [596, 606, 84]] as const
</script>

<template>
  <TableScene class="playroom" tint="var(--pr-floor)">
    <g fill="none" stroke="var(--pr-seam)" stroke-width="2.2"><path v-for="y in 7" :key="y" :d="`M0 ${y * 112 - 30}H1200`" /><path d="M210 0v82M640 0v82M1010 0v82M90 82v112M470 82v112M860 82v112M300 194v112M930 194v112M130 306v112M1080 306v112M240 418v112M980 418v112M110 530v112M900 530v112M330 642v158M760 642v158" /></g>
    <!-- 中间一张圆毯，牌都在毯子上 -->
    <ellipse cx="604" cy="412" rx="396" ry="318" fill="#211b16" opacity=".07" /><ellipse cx="600" cy="402" rx="396" ry="318" fill="var(--pr-rug)" stroke="#211b16" stroke-width="2.2" stroke-opacity=".28" /><ellipse cx="600" cy="402" rx="366" ry="290" fill="none" stroke="var(--pr-trim)" stroke-width="13" stroke-dasharray="3 15" stroke-linecap="round" /><ellipse cx="600" cy="402" rx="338" ry="264" fill="none" stroke="var(--pr-trim)" stroke-width="2.4" />
    <g v-for="([x, y, a], i) in PAWS" :key="i" fill="var(--pr-paw)" :transform="`translate(${x} ${y}) rotate(${a})`"><ellipse rx="10" ry="8.500" cy="5" /><circle cx="-10" cy="-6" r="4" /><circle cx="-3.500" cy="-10" r="4" /><circle cx="4" cy="-10" r="4" /><circle cx="10" cy="-6" r="4" /></g>

    <!-- 猫抓板：波浪形的瓦楞纸，抓得起毛 -->
    <g class="pr-board" stroke="#211b16" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-70-146h148v300H-70z" fill="#211b16" opacity=".12" stroke="none" transform="translate(6 10)" />
      <rect x="-74" y="-150" width="148" height="300" rx="16" fill="var(--pr-card)" /><rect x="-58" y="-134" width="116" height="268" rx="7" fill="var(--pr-core)" stroke-width="1.8" />
      <path v-for="n in 12" :key="n" :d="`M-54 ${n * 21 - 138}q9-9 18 0t18 0 18 0 18 0 18 0 18 0`" fill="none" stroke="var(--pr-card)" stroke-width="3.4" />
      <path d="M-34-92l-12 74M-14-98l-10 88M6-96-2-8M26-90l-8 72M-20 32l-12 70M0 28l-9 78M20 32l-9 66" fill="none" stroke="var(--pr-claw)" stroke-width="5" /><path d="M-30 6l-10 9M10 4l7 10M30-4l10 8M-34 118l-8 6M18 112l9 6" stroke="var(--pr-core)" stroke-width="4" />
    </g>

    <!-- 毛线球和拖出来的线 -->
    <g class="pr-yarn" stroke="#211b16" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
      <path class="pr-thread" d="M-40 58c-60 40-20 96 34 74s86 34 30 74-120 6-150 46" fill="none" stroke-width="9" /><path class="pr-thread" d="M-40 58c-60 40-20 96 34 74s86 34 30 74-120 6-150 46" fill="none" stroke="var(--pr-wool)" stroke-width="4.600" />
      <circle cx="7" cy="10" r="76" fill="#211b16" opacity=".12" stroke="none" /><circle r="74" fill="var(--pr-wool)" /><g fill="none" stroke="var(--pr-wool-2)" stroke-width="4"><path d="M-68-24q56-34 126-22M-73 0Q-8-40 72-16M-70 24Q0-22 73 10M-52-50q40-22 84-14" /><path d="M-30 66q-6-56 40-106M-6 73Q-8 14 44-30M20 70Q14 26 64-4" /></g><path d="M-46-38q14-22 38-27" fill="none" stroke="#fffdf7" stroke-width="5" opacity=".5" />
    </g>

    <!-- 布老鼠 -->
    <g class="pr-mouse" stroke="#211b16" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M50 14c34 10 40-26 70-12" fill="none" stroke-width="8" /><path d="M50 14c34 10 40-26 70-12" fill="none" stroke="var(--pr-tail)" stroke-width="3.600" /><path d="M-68 22c0-38 34-52 66-52 36 0 56 22 56 52Z" fill="var(--pr-cloth)" /><circle cx="-22" cy="-24" r="16" fill="var(--pr-cloth)" /><circle cx="-22" cy="-24" r="8" fill="var(--pr-tail)" stroke="none" /><path d="M-46 4h.1" stroke-width="6" /><path d="M-68 20h.1" stroke="var(--pr-wool)" stroke-width="9" /><path d="M10-24v40M26-20v34" fill="none" stroke-width="1.800" stroke-dasharray="5 6" opacity=".6" /></g>

    <!-- 睡着的猫，团成一圈 -->
    <g class="pr-nap" stroke="#211b16" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="4" cy="14" rx="112" ry="78" fill="#211b16" opacity=".1" stroke="none" /><ellipse cy="6" rx="110" ry="76" fill="var(--pr-bed)" /><ellipse cy="2" rx="88" ry="58" fill="var(--pr-pad)" stroke-width="1.800" /><path d="M-66 14c-8-48 34-66 74-62s64 40 48 76-122 32-122-14Z" fill="var(--pr-fur)" /><path d="M56 24c-8 36-74 38-102 14 34 8 60 2 74-18 12-16 32-14 28 4Z" fill="var(--pr-fur-2)" /><path d="M-62-4-70-34l26 10q14-6 28 0l24-12-4 32q4 32-32 34t-34-34Z" fill="var(--pr-fur)" /><path d="M-52 2q6 6 12 0M-24 2q6 6 12 0M-35 13q3 3 6 0" fill="none" stroke-width="2.200" /><path d="M20-44q4 12-2 22M40-32q0 12-8 20" fill="none" stroke="var(--pr-fur-2)" stroke-width="6" /></g>
  </TableScene>
</template>

<style scoped>
.playroom { --pr-floor: #ecdcbd; --pr-seam: #8c62392e; --pr-rug: #f8efdd; --pr-trim: #2d735333; --pr-paw: #8c623924; --pr-card: #dcb684; --pr-core: #f0d7ac; --pr-claw: #b98a5a; --pr-wool: #dd6a50; --pr-wool-2: #f09a83; --pr-cloth: #b9cdb4; --pr-tail: #f0a9b5; --pr-bed: #9cb7cf; --pr-pad: #f6eedf; --pr-fur: #efc588; --pr-fur-2: #dfa45c; }
/* 夜里整张画还要压到四成亮，这里给的是压之前的颜色 */
[data-theme='dark'] .playroom { --pr-floor: #5f4b37; --pr-seam: #1f130a66; --pr-rug: #57493b; --pr-trim: #7fb79266; --pr-paw: #c9a57a2b; --pr-card: #8f6e47; --pr-core: #a98a5e; --pr-claw: #6b4e2e; --pr-wool: #b3482f; --pr-wool-2: #d07a62; --pr-cloth: #75886f; --pr-tail: #a96f79; --pr-bed: #587189; --pr-pad: #8d8373; --pr-fur: #b58a51; --pr-fur-2: #94682f; }
.playroom { mask-image: linear-gradient(#0000, #000 30px), linear-gradient(90deg, #000 calc(100% - 30px), #0000); mask-composite: intersect; }
.pr-board, .pr-yarn, .pr-mouse, .pr-nap { opacity: .86; }
.pr-board { transform: translate(196px, 236px) rotate(-9deg); } .pr-yarn { transform: translate(1000px, 420px); } .pr-mouse { transform: translate(196px, 560px) rotate(8deg); } .pr-nap { transform: translate(966px, 170px); }
/* 手机竖屏只看得见中间一条：挪到对手两边和按钮两边 */
@container (max-width: 539.98px) { .pr-board { transform: translate(396px, 104px) rotate(-10deg) scale(.46); } .pr-nap { transform: translate(804px, 100px) scale(.46); } .pr-yarn { transform: translate(806px, 552px) scale(.46); } .pr-thread { opacity: 0; } .pr-mouse { transform: translate(396px, 566px) rotate(8deg) scale(.54); } }
</style>
