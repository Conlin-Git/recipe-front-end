<script setup lang="ts">
/**
 * 小霸王 FC：单机 / 同屏双人 / WebRTC 远程 2P。
 * 房主本地跑模拟器并把画面推给朋友，朋友的按键经数据通道注入 2 号手柄，因此朋友不需要卡带，画面也永远一致。
 */
import { ChevronLeft, Copy, Gamepad2, Maximize, MessageCircle, Pause, Play, Power, RotateCcw, Save, Tv, Upload, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import ChatPanel from '../../components/games/ChatPanel.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { useUiStore } from '../../stores/ui'
import { idbGet } from '../../utils/idb'
import type { RoomConnection } from '../core/connection'
import { rtcSupported, StreamHost, StreamViewer, type ViewerState } from '../core/rtc'
import { BUILTIN, importRom, KEY_HELP, localRoms, maskOf, NesEmulator, readGamepad, removeRom, slotKey, type Cartridge, type NesButton, type SaveSlot } from './emulator'
import TouchPad from './TouchPad.vue'

const props = defineProps<{ conn: RoomConnection | null }>()
const emit = defineEmits<{ exit: [] }>()
const ui = useUiStore()
const isPlayer1 = computed(() => !props.conn || props.conn.isHost)
const isPlayer2 = computed(() => !!props.conn && !props.conn.isHost && props.conn.mySeat !== null)
const mate = computed(() => props.conn?.room.info?.seats.find((s) => s.kind === 'human' && s.id !== props.conn!.room.you))

const canvasBox = ref<HTMLElement | null>(null)
const screen = ref<HTMLElement | null>(null)
const video = ref<HTMLVideoElement | null>(null)
const emulator = shallowRef<NesEmulator | null>(null)
const loading = ref('')
const paused = ref(false)
const crt = ref(readCrt())
const carts = ref<Cartridge[]>([])
const slots = ref<Array<(SaveSlot & { url?: string }) | null>>([null, null, null])
const saving = ref(false)
const chat = ref(false)
const viewer = ref<ViewerState>('waiting')
const viewers = ref(0)
const muted = ref(true)
const dragging = ref(false)
const touch = matchMedia('(pointer: coarse)').matches
let fit: ResizeObserver | null = null
let streamHost: StreamHost | null = null
let streamViewer: StreamViewer | null = null

function readCrt() { try { return localStorage.getItem('afu_crt') !== 'off' } catch { return true } }
watch(crt, (on) => { try { localStorage.setItem('afu_crt', on ? 'on' : 'off') } catch { /* 仅本次生效 */ } })
const refresh = async () => { try { carts.value = await localRoms() } catch { carts.value = [] } }

// ---------------- 房主：启动、存档、推流 ----------------
/** 启动序号：加载要好几秒，期间离开页面或换了房主，这次启动就作废 */
let boot = 0
let booting: HTMLCanvasElement | null = null
async function launch(cart: Cartridge) {
  if (loading.value) return
  stop()
  const own = boot
  loading.value = cart.name
  play('stamp')
  const canvas = (booting = document.createElement('canvas'))
  try {
    canvasBox.value!.replaceChildren(canvas)
    const next = await NesEmulator.launch(canvas, cart)
    if (own !== boot) { next.exit(); canvas.remove(); return }
    emulator.value = next
    paused.value = false
    await readSlots()
    if (own !== boot) return
    if (props.conn && rtcSupported()) {
      streamHost = new StreamHost(props.conn, 'nes', next.capture(canvas), onRemoteInput)
      streamHost.onPeers = (n) => { viewers.value = n }
    }
  } catch (e) {
    if (own !== boot) { canvas.remove(); return }
    console.error('[nes]', e)
    stop()
    toast.error('卡带启动失败，换一张试试')
  } finally { loading.value = ''; booting = null }
}
/** 每个观众各有递增序号，乱序到达的旧状态直接丢弃。 */
let lastSeq = -1
let lastInputAt = 0
function onRemoteInput(from: string, data: ArrayBuffer) {
  if (mate.value?.id !== from || data.byteLength < 5) return // 换过房主后，2P 不一定坐在 1 号位
  const view = new DataView(data)
  const seq = view.getUint32(0)
  if (seq <= lastSeq && lastSeq - seq < 1e6) return
  lastSeq = seq
  lastInputAt = performance.now()
  emulator.value?.setPad(2, view.getUint8(4))
}
function stop() {
  boot++
  // 画布离开页面后，模拟器会把它挂到 body 上继续加载；先藏起来，等加载完再移除
  if (booting) booting.style.display = 'none'
  streamHost?.dispose(); streamHost = null
  emulator.value?.exit(); emulator.value = null
  canvasBox.value?.replaceChildren()
  viewers.value = 0
  lastSeq = -1
}
async function pick(files: FileList | null | undefined) {
  const file = files?.[0]
  if (!file) return
  try { const cart = await importRom(file); await refresh(); await launch(cart) } catch (e) { toast.error(e instanceof Error ? e.message : '无法读取这个文件') }
}
async function drop(cart: Cartridge) { await removeRom(cart.id); await refresh() }
async function readSlots() {
  slots.value.forEach((s) => s?.url && URL.revokeObjectURL(s.url))
  slots.value = await Promise.all([0, 1, 2].map(async (i) => {
    const s = await idbGet<SaveSlot>('states', slotKey(emulator.value!.cart.id, i)).catch(() => undefined)
    return s ? { ...s, url: s.thumb ? URL.createObjectURL(s.thumb) : undefined } : null
  }))
}
async function save(i: number) { try { await emulator.value!.save(i); await readSlots(); play('success'); toast.success(`已存到 ${i + 1} 号档`) } catch { toast.error('存档失败，请再试一次') } }
async function load(i: number) { try { if (await emulator.value!.load(i)) { play('pop'); saving.value = false } } catch { toast.error('读档失败') } }
function togglePause() { emulator.value?.toggle(); paused.value = !!emulator.value?.paused }

// ---------------- 2P 与观众 ----------------
let seq = 0
let sent = -1
let sentAt = 0
const keyboard = new Set<NesButton>()
const touchMask = ref(0)
const REMOTE_KEYS: Record<string, NesButton> = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyK: 'a', KeyJ: 'b', KeyO: 'a', KeyI: 'b', Enter: 'start', KeyQ: 'select',
}
function onKey(e: KeyboardEvent) {
  if (!isPlayer2.value || (e.target as HTMLElement).closest?.('input, textarea')) return
  const b = REMOTE_KEYS[e.code]
  if (!b) return
  e.preventDefault()
  if (e.type === 'keydown') keyboard.add(b)
  else keyboard.delete(b)
}
/** 按着键切走窗口时收不到松开事件，不清掉角色会一直跑 */
const releaseKeys = () => keyboard.clear()
let raf = 0
function loop() {
  raf = requestAnimationFrame(loop)
  const now = performance.now()
  if (isPlayer1.value) {
    if (emulator.value && touch) emulator.value.setPad(1, touchMask.value)
    // 2P 掉线时松开他的全部按键，避免角色一直跑
    if (emulator.value && lastSeq >= 0 && now - lastInputAt > 800) { emulator.value.setPad(2, 0); lastSeq = -1 }
    return
  }
  if (!isPlayer2.value || !streamViewer) return
  const mask = maskOf(keyboard) | touchMask.value | (readGamepad() ?? 0)
  // 变化立即发，另外每 60ms 重发一次，弥补不可靠通道的丢包
  if (mask === sent && now - sentAt < 60) return
  const packet = new Uint8Array(new ArrayBuffer(5))
  new DataView(packet.buffer).setUint32(0, ++seq)
  packet[4] = mask
  streamViewer.send(packet)
  sent = mask
  sentAt = now
}
function startViewer() {
  if (!props.conn || streamViewer || !rtcSupported()) return
  streamViewer = new StreamViewer(props.conn, 'nes', (stream) => {
    if (!video.value) return
    video.value.srcObject = stream
    if (stream) video.value.play().catch(() => {})
  }, (s) => { viewer.value = s })
}
const retry = () => streamViewer?.retry()
function unmute() { muted.value = false; video.value?.play().catch(() => {}) }

