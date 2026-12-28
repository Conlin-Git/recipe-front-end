<script setup lang="ts">
/**
 * 终局拍立得：相纸从卡槽里吐出来，一秒半内慢慢显影。白边随当季换花样，盖着朱砂日期和趣味称号，
 * 可以贴两枚手账贴纸，挪到喜欢的位置再保存或分享。
 */
import { Download, Share2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { toast } from '../../composables/useToast'
import { season, type Season } from '../../design-system/season'
import { play, vibrate } from '../../design-system/sound'
import { holdToSave } from '../../design-system/wechat'
import type { GameMeta } from '../../games/catalog'
import { drawSeal } from '../../utils/paper'
import BaseDialog from '../common/BaseDialog.vue'
import '../ui/handIconsMore'
import UiButton from '../ui/UiButton.vue'
import { coverUrl } from './GameArt.vue'

const props = defineProps<{ meta: GameMeta; ranking: Array<{ name: string; score?: number; win: boolean; me: boolean }>; headline: string; record?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const W = 720, H = 900, PAD = 42, SHOT_H = 610
const FRAMES: Record<Season | 'plain', { paper: string; mark: string }> = {
  winter: { paper: '#eef5fb', mark: '#9cc3e4' }, spring: { paper: '#fdeef3', mark: '#f3a9c0' }, summer: { paper: '#e9f5fa', mark: '#7cc0e2' }, autumn: { paper: '#fbf0dc', mark: '#dca64a' }, plain: { paper: '#fffdf7', mark: '#d6cab4' },
}
const canvas = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)

/** 趣味称号：看名次和分差 */
const title = computed(() => {
  const mine = props.ranking.find((p) => p.me), scores = props.ranking.map((p) => p.score).filter((s): s is number => typeof s === 'number')
  if (!mine) return '围观群众代表'
  if (props.record) return '破纪录的人'
  if (props.headline === '平局') return '棋逢对手'
  const [a, b] = scores
  if (mine.win) return a !== undefined && b !== undefined && Math.abs(a - b) <= Math.max(1, Math.abs(a) * 0.05) ? '险胜一筹' : a !== undefined && b !== undefined && Math.abs(a) > Math.abs(b) * 1.6 ? '一骑绝尘' : '今晚赢家'
  return props.ranking.at(-1)?.me ? '重在参与' : '虽败犹荣'
})

function flower(c: CanvasRenderingContext2D, kind: Season | 'plain', x: number, y: number, r: number, color: string) {
  c.save()
  c.translate(x, y)
  c.strokeStyle = c.fillStyle = color
  c.lineWidth = 2.4
  c.lineCap = 'round'
  if (kind === 'winter') for (let k = 0; k < 6; k++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -r); c.moveTo(0, -r * 0.6); c.lineTo(-r * 0.3, -r * 0.85); c.moveTo(0, -r * 0.6); c.lineTo(r * 0.3, -r * 0.85); c.stroke() }
  else if (kind === 'spring') for (let k = 0; k < 5; k++) { c.rotate((Math.PI * 2) / 5); c.beginPath(); c.ellipse(0, -r * 0.55, r * 0.32, r * 0.5, 0, 0, Math.PI * 2); c.fill() }
  else if (kind === 'summer') { c.beginPath(); c.arc(0, 0, r * 0.7, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(-r * 0.2, -r * 0.2, r * 0.18, 0, Math.PI * 2); c.fill() }
  else if (kind === 'autumn') { c.rotate(0.5); c.beginPath(); c.moveTo(0, r * 0.7); c.quadraticCurveTo(-r, 0, -r * 0.7, -r * 0.6); c.quadraticCurveTo(-r * 0.2, -r * 0.9, 0, -r * 0.45); c.quadraticCurveTo(r * 0.2, -r * 0.9, r * 0.7, -r * 0.6); c.quadraticCurveTo(r, 0, 0, r * 0.7); c.fill() }
  c.restore()
}
async function paint() {
  const el = canvas.value, c = el?.getContext('2d')
  if (!el || !c) return
  const art = new Image()
  art.src = coverUrl(props.meta.id)!
  await art.decode().catch(() => {})
  const kind = season.value ?? 'plain', frame = FRAMES[kind]
  c.fillStyle = frame.paper
  c.fillRect(0, 0, W, H)
  // 边框花样：四周撒一圈，正中留白
  for (let i = 0; i < 26; i++) {
    const t = i / 26, side = i % 4, along = (t * 7.3) % 1
    const [x, y] = side === 0 ? [along * W, 18] : side === 1 ? [W - 18, along * H] : side === 2 ? [along * W, H - 22] : [18, along * H]
    c.globalAlpha = 0.5
    flower(c, kind, x!, y!, 11 + (i % 3) * 4, frame.mark)
  }
  c.globalAlpha = 1
  // 照片：封面铺满，下半压一层暖墨写成绩
  c.save()
  c.beginPath()
  c.rect(PAD, PAD, W - PAD * 2, SHOT_H)
  c.clip()
  c.fillStyle = '#f3ecde'
  c.fillRect(PAD, PAD, W - PAD * 2, SHOT_H)
  if (art.naturalWidth) { const h = SHOT_H * 0.72, w = (h * art.naturalWidth) / art.naturalHeight; c.drawImage(art, W / 2 - w / 2, PAD, w, h) }
  const shade = c.createLinearGradient(0, PAD + SHOT_H * 0.42, 0, PAD + SHOT_H)
  shade.addColorStop(0, 'rgba(33,27,22,0)')
  shade.addColorStop(0.42, 'rgba(33,27,22,.82)')
  shade.addColorStop(1, 'rgba(33,27,22,.94)')
  c.fillStyle = shade
  c.fillRect(PAD, PAD, W - PAD * 2, SHOT_H)
  const font = (size: number, weight = 700, serif = false) => { c.font = `${weight} ${size}px ${serif ? '"Songti SC", "Noto Serif SC", serif' : '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif'}` }
  c.textBaseline = 'alphabetic'
  font(40, 800)
  c.fillStyle = '#fffdf7'
  c.fillText(props.headline.slice(0, 14), PAD + 28, PAD + SHOT_H - 216)
  props.ranking.slice(0, 4).forEach((p, i) => {
    const y = PAD + SHOT_H - 160 + i * 42
    font(26, p.win ? 800 : 500)
    c.fillStyle = p.win ? '#f6d365' : p.me ? '#ffc6d9' : '#e7decb'
    c.textAlign = 'left'
    c.fillText(`${i + 1}  ${p.name.slice(0, 10)}${p.me ? '（我）' : ''}`, PAD + 28, y)
    if (p.score !== undefined) { c.textAlign = 'right'; c.fillText(p.score.toLocaleString(), W - PAD - 28, y) }
  })
  c.restore()
  c.strokeStyle = 'rgba(33,27,22,.35)'
  c.lineWidth = 2
  c.strokeRect(PAD, PAD, W - PAD * 2, SHOT_H)
  // 白边：朱砂手写日期 + 称号
  c.textAlign = 'left'
  const now = new Date()
  c.save()
  c.translate(PAD + 6, PAD + SHOT_H + 92)
  c.rotate(-0.025)
  font(54, 800, true)
  c.fillStyle = '#211b16'
  c.fillText(title.value, 0, 0)
  font(27, 600, true)
  c.fillStyle = '#d94a2b'
  c.fillText(`${now.getFullYear()}.${now.getMonth() + 1}.${now.getDate()}  《${props.meta.name}》`, 3, 48)
  c.restore()
  font(19, 600)
  c.fillStyle = '#988c7d'
  c.fillText('方桌 · 桌灵方糖拍摄', PAD + 8, H - 34)
  drawSeal(c, W - 104, H - 116, 86)
  ready.value = true
}
onMounted(() => { void paint(); play('whoosh'); setTimeout(() => play('ceramic', 1), 900); vibrate([6, 30, 6, 30, 6]) })

// ---- 贴纸：最多两枚，可以拖 ----
const STICKERS = ['🌸', '⭐', '🐱', '🍵', '👑', '🎲', '🧧', '💮']
const stuck = ref<Array<{ id: number; icon: string; x: number; y: number; r: number }>>([])
let serial = 0
function stick(icon: string) {
  if (stuck.value.length >= 2) stuck.value = stuck.value.slice(1)
  stuck.value = [...stuck.value, { id: ++serial, icon, x: 24 + Math.random() * 50, y: 18 + Math.random() * 30, r: Math.random() * 30 - 15 }]
  play('pop')
  vibrate(6)
}
const photo = ref<HTMLElement | null>(null)
let held = 0
function grab(id: number, e: PointerEvent) { held = id; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function drag(e: PointerEvent) {
  const r = photo.value?.getBoundingClientRect(), s = stuck.value.find((x) => x.id === held)
  if (!r || !s) return
  s.x = Math.min(94, Math.max(4, ((e.clientX - r.left) / r.width) * 100))
  s.y = Math.min(96, Math.max(3, ((e.clientY - r.top) / r.height) * 100))
}

async function file() {
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const c = out.getContext('2d')!
  c.drawImage(canvas.value!, 0, 0)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '84px sans-serif'
  for (const s of stuck.value) { c.save(); c.translate((s.x / 100) * W, (s.y / 100) * H); c.rotate((s.r * Math.PI) / 180); c.fillText(s.icon, 0, 0); c.restore() }
  const blob = await new Promise<Blob>((ok, bad) => out.toBlob((b) => (b ? ok(b) : bad(new Error('相片没有洗出来，再试一次'))), 'image/png'))
  return new File([blob], `方桌拍立得-${props.meta.name}.png`, { type: 'image/png' })
}
let url = ''
onBeforeUnmount(() => { if (url) URL.revokeObjectURL(url) })
const canShare = typeof navigator.canShare === 'function'
async function save() {
  try { if (url) URL.revokeObjectURL(url); const f = await file(); if (await holdToSave(f, f.name)) { play('stamp'); return } const a = document.createElement('a'); a.href = url = URL.createObjectURL(f); a.download = f.name; a.click(); play('stamp') } catch (e) { toast.error(e instanceof Error ? e.message : '没有保存成功') }
}
async function share() {
  try { const f = await file(); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: `《${props.meta.name}》${title.value}` }); else await save() } catch { /* 取消分享 */ }
}
</script>

