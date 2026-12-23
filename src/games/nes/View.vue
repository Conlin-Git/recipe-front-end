<script setup lang="ts">
/**
 * 全能掌机：FC、GBA、SFC 按卡带自动换核心、外壳与按键。单机 / 同屏双人 / WebRTC 远程 2P（GBA 只有单人）。
 * 房主本地跑模拟器并把画面推给朋友，朋友的按键经数据通道注入 2 号手柄，因此朋友不需要卡带，画面也永远一致。
 */
import { ChevronLeft, Copy, FastForward, Gamepad2, Maximize, MessageCircle, Pause, Play, Power, RotateCcw, Save, Tv, Upload, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import ChatPanel from '../../components/games/ChatPanel.vue'
import VoiceControl from '../../components/games/VoiceControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { useUiStore } from '../../stores/ui'
import { idbGet } from '../../utils/idb'
import type { RoomConnection } from '../core/connection'
import { rtcSupported, StreamHost, StreamViewer, type ViewerState } from '../core/rtc'
import type { VoiceRoom } from '../core/voice'
import { BUILTIN, CoreMissing, Emulator, importRom, localRoms, readGamepad, removeRom, slotKey, systemOf, type Cartridge, type SaveSlot } from './emulator'
import { ACCEPT, maskOf, packInput, readInput, remoteKeys, SYSTEM_LIST, SYSTEMS, type PadButton, type System } from './systems'
import TouchPad from './TouchPad.vue'

const props = defineProps<{ conn: RoomConnection | null; voice?: VoiceRoom | null }>()
const emit = defineEmits<{ exit: [] }>()
const ui = useUiStore()
const isPlayer1 = computed(() => !props.conn || props.conn.isHost)
const isPlayer2 = computed(() => !!props.conn && !props.conn.isHost && props.conn.mySeat !== null)
const mate = computed(() => props.conn?.room.info?.seats.find((s) => s.kind === 'human' && s.id !== props.conn!.room.you))

const canvasBox = ref<HTMLElement | null>(null)
const screen = ref<HTMLElement | null>(null)
const video = ref<HTMLVideoElement | null>(null)
const emulator = shallowRef<Emulator | null>(null)
/** 当前是哪台主机：自己启动时看卡带，看别人玩时由房主告知 */
const system = ref<System>('fc')
const spec = computed(() => SYSTEMS[system.value])
const turbo = ref(false)
const shelf = ref<System | 'all'>('all')
const shelved = computed(() => [...BUILTIN, ...carts.value].filter((c) => shelf.value === 'all' || systemOf(c).id === shelf.value))
const countOf = (id: System) => [...BUILTIN, ...carts.value].filter((c) => systemOf(c).id === id).length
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
  system.value = systemOf(cart).id
  await nextTick() // 外壳先换好比例，画布才量得准
  play('stamp')
  const canvas = (booting = document.createElement('canvas'))
  try {
    canvasBox.value!.replaceChildren(canvas)
    const next = await Emulator.launch(canvas, cart)
    if (own !== boot) { next.exit(); canvas.remove(); return }
    emulator.value = next
    paused.value = turbo.value = false
    await readSlots()
    if (own !== boot) return
    if (props.conn && rtcSupported()) {
      streamHost = new StreamHost(props.conn, 'nes', next.capture(canvas), onRemoteInput)
      streamHost.onPeers = (n) => { viewers.value = n }
      tellSystem()
    }
  } catch (e) {
    if (own !== boot) { canvas.remove(); return }
    console.error('[nes]', e)
    stop()
    toast.error(e instanceof CoreMissing ? e.message : '卡带启动失败，换一张试试')
  } finally { loading.value = ''; booting = null }
}
/** 每个观众各有递增序号，乱序到达的旧状态直接丢弃。 */
let lastSeq = -1
let lastInputAt = 0
function onRemoteInput(from: string, data: ArrayBuffer) {
  const input = mate.value?.id === from && spec.value.two ? readInput(data) : null // 换过房主后，2P 不一定坐在 1 号位
  if (!input) return
  const { seq, mask } = input
  if (seq <= lastSeq && lastSeq - seq < 1e6) return
  lastSeq = seq
  lastInputAt = performance.now()
  emulator.value?.setPad(2, mask)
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
function toggleTurbo() { emulator.value?.toggleTurbo(); turbo.value = !!emulator.value?.turbo; play('tick') }
function togglePause() { emulator.value?.toggle(); paused.value = !!emulator.value?.paused }

// ---------------- 2P 与观众 ----------------
let seq = 0
let sent = -1
let sentAt = 0
const keyboard = new Set<PadButton>()
const touchMask = ref(0)
const keymap = computed(() => remoteKeys(system.value))
// ---- 房主换了主机，看的人要跟着换外壳、比例和按键 ----
const META = 'nes-meta'
const tellSystem = (to?: string) => props.conn?.relay(META, { system: system.value }, to)
const offMeta = props.conn?.onRelay(META, (data, from) => {
  const m = data as { ask?: boolean; system?: System } | null
  if (m?.ask) { if (isPlayer1.value && emulator.value) tellSystem(from) } else if (!isPlayer1.value && m?.system && m.system in SYSTEMS) { system.value = m.system; keyboard.clear() }
})
function onKey(e: KeyboardEvent) {
  if (!isPlayer2.value || (e.target as HTMLElement).closest?.('input, textarea')) return
  const b = keymap.value[e.code]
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
  if (!isPlayer2.value || !streamViewer || !spec.value.two) return
  const mask = maskOf(keyboard) | touchMask.value | (readGamepad(system.value) ?? 0)
  // 变化立即发，另外每 60ms 重发一次，弥补不可靠通道的丢包
  if (mask === sent && now - sentAt < 60) return
  streamViewer.send(packInput(++seq, mask))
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
  props.conn.relay(META, { ask: true })
}
const retry = () => streamViewer?.retry()
function unmute() { muted.value = false; video.value?.play().catch(() => {}) }

// 房主换人时重新判断自己是推流方还是观看方
watch(isPlayer1, (host) => {
  if (host) { streamViewer?.dispose(); streamViewer = null } else { stop(); startViewer() }
})
/** 画面缩放：容器变了要重算；全屏时容器不变，换机种也要重算 */
function rescale() { const el = screen.value; if (el) canvasBox.value?.style.setProperty('--k', String(Math.min(el.clientWidth / spec.value.width, el.clientHeight / spec.value.height))) }
watch(spec, rescale, { flush: 'post' })
onMounted(() => {
  ui.immersive = true
  fit = new ResizeObserver(rescale)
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
  offMeta?.()
  streamViewer?.dispose()
  stop()
})
const fullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void screen.value?.requestFullscreen?.().catch(() => toast.error('这个浏览器不支持全屏')) }
async function copyLink() { try { await navigator.clipboard.writeText(`${location.origin}/games/nes?room=${props.conn!.code}`); toast.success('邀请链接已复制') } catch { toast.error('复制失败，请手动复制地址栏') } }
const VIEWER_TEXT: Record<ViewerState, string> = { waiting: '等房主插上卡带…', connecting: '正在和房主建立直连…', live: '', failed: '直连没有成功，双方网络可能都在严格防火墙后面。换成手机热点通常可以解决。' }
</script>

