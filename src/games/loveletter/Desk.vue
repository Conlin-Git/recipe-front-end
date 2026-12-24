<script setup lang="ts">
/** 桌景：深夜写信的书桌。浅色主题是台灯下的暖木，深色主题只剩一盏烛火。中间铺着信纸，字都落在纸上，两边才放东西。 */
import TableScene from '../shared/TableScene.vue'

const LINES = Array.from({ length: 13 }, (_, i) => 208 + i * 36)
</script>

<template>
  <TableScene class="desk" tint="var(--dk-wood)">
    <g fill="none" stroke="var(--dk-grain)" stroke-linecap="round"><path v-for="y in 6" :key="y" :d="`M0 ${y * 128 - 40}H1200`" stroke-width="2.4" /><path d="M60 130q190-22 330 4M700 40q210 22 420-6M20 330q120 26 270 0M880 420q150-26 310 2M90 560q170 20 260-6M820 720q190-24 360 6" stroke-width="1.6" opacity=".6" /></g>
    <!-- 压在下面的一张，和正写着的一张 -->
    <g transform="rotate(4 600 420)"><rect x="340" y="140" width="520" height="560" rx="5" fill="var(--dk-under)" stroke="#211b16" stroke-width="1.8" stroke-opacity=".28" /></g>
    <g transform="rotate(-1.4 600 420)"><path d="M352 146h502v562H342z" fill="#211b16" opacity=".09" transform="translate(7 9)" /><path d="M344 140h512v562H344z" fill="var(--dk-paper)" stroke="#211b16" stroke-width="2" stroke-opacity=".32" /><path v-for="y in LINES" :key="y" :d="`M372 ${y}H828`" stroke="#e66487" stroke-width="1.5" opacity=".2" /><path d="M364 158q10-10 22-8M836 684q-8 10-22 9" fill="none" stroke="#e66487" stroke-width="2" opacity=".35" stroke-linecap="round" /></g>

    <!-- 烛台：黄铜托盘带把手，火苗在外面单画，不跟着夜色压暗 -->
    <g class="dk-candle" stroke="#211b16" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
      <ellipse cx="6" cy="62" rx="82" ry="22" fill="#211b16" opacity=".14" stroke="none" />
      <path d="M58 40c34-18 50 12 22 20" fill="none" stroke-width="9" /><path d="M58 40c34-18 50 12 22 20" fill="none" stroke="var(--dk-brass)" stroke-width="4.6" />
      <path d="M-74 40q4 26 74 26t74-26Z" fill="var(--dk-brass)" /><ellipse cy="40" rx="74" ry="17" fill="var(--dk-brass-2)" /><ellipse cy="38" rx="32" ry="8" fill="var(--dk-brass)" />
      <path d="M-20 38v-104q20-10 40 0v104q-20 9-40 0Z" fill="var(--dk-wax)" /><path d="M-20-62q20 12 40 0v12q-4 20-10 3-5 34-12 6-6-12-9 2-6 10-9-6Z" fill="var(--dk-drip)" stroke-width="1.6" /><path d="M0-66v-12" stroke-width="3" /><path d="M-11-30V24" stroke="#fffdf7" stroke-width="4" opacity=".5" />
    </g>

    <!-- 墨水瓶和羽毛笔 -->
    <g class="dk-ink" stroke="#211b16" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
      <ellipse cy="56" rx="60" ry="15" fill="#211b16" opacity=".14" stroke="none" />
      <path d="M-42 6q-6 50 4 50h76q10 0 4-50-6-14-22-16h-40Q-36-8-42 6Z" fill="var(--dk-ink)" /><path d="M-22-10v-14h44v14Z" fill="var(--dk-brass)" /><path d="M-32 14q-2 22 1 32" fill="none" stroke="#fffdf7" stroke-width="4" opacity=".4" />
      <path d="M-4-18 26-96" stroke-width="3" /><path d="M8-52c-22-50 6-114 74-142 10 62-18 128-60 140Z" fill="var(--dk-quill)" /><path d="M16-58q26-70 62-128M22-78l-14-20M34-104l-18-24M46-128l-14-26M30-82l26-14M42-110l26-16M54-134l22-14" fill="none" stroke-width="1.4" opacity=".55" />
    </g>

    <!-- 封好的信、火漆条 -->
    <g class="dk-mail" stroke="#211b16" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-106-60h214v136h-214z" fill="#211b16" opacity=".12" stroke="none" transform="translate(6 8)" /><path d="M-106-66h212V70h-212z" fill="var(--dk-mail)" /><path d="M-106 70-18-4M106 70 18-4" fill="none" stroke-width="1.6" opacity=".55" /><path d="M-106-66 0 22 106-66Z" fill="var(--dk-flap)" />
      <path d="M-24 8q-4-20 14-26 22-8 34 6 12 18-2 32-16 14-34 4-12-6-12-16Z" fill="var(--dk-seal)" /><path d="M0 14c-14-9-13-20-6-21q4 0 6 5 2-5 6-5c7 1 8 12-6 21Z" fill="var(--dk-flap)" stroke="none" />
    </g>
    <g class="dk-stick" stroke="#211b16" stroke-width="2.2" stroke-linejoin="round"><path d="M-62-9h112l14 9-14 9H-62z" fill="var(--dk-seal)" /><path d="M-62-9v18M-40-9v18" stroke-width="1.6" /><path d="M66 6q14 8 6 20-14 8-20-4 0-10 14-16Z" fill="var(--dk-seal)" stroke-width="1.8" /></g>
  </TableScene>
  <span class="dk-light" aria-hidden="true"><svg viewBox="-20 -40 40 52"><path d="M0-34C12-16 13-8 11 0 8 9-8 9-11 0-13-8-10-14-5-20q2 4 3 6 5-8 2-20Z" fill="#f0a03c" stroke="#211b16" stroke-width="1.8" stroke-linejoin="round" /><path d="M0-14q8 9 5 16-5 5-10 0-3-7 5-16Z" fill="#fff0b8" /></svg></span>
