<script setup lang="ts">
/** 13 种牌的原创插画，360×520。public/game-assets/kittens/ 里有同名图片时由外层换成图片。 */
import { useId } from 'vue'
import CatHead from './CatHead.vue'
import type { Kind } from './data'

defineProps<{ kind: Kind }>()
/** 同一页会出现很多张牌，渐变编号不能重名 */
const uid = `ka${useId().replace(/\W/g, '')}`
const BG: Record<Kind, [string, string]> = {
  bomb: ['#ff7a4d', '#7d0f22'], defuse: ['#c8f5d8', '#2f9b69'], attack: ['#ffd27a', '#e2551c'], favor: ['#ffdbe8', '#e0719f'], nope: ['#7c8597', '#262a35'],
  shuffle: ['#b8f0ef', '#17838f'], skip: ['#cfe6ff', '#4a8be6'], future: ['#8d6be6', '#2a1960'],
  'cat-1': ['#dcecf8', '#7fa9cb'], 'cat-2': ['#e3efc4', '#7fa564'], 'cat-3': ['#d3f7ea', '#54bda2'], 'cat-4': ['#ffeab0', '#f2a93b'], 'cat-5': ['#ecdcf8', '#a77fcb'],
}
const RAYS = Array.from({ length: 12 }, (_, i) => i * 30)
const DOTS = Array.from({ length: 24 }, (_, i) => ({ x: (i % 4) * 100 + (Math.floor(i / 4) % 2 ? 50 : 0) + 5, y: Math.floor(i / 4) * 92 + 30 }))
</script>

