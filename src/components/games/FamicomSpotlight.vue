<script setup lang="ts">
/** 大厅视觉焦点：小霸王全能掌机。扫描线开关与模拟器里的设置是同一个，在这里切了进去也生效。 */
import { Play, Tv } from 'lucide-vue-next'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { play } from '../../design-system/sound'
import BentoCard from '../ui/BentoCard.vue'
import UiButton from '../ui/UiButton.vue'

const KEY = 'afu_crt'
const router = useRouter()
const crt = ref((() => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } })())
function flip() { crt.value = !crt.value; play('toggle', crt.value); try { localStorage.setItem(KEY, crt.value ? 'on' : 'off') } catch { /* 仅本次生效 */ } }
</script>

<template>
  <BentoCard to="/games/nes" cover="启动小霸王全能掌机" class="spotlight">
    <div class="copy">
      <span class="tag pill rose">自制卡带 · WebAssembly 模拟器</span>
      <h2>小霸王全能掌机</h2>
      <p>红白机、GBA、超级任天堂的卡带拖进来就能玩，自动换主机，三个档位随时存取。开个房间把链接发给朋友，对方不用卡带，点开就是 2P。</p>
      <ul><li>FC / GBA / SFC</li><li>支持手柄</li><li>即时存档</li><li>WebRTC 2P 免 ROM 联机</li></ul>
      <div class="acts"><button type="button" class="start" data-on-card @click="router.push('/games/nes')"><Play :size="15" fill="currentColor" />打开掌机</button><UiButton data-on-card data-silent :aria-pressed="crt" @click="flip"><Tv :size="16" />{{ crt ? '关闭' : '打开' }}扫描线</UiButton></div>
    </div>
    <div class="set" aria-hidden="true">
      <div class="screen" :class="{ crt }"><small>FC · GBA · SFC</small><strong>INSERT CARTRIDGE</strong><div><i>WASD</i><i>J / K</i><i>SAVE STATE</i></div></div>
      <div class="base"><span>SUBOR · FC</span><span class="power"><i />POWER</span></div>
    </div>
  </BentoCard>
</template>

<style scoped>
.spotlight { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); align-items: center; gap: 36px; padding: 30px; }
.copy { display: grid; justify-items: start; gap: 15px; }
h2 { font-size: clamp(20px, 2.6vw, 25px); font-weight: 750; letter-spacing: -.02em; }
p { max-width: 58ch; font-size: 13.5px; line-height: 1.8; }
ul { display: flex; flex-wrap: wrap; gap: 9px; margin: 0; padding: 0; list-style: none; } li { padding: 4px 12px; border: 1px solid var(--border); border-radius: 7px; background: var(--surface-2); color: var(--text-h); font-size: 12px; }
.acts { display: flex; flex-wrap: wrap; gap: 12px; padding-top: 7px; }
.start { display: inline-flex; align-items: center; gap: 9px; min-height: 44px; padding: 0 22px; border: 0; border-radius: 12px; background: linear-gradient(135deg, #e11d48, #f97316); color: #fff; font-size: 14px; font-weight: 600; white-space: nowrap; box-shadow: 0 10px 22px -10px #e11d48; transition: transform .28s var(--ease-spring), box-shadow .25s; }
.start:active { transform: scale(.955); }
@media (hover: hover) { .start:hover { transform: translateY(-1px); box-shadow: 0 14px 26px -10px #e11d48; } }
.set { padding: 14px; border: 2px solid #7f1d1d; border-radius: 16px; background: #1b1614; box-shadow: inset 0 2px 8px #000a; }
.screen { position: relative; display: grid; place-content: center; justify-items: center; gap: 8px; height: 172px; overflow: hidden; border-radius: 12px; background: #0b132b; font-family: var(--mono); text-align: center; }
.screen::after { content: ''; position: absolute; inset: 0; opacity: 0; transition: opacity .25s; background: repeating-linear-gradient(0deg, rgba(0, 0, 0, .32) 0 1px, transparent 1px 3px), radial-gradient(ellipse at center, transparent 55%, #0008); } .screen.crt::after { opacity: 1; }
.screen small { color: #fcd34d; font-size: 11.5px; letter-spacing: .12em; } .screen strong { color: #fff; font-size: clamp(13px, 1.5vw, 16px); animation: insert 1.6s steps(2) infinite; } @keyframes insert { 50% { opacity: .55; } }
.screen div { display: flex; gap: 9px; margin-top: 12px; } .screen i { padding: 3px 9px; border-radius: 6px; background: #ffffff1a; color: #67e8f9; font-size: 11px; font-style: normal; }
.base { display: flex; justify-content: space-between; padding: 11px 8px 1px; color: #fda4afcc; font: 11px var(--mono); } .power { display: inline-flex; align-items: center; gap: 5px; } .power i { width: 6px; height: 6px; border-radius: 50%; background: #ef4444; animation: power 2s ease-in-out infinite; } @keyframes power { 50% { opacity: .35; box-shadow: 0 0 8px #ef4444; } }
@media (max-width: 760px) { .spotlight { grid-template-columns: minmax(0, 1fr); gap: 22px; padding: 22px 18px; } .screen { height: 146px; } .acts > * { flex: 1; } }
</style>