</template>

<style scoped>
.desk { --dk-wood: #ecd9b6; --dk-grain: #8c623933; --dk-under: #f3e4d6; --dk-paper: #fdf6e8; --dk-brass: #dcb35c; --dk-brass-2: #ecca7f; --dk-wax: #fbf1de; --dk-drip: #fffaf0; --dk-ink: #5d7f9c; --dk-quill: #f7e3e4; --dk-mail: #f9dfd6; --dk-flap: #fdeae2; --dk-seal: #d8604a; }
/* 夜里整张画还要压到四成亮，这里给的是压之前的颜色 */
[data-theme='dark'] .desk { --dk-wood: #6a4f36; --dk-grain: #21130866; --dk-under: #6f6152; --dk-paper: #776a5b; --dk-brass: #a8803a; --dk-brass-2: #c09a4e; --dk-wax: #d3c3a4; --dk-drip: #e6d8ba; --dk-ink: #49657e; --dk-quill: #a88c8a; --dk-mail: #a17c70; --dk-flap: #b18b7e; --dk-seal: #c04a33; }
/* 和外壳的桌布接上，不留一道硬边 */
.desk { mask-image: linear-gradient(#0000, #000 30px), linear-gradient(90deg, #000 calc(100% - 30px), #0000); mask-composite: intersect; }
.dk-candle { transform: translate(216px, 556px); } .dk-ink { transform: translate(978px, 238px); } .dk-mail { transform: translate(962px, 600px) rotate(-9deg); } .dk-stick { transform: translate(1000px, 458px) rotate(9deg); }
/* 手机横屏时「最近行动」正好写在墨水瓶那儿，把瓶子收起来 */
@container (min-width: 540px) and (max-height: 479.98px) { .dk-ink { opacity: 0; } }
/* 火苗的位置跟着画走：--k 是画布一格在屏幕上有多大 */
.dk-light { --k: max(100cqw / 1200, 100cqh / 800); --x: -384; --y: 76; --z: 1; position: absolute; z-index: -1; left: calc(50% + var(--x) * var(--k)); top: calc(50% + var(--y) * var(--k)); display: grid; place-items: center; width: calc(660 * var(--k)); height: calc(660 * var(--k)); background: radial-gradient(closest-side, #ffe2a066, #ffe2a022 45%, #0000); pointer-events: none; translate: -50% -50%; }
.dk-light svg { width: calc(44 * var(--k) * var(--z)); overflow: visible; }
[data-theme='dark'] .dk-light { background: radial-gradient(closest-side, #f6b46a57, #f6b46a1f 48%, #0000); }
/* 手机竖屏只看得见中间一条：东西挪进来、收小，靠在牌堆两边 */
@container (max-width: 539.98px) {
  .dk-candle { transform: translate(388px, 190px) scale(.5); } .dk-ink { transform: translate(812px, 190px) scale(.5); } .dk-mail, .dk-stick { opacity: 0; }
  .dk-light { --x: -212; --y: -250; --z: .5; width: calc(420 * var(--k)); height: calc(420 * var(--k)); }
}
</style>