<template>
  <svg class="kitty-art" viewBox="0 0 360 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient :id="uid" cx=".58" cy=".5" r=".78"><stop offset="0" :stop-color="BG[kind][0]" /><stop offset="1" :stop-color="BG[kind][1]" /></radialGradient>
      <radialGradient :id="`${uid}b`" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#5a5f70" /><stop offset=".45" stop-color="#2a2d38" /><stop offset="1" stop-color="#101218" /></radialGradient>
    </defs>
    <rect width="360" height="520" :fill="`url(#${uid})`" />

    <!-- 炸弹猫：圆滚滚的铁壳身子，尾巴就是引线 -->
    <g v-if="kind === 'bomb'">
      <g fill="#ffd36b" opacity=".28"><path v-for="r in RAYS" :key="r" d="M0 0-34-420H34Z" :transform="`translate(200 290) rotate(${r})`" /></g>
      <path d="M262 170c30-52 74-20 50 22s-30 50 8 40" fill="none" stroke="#3a2a1c" stroke-width="16" stroke-linecap="round" /><path d="M262 170c30-52 74-20 50 22s-30 50 8 40" fill="none" stroke="#d9a45f" stroke-width="8" stroke-dasharray="9 9" />
      <g transform="translate(322 232)"><path d="m0-46 10 26 26-14-14 26 28 10-28 8 12 26-26-12-8 28-10-28-26 14 14-28-28-8 28-10-14-26 26 12Z" fill="#ffb21f" stroke="#7d0f22" stroke-width="5" stroke-linejoin="round" /><circle r="13" fill="#fff6d0" /></g>
      <ellipse cx="196" cy="478" rx="120" ry="16" fill="#0004" />
      <g stroke="#0c0d12" stroke-width="8" stroke-linejoin="round" :fill="`url(#${uid}b)`"><path d="M92 252 92 152q3-16 18-7l66 52z" /><path d="M300 252 300 152q-3-16-18-7l-66 52z" /><circle cx="196" cy="332" r="138" /></g>
      <path d="M108 222v-44l36 29zM284 222v-44l-36 29z" fill="#c4364a" />
      <path d="M96 288q18-54 66-72" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".5" />
      <g stroke="#0c0d12" stroke-width="6" stroke-linejoin="round"><g fill="#ffe14a"><path d="M104 322q46-52 82 10-42 40-82-10Z" /><path d="M288 322q-46-52-82 10 42 40 82-10Z" /></g><path d="M116 378q80 34 160 0-10 62-80 62t-80-62Z" fill="#fff" /></g>
      <g fill="#101218"><ellipse cx="148" cy="322" rx="7" ry="20" /><ellipse cx="244" cy="322" rx="7" ry="20" /></g>
      <path d="m132 383 12 32 14-24 14 34 16-32h16l16 32 14-34 14 24 12-32" fill="none" stroke="#101218" stroke-width="5" stroke-linejoin="round" />
      <path d="M185 358q11-7 22 0-4 11-11 12-7-1-11-12Z" fill="#e8627c" />
      <path d="M104 362 44 350M104 380l-56 14M288 362l54-10M288 380l50 16" stroke="#0c0d12" stroke-width="5" stroke-linecap="round" />
    </g>

    <!-- 拆弹：戴护目镜的工匠猫，正剪断红线 -->
    <g v-else-if="kind === 'defuse'">
      <g fill="#fff" opacity=".25"><path v-for="i in 9" :key="i" :d="`M${i * 62 - 180} 520 ${i * 62 + 40} 0h26L${i * 62 - 154} 520Z`" /></g>
      <path d="M40 520c-6-120 60-178 160-178s166 58 160 178Z" fill="#e8e2d2" stroke="#2b2430" stroke-width="8" /><path d="M128 366h144l14 154H114Z" fill="#2f6f9f" stroke="#2b2430" stroke-width="7" /><circle cx="146" cy="388" r="8" fill="#ffd36b" /><circle cx="254" cy="388" r="8" fill="#ffd36b" />
      <CatHead transform="translate(200 236) scale(1.12)" fur="#f3ead7" shade="#c9b896" eyes="round" mouth="cat">
        <path d="M-20-86-12-52 0-86 12-52 20-86Z" fill="#b99a6b" />
        <path d="M-108-52q108-50 216 0" fill="none" stroke="#6b4a2f" stroke-width="17" /><g fill="#9fe7ff" stroke="#6b4a2f" stroke-width="9"><circle cx="-42" cy="-62" r="27" /><circle cx="42" cy="-62" r="27" /></g><path d="M-56-72q8-10 20-8M28-72q8-10 20-8" fill="none" stroke="#fff" stroke-width="6" />
      </CatHead>
      <path d="M20 432c70-34 96 26 150 12" fill="none" stroke="#2b2430" stroke-width="17" stroke-linecap="round" /><path d="M20 432c70-34 96 26 150 12" fill="none" stroke="#e23b3b" stroke-width="9" stroke-linecap="round" />
      <path d="M206 452c50 22 90-18 160 8" fill="none" stroke="#2b2430" stroke-width="17" stroke-linecap="round" /><path d="M206 452c50 22 90-18 160 8" fill="none" stroke="#e23b3b" stroke-width="9" stroke-linecap="round" />
      <g transform="translate(188 440) rotate(-26)" stroke="#2b2430" stroke-width="6" stroke-linejoin="round"><path d="M-8-8-22-58q-2-14 10-14 8 0 10 12L6-8ZM8-8 22-58q2-14-10-14-8 0-10 12L-6-8Z" fill="#cfd8e3" /><path d="M-7-2-34 66q-6 14 6 18t18-10L4 6ZM7-2 34 66q6 14-6 18T10 74L-4 6Z" fill="#ff9f43" /><circle r="9" fill="#fff" /></g>
      <path d="m170 410-18-20M214 408l14-22M192 398v-28" stroke="#fff" stroke-width="7" stroke-linecap="round" />
    </g>

    <!-- 攻击：抡着平底锅冲过来 -->
    <g v-else-if="kind === 'attack'">
      <g stroke="#fff" stroke-linecap="round" opacity=".6"><path v-for="i in 9" :key="i" :d="`M${(i % 3) * 22 - 10} ${i * 56 - 20}h${92 + (i % 4) * 34}`" :stroke-width="4 + (i % 3) * 3" /></g>
      <path d="M96 520c-8-110 44-160 122-160s132 50 124 160Z" fill="#c95a2b" stroke="#2b2430" stroke-width="8" /><path d="M170 520c-4-60 16-96 48-96s54 36 50 96Z" fill="#ffe3c2" />
      <CatHead transform="translate(214 262) rotate(-7) scale(1.1)" fur="#ef7d3a" shade="#a63f12" eyes="angry" mouth="open" :blush="null">
        <path d="M-12-87-8-52M12-87 8-52M0-88v40M-106-4l30 6M106-4l-30 6" stroke="#a63f12" stroke-width="11" fill="none" />
        <path d="M-92-62Q0-104 92-62L88-42Q0-82-88-42Z" fill="#d7263d" stroke="#2b2430" stroke-width="6" /><path d="M88-54 134-78 126-50 142-30 90-42Z" fill="#d7263d" stroke="#2b2430" stroke-width="6" />
      </CatHead>
      <g transform="translate(108 420) rotate(-38)" stroke="#2b2430" stroke-width="8" stroke-linejoin="round"><rect x="-12" y="-96" width="24" height="124" rx="10" fill="#8a5a34" /><circle cy="-158" r="72" fill="#4b5263" /><circle cy="-158" r="50" fill="#6b7489" stroke-width="5" /><path d="M-30-182q14-18 36-18" stroke="#dfe6f2" stroke-width="8" fill="none" stroke-linecap="round" /></g>
      <circle cx="112" cy="424" r="36" fill="#ef7d3a" stroke="#2b2430" stroke-width="8" /><path d="M98 400v18M114 396v20M130 402v16" stroke="#2b2430" stroke-width="6" stroke-linecap="round" />
    </g>

    <!-- 索取：捧着空碗，水汪汪的眼睛 -->
    <g v-else-if="kind === 'favor'">
      <g fill="#fff" opacity=".4"><path v-for="(d, i) in DOTS" :key="i" d="M0 10C-26-10-12-28 0-14 12-28 26-10 0 10Z" :transform="`translate(${d.x} ${d.y}) scale(.8)`" /></g>
      <path d="M58 520c-4-110 52-164 142-164s146 54 142 164Z" fill="#f7efe6" stroke="#2b2430" stroke-width="8" />
      <CatHead transform="translate(200 238) scale(1.16)" fur="#fbf5ec" shade="#d9c5ad" eyes="plead" mouth="tiny" iris="#3b2a4a">
        <path d="M-104-12C-104-60-66-86-20-88c-6 34-34 62-84 76Z" fill="#8d6e5a" /><path d="M104-12C104-60 66-86 26-88c4 34 30 62 78 76Z" fill="#e9a25a" />
      </CatHead>
      <g stroke="#2b2430" stroke-width="8" stroke-linejoin="round"><path d="M92 404h216q-8 92-108 92T92 404Z" fill="#6fb7e8" /><ellipse cx="200" cy="404" rx="108" ry="24" fill="#dff1fd" /><ellipse cx="200" cy="408" rx="78" ry="13" fill="#a8d5f2" stroke="none" /></g>
      <path d="M200 440c-30 18-14 34 0 20 14 14 30-2 0-20Z" fill="#fff" transform="rotate(180 200 450)" />
      <g fill="#fbf5ec" stroke="#2b2430" stroke-width="8"><ellipse cx="94" cy="438" rx="30" ry="36" /><ellipse cx="306" cy="438" rx="30" ry="36" /></g><path d="M84 420v14M98 418v16M296 420v14M310 418v16" stroke="#2b2430" stroke-width="5" stroke-linecap="round" />
    </g>

    <!-- 否决：双爪交叉，面无表情 -->
    <g v-else-if="kind === 'nope'">
      <g fill="none" stroke="#fff" stroke-width="16" opacity=".1"><circle v-for="i in 5" :key="i" cx="200" cy="290" :r="i * 62" /></g>
      <path d="M50 520c-4-112 54-168 150-168s154 56 150 168Z" fill="#7b7f8c" stroke="#1b1c21" stroke-width="8" />
      <CatHead transform="translate(200 226) scale(1.14)" fur="#8f94a3" shade="#4d5160" inner="#d98a9b" eyes="smug" mouth="flat" iris="#1b1c21" line="#1b1c21" :blush="null">
        <path d="M-70-30-22-14M70-30 22-14" stroke="#1b1c21" stroke-width="10" /><path d="M-14-87-9-58M14-87 9-58M0-88v36" stroke="#4d5160" stroke-width="11" />
      </CatHead>
      <g stroke="#1b1c21" stroke-width="8" stroke-linejoin="round"><path d="M56 496 262 354q22-10 34 8t-6 34L88 536Z" fill="#8f94a3" /><path d="M344 496 138 354q-22-10-34 8t6 34l202 140Z" fill="#a4a9b7" /></g>
      <path d="M116 372l16 12M108 388l14 10M284 372l-16 12M292 388l-14 10" stroke="#1b1c21" stroke-width="6" stroke-linecap="round" />
      <g transform="translate(200 440)" stroke-linejoin="round"><circle r="50" fill="#e0263a" stroke="#fff" stroke-width="9" /><path d="M-20-20 20 20M20-20-20 20" stroke="#fff" stroke-width="14" stroke-linecap="round" /></g>
    </g>

    <!-- 洗牌：把牌抛成一圈，自己先转晕了 -->
    <g v-else-if="kind === 'shuffle'">
      <path d="M200 250m-150 0a150 150 0 1 1 300 0" fill="none" stroke="#fff" stroke-width="16" opacity=".35" stroke-dasharray="4 30" stroke-linecap="round" />
      <path d="M70 520c-2-92 46-138 130-138s132 46 130 138Z" fill="#6c5b4c" stroke="#2b2430" stroke-width="8" /><path d="M150 520c0-50 18-82 50-82s50 32 50 82Z" fill="#f3e3cc" />
      <CatHead transform="translate(200 306) rotate(5) scale(1.02)" fur="#8a7461" shade="#4f3f33" eyes="wide" mouth="open" iris="#2b2430">
        <path d="M0-88c-30 0-44 20-40 44 16 10 64 10 80 0 4-24-10-44-40-44Z" fill="#f3e3cc" /><g fill="none" stroke="#2b2430" stroke-width="4"><path d="M-42 0m-14 0a14 14 0 1 1 14 14" /><path d="M42 0m-14 0a14 14 0 1 1 14 14" /></g>
      </CatHead>
      <g stroke="#2b2430" stroke-width="6" stroke-linejoin="round"><g v-for="([x, y, r, c], i) in ([[62, 232, -58, '#ff7a6b'], [104, 128, -28, '#ffd36b'], [198, 82, 3, '#fff'], [294, 128, 30, '#a78bfa'], [336, 232, 60, '#7fd8a4']] as const)" :key="i" :transform="`translate(${x} ${y}) rotate(${r})`"><rect x="-30" y="-42" width="60" height="84" rx="9" :fill="c" /><path d="M0 14c-20-12-8-28 0-14 8-14 20 2 0 14Z" fill="#2b2430" stroke="none" /></g></g>
      <g fill="#8a7461" stroke="#2b2430" stroke-width="8"><circle cx="84" cy="402" r="31" /><circle cx="316" cy="402" r="31" /></g>
    </g>

    <!-- 跳过：长长一条，从水坑上跃过去 -->
    <g v-else-if="kind === 'skip'">
      <g fill="#fff" opacity=".75"><path d="M28 120q4-32 38-30 14-30 48-18 30-10 38 20 26 2 24 28Z" /><path d="M236 76q4-24 28-22 12-22 36-12 24-6 28 16 20 2 18 18Z" /></g>
      <path d="M0 440q90-26 180-10t180-8v98H0Z" fill="#7cc27a" stroke="#2b2430" stroke-width="7" /><ellipse cx="196" cy="474" rx="112" ry="21" fill="#4aa3e0" stroke="#2b2430" stroke-width="7" /><path d="M140 470q22-8 44 0M206 480q20-7 40 0" stroke="#dff1fd" stroke-width="6" fill="none" stroke-linecap="round" />
      <path d="M44 408C70 250 180 190 330 250" fill="none" stroke="#fff" stroke-width="9" stroke-dasharray="3 23" stroke-linecap="round" />
      <g stroke="#2b2430" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"><path d="M88 372C40 350 26 296 52 262" fill="none" stroke-width="34" /><path d="M88 372C40 350 26 296 52 262" fill="none" stroke="#5b7fd0" stroke-width="19" />
        <path d="M82 400c-18 24-20 44-8 52l22-4 30-40ZM132 402c-10 26-6 44 6 50l22-8 16-46Z" fill="#4a6ab5" /><path d="M66 372C74 308 150 268 232 278c40 6 60 30 54 60-8 44-60 62-132 68-52 4-92-4-88-34Z" fill="#6f93e0" /><path d="M112 398c50 10 112-4 146-32-10 34-54 40-88 42-26 2-50-2-58-10Z" fill="#dfe9ff" stroke="none" />
        <path d="M262 350l48 34q12 8 20-2t-2-20l-44-38ZM284 318l54 14q14 2 16-10t-12-16l-52-12Z" fill="#6f93e0" /></g>
      <CatHead transform="translate(238 232) rotate(-9) scale(.8)" fur="#6f93e0" shade="#3f5ca8" eyes="shut" mouth="open"><path d="M-14-87-9-56M14-87 9-56M0-88v38" stroke="#3f5ca8" stroke-width="11" /></CatHead>
    </g>

    <!-- 透视未来：披斗篷的占卜猫，水晶球里浮着三张牌 -->
    <g v-else-if="kind === 'future'">
      <g fill="#ffe9a8"><path v-for="(d, i) in DOTS.slice(0, 14)" :key="i" d="M0-13 3.600-3.600 13 0 3.600 3.600 0 13-3.600 3.600-13 0-3.600-3.600Z" :transform="`translate(${d.x + (i % 3) * 14} ${d.y}) scale(${0.5 + (i % 3) * 0.3})`" opacity=".8" /></g>
      <path d="M30 520C36 330 104 250 200 250s164 80 170 270Z" fill="#45297f" stroke="#1a0f3a" stroke-width="8" />
      <path d="M72 262C64 130 130 78 200 78s136 52 128 184Z" fill="#5b38a6" stroke="#1a0f3a" stroke-width="8" />
      <CatHead transform="translate(200 230) scale(.98)" fur="#cbb8f0" shade="#8b6fc4" inner="#f3a8d0" eyes="sleepy" mouth="cat" line="#1a0f3a">
        <path d="M-26-46Q0-72 26-46 0-22-26-46Z" fill="#fff" stroke="#1a0f3a" stroke-width="5" /><circle cy="-47" r="9" fill="#22b8cf" /><circle cy="-47" r="4" fill="#1a0f3a" />
      </CatHead>
      <circle cx="200" cy="414" r="92" fill="#8ff0ff" opacity=".25" /><circle cx="200" cy="414" r="78" fill="#bdf4ff" stroke="#1a0f3a" stroke-width="8" /><path d="M148 386q14-32 48-36" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round" />
      <g stroke="#1a0f3a" stroke-width="5" stroke-linejoin="round"><rect x="142" y="396" width="34" height="48" rx="6" fill="#ffd36b" transform="rotate(-14 159 420)" /><rect x="224" y="396" width="34" height="48" rx="6" fill="#7fd8a4" transform="rotate(14 241 420)" /><rect x="182" y="386" width="36" height="52" rx="6" fill="#ff7a6b" /></g><circle cx="200" cy="412" r="9" fill="#1a0f3a" />
      <path d="M118 486h164l16 34H102Z" fill="#d9a441" stroke="#1a0f3a" stroke-width="8" stroke-linejoin="round" />
      <g fill="#cbb8f0" stroke="#1a0f3a" stroke-width="8"><ellipse cx="112" cy="432" rx="26" ry="33" transform="rotate(22 112 432)" /><ellipse cx="288" cy="432" rx="26" ry="33" transform="rotate(-22 288 432)" /></g>
    </g>

    <!-- 年糕：趴在蒸笼上，越拉越长 -->
    <g v-else-if="kind === 'cat-1'">
      <g fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".8"><path d="M96 92q-20-26 0-50t0-44M200 74q-20-26 0-50t0-44M304 92q-20-26 0-50t0-44" /></g>
      <path d="M96 440C88 300 120 262 200 262s112 38 104 178Z" fill="#fffdf8" stroke="#3a4655" stroke-width="8" /><path d="M112 432c-4-60 0-96 14-118M288 432c4-60 0-96-14-118" fill="none" stroke="#c9d8e6" stroke-width="9" stroke-linecap="round" />
      <g stroke="#3a4655" stroke-width="8"><path d="M26 424h348v82H26Z" fill="#e0b06a" /><path d="M26 424h348v26H26Z" fill="#f0c98a" /></g><path d="M66 450v56M116 450v56M166 450v56M216 450v56M266 450v56M316 450v56" stroke="#a97a3c" stroke-width="6" />
      <CatHead transform="translate(200 236) scale(1.18 1.04)" fur="#fffdf8" shade="#c9d8e6" eyes="sleepy" mouth="tiny" line="#3a4655"><path d="M-30-74q30-14 60 0" stroke="#fff" stroke-width="9" fill="none" /></CatHead>
      <g fill="#fffdf8" stroke="#3a4655" stroke-width="8"><path d="M96 404q-4 48 26 48t28-48M250 404q-2 48 28 48t26-48" /></g><path d="M118 428v14M130 428v14M272 428v14M284 428v14" stroke="#3a4655" stroke-width="5" stroke-linecap="round" />
    </g>

    <!-- 海苔：裹着海苔的饭团猫 -->
    <g v-else-if="kind === 'cat-2'">
      <g fill="none" stroke="#fff" stroke-width="7" opacity=".45"><path v-for="i in 7" :key="i" :d="`M-20 ${i * 76 - 40}q50-34 100 0t100 0 100 0 100 0 100 0`" /></g>
      <path d="M200 152c36 0 60 32 108 128 48 98 52 208-108 208S44 378 92 280c48-96 72-128 108-128Z" fill="#fffaf0" stroke="#26331f" stroke-width="8" />
      <g fill="#e6dcc6"><ellipse v-for="([x, y, r], i) in ([[94, 360, 30], [120, 410, -20], [310, 356, -30], [288, 414, 24], [80, 408, 60], [322, 404, 70]] as const)" :key="i" :cx="x" :cy="y" rx="10" ry="5" :transform="`rotate(${r} ${x} ${y})`" /></g>
      <path d="M126 388h148v98q-74 8-148 0Z" fill="#23401f" stroke="#26331f" stroke-width="8" stroke-linejoin="round" /><path d="M144 408l24 14M196 402l18 22M242 410l14 20M150 450l20 12M210 446l26 14" stroke="#4b7a3f" stroke-width="6" stroke-linecap="round" />
      <CatHead transform="translate(200 268) scale(1.06)" fur="#fffaf0" shade="#d9cdb0" eyes="round" mouth="cat" line="#26331f"><path d="M-38-84Q0-96 38-84L30-34Q0-24-30-34Z" fill="#23401f" stroke="#26331f" stroke-width="6" /><path d="M-18-70l14 10M8-74l12 14" stroke="#4b7a3f" stroke-width="5" /></CatHead>
    </g>

    <!-- 薄荷：从花盆里长出来的猫 -->
    <g v-else-if="kind === 'cat-3'">
      <g fill="#fff" opacity=".4"><circle v-for="(d, i) in DOTS" :key="i" :cx="d.x" :cy="d.y" :r="7 + (i % 3) * 5" /></g>
      <g stroke="#1f4f45" stroke-width="7" stroke-linejoin="round"><g fill="#4fbf8b"><path d="M84 420C10 410-4 340 8 306c54 4 92 46 92 104ZM316 420c74-10 88-80 76-114-54 4-92 46-92 104Z" /></g><path d="M20 326q44 26 66 82M380 326q-44 26-66 82" fill="none" stroke-width="5" /></g>
      <path d="M112 420c-4-70 26-104 88-104s92 34 88 104Z" fill="#a9ecd4" stroke="#1f4f45" stroke-width="8" />
      <CatHead transform="translate(200 258) scale(1.1)" fur="#b8f2dd" shade="#6cc7a8" inner="#ffc2cf" eyes="shut" mouth="cat" line="#1f4f45">
        <path d="M-6-86c-6-24-34-34-60-26 2 24 28 38 60 26ZM6-86c0-34 28-56 62-50 0 32-28 54-62 50Z" fill="#3aa877" stroke="#1f4f45" stroke-width="6" /><path d="M-50-104q20 4 40 16M56-126Q30-114 12-92" stroke="#1f4f45" stroke-width="4" fill="none" />
      </CatHead>
      <g stroke="#4a2417" stroke-width="8" stroke-linejoin="round"><path d="M92 430h216l-22 90H114Z" fill="#d9764a" /><rect x="76" y="396" width="248" height="44" rx="10" fill="#ec8f61" /></g><path d="M112 418h70" stroke="#ffd0b3" stroke-width="7" stroke-linecap="round" />
      <g fill="#b8f2dd" stroke="#1f4f45" stroke-width="7"><ellipse cx="146" cy="398" rx="25" ry="19" /><ellipse cx="254" cy="398" rx="25" ry="19" /></g>
    </g>

    <!-- 柿子：头顶柿蒂，圆得快滚起来 -->
    <g v-else-if="kind === 'cat-4'">
      <g fill="#fff" opacity=".3"><path v-for="r in RAYS" :key="r" d="M0 0-22-430H22Z" :transform="`translate(200 300) rotate(${r + 15})`" /></g>
      <path d="M316 414c62 10 66-60 34-72-22-8-36 18-18 28" fill="none" stroke="#5a2a0c" stroke-width="30" stroke-linecap="round" /><path d="M316 414c62 10 66-60 34-72-22-8-36 18-18 28" fill="none" stroke="#f08a24" stroke-width="16" stroke-linecap="round" />
      <ellipse cx="200" cy="480" rx="126" ry="15" fill="#0003" />
      <ellipse cx="200" cy="370" rx="142" ry="114" fill="#f79a35" stroke="#5a2a0c" stroke-width="8" /><ellipse cx="200" cy="404" rx="82" ry="68" fill="#ffe2ad" />
      <CatHead transform="translate(200 256) scale(1.2)" fur="#f79a35" shade="#c4600f" eyes="round" mouth="open" line="#5a2a0c">
        <path d="M0-74c-16 14-44 14-58-2 14-4 22-12 26-22-8-10-8-18-6-26 16 2 28 8 38 18 10-10 22-16 38-18 2 8 2 16-6 26 4 10 12 18 26 22-14 16-42 16-58 2Z" fill="#5f9a3a" stroke="#2f4d1c" stroke-width="6" /><path d="M0-104q-2-20 10-30" stroke="#5a3a1c" stroke-width="10" fill="none" />
      </CatHead>
      <g fill="#f79a35" stroke="#5a2a0c" stroke-width="8"><ellipse cx="132" cy="462" rx="35" ry="22" /><ellipse cx="268" cy="462" rx="35" ry="22" /></g><g fill="#ffb9a8"><circle cx="132" cy="464" r="9" /><circle cx="268" cy="464" r="9" /></g>
    </g>

    <!-- 芋泥：挤在蛋糕杯里的奶油猫 -->
    <g v-else>
      <g fill="none" stroke="#fff" stroke-width="8" opacity=".5" stroke-linecap="round"><path v-for="(d, i) in DOTS" :key="i" d="M0 0a10 10 0 1 1 10 10 18 18 0 0 1-18-18" :transform="`translate(${d.x} ${d.y}) rotate(${i * 40})`" /></g>
      <path d="M60 408c-24-40 10-74 44-66 0-44 60-62 96-62s96 18 96 62c34-8 68 26 44 66Z" fill="#c9a3e6" stroke="#3a2352" stroke-width="8" stroke-linejoin="round" /><path d="M92 376q52 26 108 0t108 0" fill="none" stroke="#a274c9" stroke-width="10" stroke-linecap="round" />
      <CatHead transform="translate(200 246) scale(1.08)" fur="#d3b0ec" shade="#9468bd" inner="#ffc0dc" eyes="smug" mouth="cat" iris="#3a2352" line="#3a2352">
        <path d="M0-52c-30 0-36-34-6-36 22 0 22 26 4 24" fill="none" stroke="#8a5bb0" stroke-width="9" /><path d="M-10-88C-34-104-12-132 8-122c-4-20 26-22 22 0 14 14 0 34-16 34Z" fill="#fff6fb" stroke="#3a2352" stroke-width="6" /><circle cx="12" cy="-136" r="13" fill="#e8445f" stroke="#3a2352" stroke-width="5" />
      </CatHead>
      <path d="M62 402h276l-34 118H96Z" fill="#fbe7c6" stroke="#3a2352" stroke-width="8" stroke-linejoin="round" /><path d="M102 408l18 112M146 408l10 112M200 408v112M254 408l-10 112M298 408l-18 112" stroke="#e2b77d" stroke-width="8" />
      <g fill="#d3b0ec" stroke="#3a2352" stroke-width="8"><ellipse cx="124" cy="404" rx="29" ry="22" /><ellipse cx="276" cy="404" rx="29" ry="22" /></g>
    </g>
  </svg>
</template>

<style scoped>
.kitty-art { display: block; width: 100%; height: 100%; }
</style>
