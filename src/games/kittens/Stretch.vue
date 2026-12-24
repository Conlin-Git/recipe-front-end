<script setup lang="ts">
/** 只剩我没炸：硝烟还没散，猫先伸了个懒腰。等「炸弹猫！」演完才出来，一秒放完，停在伸展的样子，不接收点击。 */
import CatHead from './CatHead.vue'
</script>

<template>
  <div class="yawn" aria-hidden="true">
    <svg viewBox="0 0 320 220">
      <ellipse class="yw-shade" cx="164" cy="196" rx="132" ry="12" fill="#211b16" opacity=".28" />
      <g class="yw-cat" stroke="#211b16" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
        <g class="yw-tail"><path d="M244 84c34-6 44-34 26-60" fill="none" stroke-width="25" /><path d="M244 84c34-6 44-34 26-60" fill="none" stroke="#efb265" stroke-width="15" /><path d="M276 36q2-6-2-12" fill="none" stroke="#fffaf0" stroke-width="15" /></g>
        <g class="yw-hind"><path d="M222 110q30 0 30 30l-4 54h-28l-6-46Z" fill="#dc9a49" /></g>
        <!-- 腰塌下去、屁股翘起来 -->
        <g class="yw-body"><path d="M96 176c-14-34 18-62 52-66 30-4 44-52 84-46 36 6 40 52 22 78-12 18-30 18-46 14-40-8-64 26-112 20Z" fill="#efb265" /><path d="M160 107q6 14 0 28M184 92q10 16 6 34M210 72q14 16 12 38" fill="none" stroke="#dc9a49" stroke-width="9" /><path d="M206 148q-2 24-4 46h28l6-52" fill="#efb265" /></g>
        <g class="yw-arms"><path d="M118 156q-46 10-88 22-14 6-8 16 4 4 14 4l98-10Z" fill="#efb265" /><path d="M32 184l-4 10M44 182l-3 12" fill="none" stroke-width="3.500" /></g>
        <g class="yw-head"><g transform="translate(104 118) scale(.42)" stroke-width="1"><CatHead class="yw-doze" fur="#efb265" shade="#c98238" eyes="sleepy" mouth="cat"><path d="M-22-86-13-54 0-86 13-54 22-86Z" fill="#dc9a49" /></CatHead><CatHead class="yw-wide" fur="#efb265" shade="#c98238" eyes="shut" mouth="open"><path d="M-22-86-13-54 0-86 13-54 22-86Z" fill="#dc9a49" /></CatHead></g></g>
      </g>
    </svg>
  </div>
</template>

<style scoped>
/* 炸弹演出 1.45 秒，之后的「出局」还亮着时就走到前面来 */
.yawn { --at: 1.62s; position: absolute; z-index: 31; inset: auto 0 max(5cqh, 58px); display: grid; justify-items: center; pointer-events: none; }
.yawn svg { width: min(70cqw, 42cqh, 330px); overflow: visible; }
/* 手机横屏：说明文字就在正中，猫挪到左下角 */
@container kit (min-width: 540px) and (max-height: 479.98px) { .yawn { inset: auto auto 3cqh 5cqw; } .yawn svg { width: 56cqh; } }
.yw-cat, .yw-shade { animation: yw-in .22s var(--at) var(--ease-spring) backwards; }
.yw-body, .yw-hind { transform-origin: 112px 176px; animation: yw-dip .56s calc(var(--at) + .2s) cubic-bezier(.4, 0, .2, 1) backwards; }
.yw-hind { transform-origin: 236px 194px; animation-name: yw-squat; }
.yw-tail { transform-origin: 244px 96px; animation: yw-tail .62s calc(var(--at) + .2s) cubic-bezier(.3, 1.3, .5, 1) backwards; }
.yw-arms { transform-origin: 132px 182px; animation: yw-reach .56s calc(var(--at) + .2s) cubic-bezier(.4, 0, .2, 1) backwards; }
.yw-head { transform-origin: 104px 150px; animation: yw-nod .56s calc(var(--at) + .2s) cubic-bezier(.4, 0, .2, 1) backwards; }
.yw-doze { animation: yw-swap .01s calc(var(--at) + .42s) forwards; } .yw-wide { animation: yw-swap .01s calc(var(--at) + .42s) reverse backwards; }
@keyframes yw-in { from { opacity: 0; transform: translateY(46px); } }
@keyframes yw-dip { from { transform: rotate(14deg) scaleX(.82); } }
@keyframes yw-squat { from { transform: scaleY(.62); } }
@keyframes yw-tail { from { transform: translate(-34px, 40px) rotate(78deg); } }
@keyframes yw-reach { from { transform: scaleX(.42) rotate(10deg); } }
@keyframes yw-nod { from { transform: translate(26px, -26px) rotate(7deg); } }
@keyframes yw-swap { to { opacity: 0; } }
</style>