// 房主换人时重新判断自己是推流方还是观看方
watch(isPlayer1, (host) => {
  if (host) { streamViewer?.dispose(); streamViewer = null } else { stop(); startViewer() }
})
onMounted(() => {
  ui.immersive = true
  fit = new ResizeObserver(([e]) => canvasBox.value?.style.setProperty('--k', String(Math.min(e!.contentRect.width / 768, e!.contentRect.height / 720))))
  fit.observe(screen.value!)
  void refresh()
  if (!isPlayer1.value) startViewer()
  addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('blur', releaseKeys)
  raf = requestAnimationFrame(loop)
})
onBeforeUnmount(() => {
  ui.immersive = false
  cancelAnimationFrame(raf)
  removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('blur', releaseKeys)
  fit?.disconnect()
  streamViewer?.dispose()
  stop()
})
const fullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void screen.value?.requestFullscreen?.().catch(() => toast.error('这个浏览器不支持全屏')) }
async function copyLink() { try { await navigator.clipboard.writeText(`${location.origin}/games/nes?room=${props.conn!.code}`); toast.success('邀请链接已复制') } catch { toast.error('复制失败，请手动复制地址栏') } }
const VIEWER_TEXT: Record<ViewerState, string> = { waiting: '等房主插上卡带…', connecting: '正在和房主建立直连…', live: '', failed: '直连没有成功，双方网络可能都在严格防火墙后面。换成手机热点通常可以解决。' }
</script>

