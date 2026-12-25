<script setup lang="ts">
/** 首页提问条上沿的小木鱼：坐在四季小景中间空着的那一段，不占高度。点一下敲，长按可以带着走或收回抽屉。 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { toast } from '../../composables/useToast'
import { useWoodfish } from '../../composables/useWoodfish'
import { play, vibrate } from '../../design-system/sound'
import { putFish } from '../desk/deskLife'
import WoodfishArt from '../desk/WoodfishArt.vue'

const { floats, bump, knock } = useWoodfish()
const root = ref<HTMLElement | null>(null)
const menu = ref(false)
let held = false, timer: ReturnType<typeof setTimeout> | undefined
function show() { held = true; menu.value = true; vibrate(14); play('pop') }
function down(e: PointerEvent) { if (e.button > 0) return; held = false; clearTimeout(timer); timer = setTimeout(show, 480) }
const up = () => clearTimeout(timer)
/** 长按松手后浏览器仍会补一次点击，那一下不算敲 */
function tap() { if (held) { held = false; return } menu.value = false; knock() }
function put(where: 'carry' | 'drawer') { menu.value = false; play('wood'); putFish(where); toast.success(where === 'carry' ? '木鱼跟着你走了，进牌桌时自己让开' : '收回抽屉了，以后不会自己跑出来', { silent: true }) }
const away = (e: PointerEvent) => { if (menu.value && !root.value?.contains(e.target as Node)) menu.value = false }
onMounted(() => addEventListener('pointerdown', away, { passive: true }))
onBeforeUnmount(() => { up(); removeEventListener('pointerdown', away) })
</script>

<template>
  <div ref="root" class="ledge-fish" @keydown.esc="menu = false">
    <button type="button" class="fish" data-silent aria-label="小木鱼：敲一下。长按可以带走或收起" title="敲一下，心静一点（长按可以带走或收起）" @pointerdown="down" @pointerup="up" @pointercancel="up" @pointerleave="up" @contextmenu.prevent="!held && show()" @click="tap">
      <WoodfishArt :key="bump" :class="{ struck: bump }" />
      <span v-for="f in floats" :key="f.id" class="merit" :class="{ hot: f.hot }" aria-hidden="true">{{ f.text }}</span>
    </button>
    <div v-if="menu" class="menu" role="group" aria-label="小木鱼放哪儿"><button type="button" @click="put('carry')">带着走，每页都在</button><button type="button" @click="put('drawer')">收回抽屉</button></div>
  </div>
</template>

<style scoped>
/* 左右两头是四季小景，中间这一段四个季节都空着 */
.ledge-fish { position: absolute; z-index: 5; left: 50%; top: -29px; width: 48px; margin-left: -20px; }
.fish { position: relative; display: block; width: 48px; padding: 0; border: 0; background: none; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; transition: transform .16s var(--ease-spring); } .fish::after { content: ''; position: absolute; inset: -5px -9px -2px; } .fish:active { transform: scale(.94, .9); }
[data-theme='dark'] .fish svg { filter: brightness(.88); }
.struck { animation: struck .22s var(--ease-spring); transform-origin: 50% 90%; } @keyframes struck { 40% { transform: scale(1.06, .88); } }
.merit { position: absolute; left: 50%; top: -4px; color: var(--accent); font-size: 13px; font-weight: 900; line-height: 1; white-space: nowrap; pointer-events: none; text-shadow: 0 1.5px 0 #fffdf7, 0 -1.5px 0 #fffdf7, 1.5px 0 0 #fffdf7, -1.5px 0 0 #fffdf7; transform: translate(-50%, -30px); opacity: 0; animation: merit .92s ease-out; } .merit.hot { color: #a5751f; font-size: 15px; }
@keyframes merit { 0% { opacity: 1; transform: translate(-50%, 4px) scale(.85); } 60% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -30px) scale(1.08); } }
.menu { position: absolute; z-index: 6; left: 50%; top: calc(100% + 6px); display: grid; gap: 3px; width: 164px; margin-left: -82px; padding: 7px; border: 1.5px solid var(--border-strong); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow-float); animation: menu-in .24s var(--ease-spring); } @keyframes menu-in { from { opacity: 0; transform: scale(.9); } }
.menu button { min-height: 40px; padding: 0 12px; border: 0; border-radius: 9px; background: none; color: var(--text-h); font-size: 13px; font-weight: 650; text-align: left; } @media (hover: hover) { .menu button:hover { background: var(--surface-2); } }
@media (min-width: 768px) { .ledge-fish { top: -36px; width: 60px; margin-left: -26px; } .fish { width: 60px; } }
</style>