<template>
  <div class="nes" :class="[`sys-${system}`, { on: emulator || viewer === 'live' }]" :style="{ '--ratio': spec.width / spec.height, '--w': `${spec.width}px`, '--h': `${spec.height}px` }" @dragover.prevent="isPlayer1 && (dragging = true)" @dragleave="dragging = false" @drop.prevent="dragging = false; isPlayer1 && pick($event.dataTransfer?.files)">
    <header>
      <button class="icon-button" type="button" aria-label="返回" @click="emit('exit')"><ChevronLeft :size="21" /></button>
      <strong>{{ emulator || viewer === 'live' ? `小霸王 · ${spec.tag}` : '小霸王全能掌机' }}</strong>
      <template v-if="conn"><button class="chip code" type="button" @click="copyLink"><Copy :size="14" />{{ conn.code }}</button>
        <span class="mate"><Gamepad2 :size="15" />{{ isPlayer2 ? (spec.two ? '你是 2P' : `${spec.tag} 是单人掌机，你在看`) : conn.mySeat === null ? '观战中' : mate ? `2P：${mate.name}${mate.connected ? '' : '（掉线）'}` : '等朋友加入' }}</span></template>
      <span class="gap" />
      <VoiceControl v-if="voice" :voice="voice" />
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
            <div class="shelf-head"><h2>选一张卡带</h2><div class="tabs" role="group" aria-label="按主机筛选"><button type="button" :aria-pressed="shelf === 'all'" @click="shelf = 'all'">全部</button><button v-for="x in SYSTEM_LIST" :key="x.id" type="button" :aria-pressed="shelf === x.id" @click="shelf = x.id">{{ x.tag }}<small class="num">{{ countOf(x.id) }}</small></button></div></div>
            <ul>
              <li v-for="c in shelved" :key="c.id"><button type="button" class="cart press" :class="`of-${systemOf(c).id}`" @click="launch(c)"><b>{{ c.name }}</b><small>{{ systemOf(c).tag }} · {{ c.note ?? '本机卡带' }}</small></button><button v-if="c.file" class="del" type="button" :aria-label="`移除 ${c.name}`" @click="drop(c)"><X :size="14" /></button></li>
              <li><label class="cart add press"><Upload :size="20" /><b>打开本地卡带</b><small>.nes .gba .sfc，只存在你的浏览器里</small><input type="file" :accept="ACCEPT" hidden @change="pick(($event.target as HTMLInputElement).files)" /></label></li>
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
          <button v-if="spec.turbo" type="button" class="sw" :class="{ lit: turbo }" :disabled="!emulator" :aria-pressed="turbo" @click="toggleTurbo"><FastForward :size="15" />2×</button>
          <button type="button" class="sw" :disabled="!emulator" @click="saving = true"><Save :size="15" />存档</button>
          <span class="led" :class="{ lit: !!emulator }" />
          <small v-if="conn && emulator">{{ viewers ? `${viewers} 人正在看你的画面` : '画面会自动推给进来的朋友' }}</small>
        </div>
      </div>
      <TouchPad v-if="touch && (isPlayer1 ? emulator : isPlayer2 && spec.two)" :key="system" :system="system" @change="touchMask = $event" />
      <p v-else-if="!touch" class="keys"><template v-if="isPlayer1">{{ spec.two ? '1P：' : '' }}{{ spec.help[1] }}<template v-if="!conn && spec.help[2]"><br />2P（同屏）：{{ spec.help[2] }}</template></template><template v-else-if="isPlayer2 && spec.two">{{ spec.help[1] }}，也可以接手柄</template></p>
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
/* 有肩键的触屏手柄更高，画面少占一点 */
.sys-gba, .sys-sfc { --pad: 296px; }
/* 三套外壳：红白机深红配金、GBA 靛蓝半透、SFC 灰紫 */
.sys-fc { --shell: linear-gradient(180deg, #9b1c26, #6d0f19); --trim: #d9b45c; --panel-ink: #f3dca3; --key: #3a0a10; --key-ink: #f6e7c1; --key-edge: #22060a; }
.sys-gba { --shell: linear-gradient(160deg, #5b52d6e6, #3a3499e6 60%, #2b2676f2); --trim: #a5b4fc; --panel-ink: #e0e7ff; --key: #1e1b4b; --key-ink: #e0e7ff; --key-edge: #0f0d2e; }
.sys-sfc { --shell: linear-gradient(180deg, #d9d8e0, #b3b0c2); --trim: #6b5b9a; --panel-ink: #3f3a55; --key: #5b5378; --key-ink: #f4f2fb; --key-edge: #393250; }
.tv { display: flex; flex-direction: column; width: min(100cqw, (100cqh - 110px) * var(--ratio), 860px); padding: 14px; border: 1px solid color-mix(in srgb, var(--trim) 60%, transparent); border-radius: 26px; background: var(--shell); box-shadow: var(--shadow-3), inset 0 1px 0 #fff5, inset 0 0 0 4px color-mix(in srgb, var(--trim) 16%, transparent); transition: background .3s; }
.screen { position: relative; overflow: hidden; aspect-ratio: var(--ratio); border-radius: 16px; background: #0c0d10; }
.canvas { position: absolute; inset: 0; overflow: hidden; }
/* 模拟器按元素的 CSS 尺寸计算视口：固定成设计尺寸，再整体缩放，任何屏幕上画面都不会偏移 */
.canvas :deep(canvas) { position: absolute; left: 50%; top: 50%; width: var(--w) !important; height: var(--h) !important; max-width: none; margin: calc(var(--h) / -2) 0 0 calc(var(--w) / -2); transform: scale(var(--k, 1)); image-rendering: pixelated; outline: none; }
video { width: 100%; height: 100%; object-fit: contain; image-rendering: pixelated; }
.crt::after { content: ''; position: absolute; z-index: 1; inset: 0; pointer-events: none; background: repeating-linear-gradient(0deg, #0000 0 2px, #00000038 2px 3px), radial-gradient(ellipse at center, #0000 58%, #000a 100%); }
.crt { border-radius: 26px / 20px; }
.screen:fullscreen { aspect-ratio: auto; border-radius: 0; }
.shelf { position: absolute; inset: 0; overflow: auto; padding: 18px; color: #e8e9ee; }
.shelf-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; }
.shelf h2 { font-size: 18px; color: #fff; }
.tabs { display: flex; gap: 4px; padding: 3px; border-radius: 10px; background: #ffffff14; }
.tabs button { min-height: 36px; padding: 0 12px; border: 0; border-radius: 8px; background: none; color: #c7cad6; font-size: 13px; } .tabs small { margin-left: 5px; opacity: .7; }
.tabs [aria-pressed='true'] { background: #ffffff26; color: #fff; font-weight: 600; }
.shelf ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
.shelf li { position: relative; }
.cart { display: flex; flex-direction: column; justify-content: flex-end; width: 100%; height: 100px; padding: 12px; border: 0; border-radius: 10px 10px 14px 14px; background: linear-gradient(180deg, #c74a3a 0 62%, #8f2c20 62%); color: #fff; text-align: left; cursor: pointer; }
.cart b { font-size: 14px; line-height: 1.35; margin-bottom: auto; }
.cart small { font-size: 11.5px; color: #ffffffd0; }
.of-gba { background: linear-gradient(180deg, #5b52d6 0 62%, #37318f 62%); } .of-sfc { background: linear-gradient(180deg, #8b83a8 0 62%, #5f5780 62%); }
.add { border: 1.5px dashed #ffffff55; background: none; }
.add b { margin: 6px 0 0; } .add svg { margin-bottom: auto; }
.del { position: absolute; top: 6px; right: 6px; display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 50%; background: #0006; color: #fff; }
.msg { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 24px; color: #e8e9ee; font-size: 16px; text-align: center; background: #0c0d10b8; }
.msg p { max-width: 34ch; }
.drop { border: 3px dashed #fff8; }
.unmute { position: absolute; z-index: 2; left: 50%; bottom: 16px; padding: 9px 18px; border: 0; border-radius: 99px; background: #fff; color: #17181b; font-size: 14px; transform: translateX(-50%); }
.panel { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-top: 12px; color: var(--panel-ink); }
.sw { display: inline-flex; align-items: center; gap: 5px; min-height: 36px; padding: 0 12px; border: 0; border-radius: 9px; background: var(--key); color: var(--key-ink); font-size: 13px; box-shadow: 0 3px 0 var(--key-edge); transition: transform .1s; }
.sw.lit { background: var(--trim); color: #1b1c21; }
.sw:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--key-edge); }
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
@media (max-width: 640px), (pointer: coarse) { .deck { justify-content: flex-start; padding-inline: 8px; } .tv { width: min(100cqw, (100cqh - var(--pad, 250px)) * var(--ratio)); padding: 8px; border-radius: 18px; } .screen { border-radius: 12px; } .panel { gap: 6px; padding-top: 8px; } .panel small, .led { display: none; } .sw { padding: 0 9px; } .deck > .pad { width: 100%; margin-top: auto; } }
/* 手机竖屏顶栏放不下：谁在玩单独占一行；矮屏上电视因此窄一点，按钮跟着收一点，四个仍排成一行 */
@media (max-width: 480px) { header { flex-wrap: wrap; } .code { padding-inline: 10px; } .mate { order: 1; flex: 1 0 100%; padding-inline: 10px; } .sw { padding-inline: 7px; } }
/* 矮屏（手机横屏、分屏窗口）：画面按高度铺满，控制按钮排在右侧 */
@media (max-height: 500px) and (orientation: landscape) { .deck { flex-direction: row; justify-content: center; padding-block: 2px 6px; } .tv { flex-direction: row; gap: 10px; width: auto; height: 100cqh; padding: 8px; } .screen { height: calc(100cqh - 16px); } .panel { flex-direction: column; flex-wrap: nowrap; justify-content: center; padding: 0; } .keys { display: none; } }
@media (pointer: coarse) and (orientation: landscape) { .deck > .pad { position: absolute; left: 0; right: 0; bottom: 0; pointer-events: none; } .deck > .pad > :deep(*) { pointer-events: auto; opacity: .75; } }
</style>