<template>
  <div class="nes" :class="{ on: emulator || viewer === 'live' }" @dragover.prevent="isPlayer1 && (dragging = true)" @dragleave="dragging = false" @drop.prevent="dragging = false; isPlayer1 && pick($event.dataTransfer?.files)">
    <header>
      <button class="icon-button" type="button" aria-label="返回" @click="emit('exit')"><ChevronLeft :size="21" /></button>
      <strong>小霸王 FC</strong>
      <template v-if="conn"><button class="chip code" type="button" @click="copyLink"><Copy :size="14" />{{ conn.code }}</button>
        <span class="mate"><Gamepad2 :size="15" />{{ isPlayer2 ? '你是 2P' : conn.mySeat === null ? '观战中' : mate ? `2P：${mate.name}${mate.connected ? '' : '（掉线）'}` : '等朋友加入' }}</span></template>
      <span class="gap" />
      <button v-if="conn" class="icon-button" type="button" aria-label="聊天" @click="chat = true"><MessageCircle :size="19" /></button>
      <button class="icon-button" type="button" :aria-pressed="crt" aria-label="显像管效果" @click="crt = !crt"><Tv :size="19" /></button>
      <button class="icon-button" type="button" aria-label="全屏" @click="fullscreen"><Maximize :size="19" /></button>
    </header>

    <div class="deck">
      <div class="tv">
        <div ref="screen" class="screen" :class="{ crt }">
          <div v-show="isPlayer1" ref="canvasBox" class="canvas" />
          <video v-if="!isPlayer1" v-show="viewer === 'live'" ref="video" playsinline autoplay :muted="muted" />
          <div v-if="isPlayer1 && !emulator && !loading" class="shelf">
            <h2>选一张卡带</h2>
            <ul>
              <li v-for="c in BUILTIN" :key="c.id"><button type="button" class="cart press" @click="launch(c)"><b>{{ c.name }}</b><small>{{ c.note }}</small></button></li>
              <li v-for="c in carts" :key="c.id"><button type="button" class="cart mine press" @click="launch(c)"><b>{{ c.name }}</b><small>本机卡带</small></button><button class="del" type="button" :aria-label="`移除 ${c.name}`" @click="drop(c)"><X :size="14" /></button></li>
              <li><label class="cart add press"><Upload :size="20" /><b>打开本地 .nes</b><small>只存在你的浏览器里</small><input type="file" accept=".nes" hidden @change="pick(($event.target as HTMLInputElement).files)" /></label></li>
            </ul>
          </div>
          <p v-else-if="loading" class="msg">正在读取 {{ loading }}…</p>
          <div v-else-if="!isPlayer1 && viewer !== 'live'" class="msg"><p>{{ rtcSupported() ? VIEWER_TEXT[viewer] : '这个浏览器不支持点对点画面，请换用最新的 Chrome、Edge 或 Safari。' }}</p><UiButton v-if="viewer === 'failed'" size="sm" @click="retry">重试</UiButton></div>
          <button v-else-if="!isPlayer1 && muted" class="unmute" type="button" @click="unmute">点这里打开声音</button>
          <p v-if="paused" class="msg">暂停</p>
          <div v-if="dragging" class="msg drop">松手插入卡带</div>
        </div>
        <div v-if="isPlayer1" class="panel">
          <button type="button" class="sw red" :disabled="!emulator" @click="stop(); refresh()"><Power :size="15" />换卡</button>
          <button type="button" class="sw" :disabled="!emulator" @click="togglePause"><Play v-if="paused" :size="15" /><Pause v-else :size="15" />{{ paused ? '继续' : '暂停' }}</button>
          <button type="button" class="sw" :disabled="!emulator" @click="emulator?.restart(); paused = false"><RotateCcw :size="15" />重启</button>
          <button type="button" class="sw" :disabled="!emulator" @click="saving = true"><Save :size="15" />存档</button>
          <span class="led" :class="{ lit: !!emulator }" />
          <small v-if="conn && emulator">{{ viewers ? `${viewers} 人正在看你的画面` : '画面会自动推给进来的朋友' }}</small>
        </div>
      </div>
      <TouchPad v-if="touch && (isPlayer1 ? emulator : isPlayer2)" @change="touchMask = $event" />
      <p v-else-if="!touch" class="keys"><template v-if="isPlayer1">1P：{{ KEY_HELP[1] }}<br v-if="!conn" /><template v-if="!conn">2P（同屏）：{{ KEY_HELP[2] }}</template></template><template v-else-if="isPlayer2">{{ KEY_HELP[1] }}，也可以接手柄</template></p>
    </div>

    <BaseDialog :open="saving" title="即时存档" @close="saving = false">
      <ul class="slots"><li v-for="(s, i) in slots" :key="i"><span class="shot"><img v-if="s?.url" :src="s.url" alt="" /><template v-else>空</template></span><div><b>{{ i + 1 }} 号档</b><small>{{ s ? new Date(s.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '还没有存档' }}</small></div><UiButton size="sm" @click="save(i)">存</UiButton><UiButton size="sm" :disabled="!s" @click="load(i)">读</UiButton></li></ul>
    </BaseDialog>
    <BaseDialog v-if="conn" :open="chat" title="聊天" @close="chat = false"><div class="sheet"><ChatPanel :conn="conn" /></div></BaseDialog>
  </div>
</template>

<style scoped>
.nes { display: flex; flex-direction: column; height: 100%; min-height: 0; }
header { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 10px; }
header strong { color: var(--text-h); white-space: nowrap; }
.gap { flex: 1; }
.code { min-height: 32px; font-family: var(--mono); font-size: 13px; }
.mate { display: inline-flex; align-items: center; gap: 5px; min-width: 0; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.deck { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 4px 12px 12px; container-type: size; }
.tv { display: flex; flex-direction: column; width: min(100cqw, (100cqh - 110px) * 1.0667, 860px); padding: 14px; border-radius: 26px; background: linear-gradient(180deg, #efe9dc, #d9d0bd); box-shadow: var(--shadow-3), inset 0 1px 0 #fff8; }
.screen { position: relative; overflow: hidden; aspect-ratio: 256 / 240; border-radius: 16px; background: #0c0d10; }
.canvas { position: absolute; inset: 0; overflow: hidden; }
/* 模拟器按元素的 CSS 尺寸计算视口：固定成设计尺寸，再整体缩放，任何屏幕上画面都不会偏移 */
.canvas :deep(canvas) { position: absolute; left: 50%; top: 50%; width: 768px !important; height: 720px !important; max-width: none; margin: -360px 0 0 -384px; transform: scale(var(--k, 1)); image-rendering: pixelated; outline: none; }
video { width: 100%; height: 100%; object-fit: contain; image-rendering: pixelated; }
.crt::after { content: ''; position: absolute; z-index: 1; inset: 0; pointer-events: none; background: repeating-linear-gradient(0deg, #0000 0 2px, #00000038 2px 3px), radial-gradient(ellipse at center, #0000 58%, #000a 100%); }
.crt { border-radius: 26px / 20px; }
.screen:fullscreen { aspect-ratio: auto; border-radius: 0; }
.shelf { position: absolute; inset: 0; overflow: auto; padding: 18px; color: #e8e9ee; }
.shelf h2 { margin-bottom: 12px; font-size: 18px; color: #fff; }
.shelf ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
.shelf li { position: relative; }
.cart { display: flex; flex-direction: column; justify-content: flex-end; width: 100%; height: 100px; padding: 12px; border: 0; border-radius: 10px 10px 14px 14px; background: linear-gradient(180deg, #c74a3a 0 62%, #8f2c20 62%); color: #fff; text-align: left; cursor: pointer; }
.cart b { font-size: 14px; line-height: 1.35; margin-bottom: auto; }
.cart small { font-size: 11.5px; color: #ffffffd0; }
.mine { background: linear-gradient(180deg, #d9a52b 0 62%, #96701a 62%); }
.add { border: 1.5px dashed #ffffff55; background: none; }
.add b { margin: 6px 0 0; } .add svg { margin-bottom: auto; }
.del { position: absolute; top: 6px; right: 6px; display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 50%; background: #0006; color: #fff; }
.msg { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 24px; color: #e8e9ee; font-size: 16px; text-align: center; background: #0c0d10b8; }
.msg p { max-width: 34ch; }
.drop { border: 3px dashed #fff8; }
.unmute { position: absolute; z-index: 2; left: 50%; bottom: 16px; padding: 9px 18px; border: 0; border-radius: 99px; background: #fff; color: #17181b; font-size: 14px; transform: translateX(-50%); }
.panel { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-top: 12px; color: #5b5344; }
.sw { display: inline-flex; align-items: center; gap: 5px; min-height: 36px; padding: 0 12px; border: 0; border-radius: 9px; background: #55504a; color: #f4efe4; font-size: 13px; box-shadow: 0 3px 0 #2e2a26; transition: transform .1s; }
.sw:active { transform: translateY(2px); box-shadow: 0 1px 0 #2e2a26; }
.sw:disabled { opacity: .45; }
.red { background: #b3352b; box-shadow: 0 3px 0 #73201a; }
.led { width: 9px; height: 9px; border-radius: 50%; background: #7a2a22; } .led.lit { background: #ff4b3a; box-shadow: 0 0 8px #ff4b3a; }
.panel small { font-size: 12.5px; }
.keys { font-size: 13px; text-align: center; }
.slots { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.slots li { display: flex; align-items: center; gap: 12px; }
.slots div { flex: 1; } .slots b { display: block; color: var(--text-h); font-size: 15px; } .slots small { font-size: 13px; }
.shot { display: grid; place-items: center; width: 72px; height: 60px; overflow: hidden; border-radius: 10px; background: var(--surface-3); font-size: 13px; }
.sheet { height: min(60dvh, 460px); }
@media (max-width: 640px) { header { gap: 4px; padding-inline: 6px; } header strong:has(+ .chip) { display: none; } }
@media (max-width: 640px), (pointer: coarse) { .deck { justify-content: flex-start; padding-inline: 8px; } .tv { width: min(100cqw, (100cqh - 250px) * 1.0667); padding: 8px; border-radius: 18px; } .screen { border-radius: 12px; } .panel { gap: 6px; padding-top: 8px; } .panel small, .led { display: none; } .sw { padding: 0 9px; } .deck > .pad { width: 100%; margin-top: auto; } }
/* 矮屏（手机横屏、分屏窗口）：画面按高度铺满，控制按钮排在右侧 */
@media (max-height: 500px) and (orientation: landscape) { .deck { flex-direction: row; justify-content: center; padding-block: 2px 6px; } .tv { flex-direction: row; gap: 10px; width: auto; height: 100cqh; padding: 8px; } .screen { height: calc(100cqh - 16px); } .panel { flex-direction: column; flex-wrap: nowrap; justify-content: center; padding: 0; } .keys { display: none; } }
@media (pointer: coarse) and (orientation: landscape) { .deck > .pad { position: absolute; left: 0; right: 0; bottom: 0; pointer-events: none; } .deck > .pad > :deep(*) { pointer-events: auto; opacity: .75; } }
</style>