<template>
  <BaseDialog open icon="camera" title="拍立得战绩卡" @close="emit('close')">
    <div class="wrap">
      <i class="slot" aria-hidden="true" />
      <div ref="photo" class="photo" :class="{ out: ready }"><canvas ref="canvas" :width="W" :height="H" role="img" :aria-label="`《${meta.name}》${headline}，${title}`" /><i class="fog" aria-hidden="true" />
        <button v-for="s in stuck" :key="s.id" type="button" class="sticker" data-silent :aria-label="`贴纸 ${s.icon}，按住拖动，双击揭掉`" :style="{ left: `${s.x}%`, top: `${s.y}%`, '--r': `${s.r}deg` }" @pointerdown.prevent="grab(s.id, $event)" @pointermove="held === s.id && drag($event)" @pointerup="held = 0" @pointercancel="held = 0" @dblclick="stuck = stuck.filter((x) => x.id !== s.id)">{{ s.icon }}</button></div>
      <div class="tray" role="group" aria-label="手账贴纸，最多两枚"><button v-for="i in STICKERS" :key="i" type="button" data-silent :aria-label="`贴上 ${i}`" @click="stick(i)">{{ i }}</button></div>
      <div class="acts"><UiButton v-if="canShare" @click="share"><Share2 :size="16" />分享</UiButton><UiButton variant="primary" @click="save"><Download :size="16" />保存相片</UiButton></div>
    </div>
  </BaseDialog>
</template>

<style scoped>
.wrap { display: grid; justify-items: center; gap: 13px; }
.slot { z-index: 2; width: min(330px, 92%); height: 13px; margin-bottom: -20px; border-radius: 7px; background: linear-gradient(180deg, #4a4037, #211b16); box-shadow: 0 3px 6px rgba(38, 28, 16, .4); }
.photo { position: relative; width: min(290px, 76vw); clip-path: inset(0 -30px -40px); } .photo canvas { width: 100%; border-radius: 3px; box-shadow: 0 10px 24px -10px rgba(38, 28, 16, .55); }
/* 相纸先吐出来，再从米白的雾里慢慢显影 */
.photo:not(.out) { opacity: 0; } .out > canvas, .out > .fog { animation: eject .8s cubic-bezier(.3, .1, .3, 1) backwards; } .fog { position: absolute; inset: 4.700% 5.800% auto; height: 67.800%; background: #efe6d3; opacity: 0; pointer-events: none; } .out > .fog { animation: eject .8s cubic-bezier(.3, .1, .3, 1) backwards, develop 1.5s ease-in .7s backwards; }
@keyframes eject { from { transform: translateY(-92%); } } @keyframes develop { from { opacity: 1; } 60% { opacity: .5; } }
.sticker { position: absolute; width: 44px; height: 44px; margin: -22px; padding: 0; border: 0; background: none; font-size: 34px; line-height: 44px; filter: drop-shadow(0 0 1.5px #fffdf7) drop-shadow(0 0 1.5px #fffdf7) drop-shadow(0 2px 2px rgba(0, 0, 0, .25)); transform: rotate(var(--r)); touch-action: none; cursor: grab; animation: slap .3s var(--ease-spring); } @keyframes slap { from { opacity: 0; transform: rotate(var(--r)) scale(2); } }
.tray { display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; } .tray button { width: 40px; height: 40px; padding: 0; border: 1.5px solid var(--border); border-radius: 11px; background: var(--surface-2); font-size: 20px; line-height: 1; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s; } .tray button:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.acts { display: flex; gap: 10px; }
</style>
