<script setup lang="ts">
import { Download, Eraser, FlipHorizontal2, ImageUp, PaintBucket, Pencil, Pipette, StickyNote, Trash2, Undo2, UserRound } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { createNote } from '../../api/life'
import { uploadAvatar } from '../../api/user'
import BaseDialog from '../../components/common/BaseDialog.vue'
import { blank, flood, PALETTES, pixelate, render, SIZES, toBlob, type PaletteId } from '../../components/toys/pixel'
import { spotOn } from '../../components/life/noteSpot'
import { encodeArt } from '../../components/life/pixelNote'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiSwitch from '../../components/ui/UiSwitch.vue'
import { announceUnlocked, earn } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { echoAt, TINTS } from '../../design-system/comicPop'
import { play } from '../../design-system/sound'
import { holdToSave } from '../../design-system/wechat'
import { useAuthStore } from '../../stores/auth'

type Tool = 'pen' | 'erase' | 'fill' | 'pick'
const KEY = 'afu_pixel'
const auth = useAuthStore()
const size = ref<number>(16)
const palette = ref<PaletteId>('famicom')
const cells = shallowRef<Int16Array>(blank(16))
const color = ref(5)
const tool = ref<Tool>('pen')
const mirror = ref(false)
/** 每一步连同当时的色板和尺寸一起记：格子里存的是颜色的序号，换了色板就对不上了 */
const history: Array<{ cells: Int16Array; size: number; palette: PaletteId }> = []
const canUndo = ref(false)
const colors = computed(() => PALETTES[palette.value].colors)
const isEmpty = computed(() => cells.value.every((c) => c < 0))
const canvas = ref<HTMLCanvasElement | null>(null)

// ---- 存取 ----
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
  if (saved && SIZES.includes(saved.size) && saved.palette in PALETTES && saved.cells?.length === saved.size ** 2) { size.value = saved.size; palette.value = saved.palette; cells.value = Int16Array.from(saved.cells) }
} catch { /* 没有可恢复的画 */ }
let saver: ReturnType<typeof setTimeout> | undefined
function saveDraft() {
  if (saver === undefined) return
  clearTimeout(saver)
  saver = undefined
  try { localStorage.setItem(KEY, JSON.stringify({ size: size.value, palette: palette.value, cells: [...cells.value] })) } catch { /* 空间不足时只是不自动保存 */ }
}
watch([cells, size, palette], () => { clearTimeout(saver); saver = setTimeout(saveDraft, 400) }, { flush: 'sync' })
watch([cells, size, palette], draw)

// ---- 画布 ----
let hover = -1
function draw() {
  const el = canvas.value
  if (!el) return
  const n = size.value, unit = Math.floor(960 / n)
  el.width = el.height = n * unit
  const ctx = el.getContext('2d')!
  cells.value.forEach((c, i) => {
    const x = (i % n) * unit, y = Math.floor(i / n) * unit
    if (c < 0) { ctx.fillStyle = (Math.floor(i / n) + (i % n)) % 2 ? '#efe6d6' : '#fffdf7'; ctx.fillRect(x, y, unit, unit) } else { ctx.fillStyle = colors.value[c]!; ctx.fillRect(x, y, unit, unit) }
  })
  ctx.strokeStyle = '#0000001c'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 1; i < n; i++) { ctx.moveTo(i * unit + 0.5, 0); ctx.lineTo(i * unit + 0.5, n * unit); ctx.moveTo(0, i * unit + 0.5); ctx.lineTo(n * unit, i * unit + 0.5) }
  ctx.stroke()
  if (hover >= 0) for (const i of targets(hover)) { ctx.strokeStyle = '#211b16'; ctx.lineWidth = 4; ctx.strokeRect((i % n) * unit + 2, Math.floor(i / n) * unit + 2, unit - 4, unit - 4) }
}
const targets = (i: number) => { const n = size.value, m = Math.floor(i / n) * n + (n - 1 - (i % n)); return mirror.value && m !== i ? [i, m] : [i] }
function remember() { history.push({ cells: cells.value.slice(), size: size.value, palette: palette.value }); if (history.length > 60) history.shift(); canUndo.value = true }
function dress(id: PaletteId) { palette.value = id; color.value = Math.min(color.value, PALETTES[id].colors.length - 1) }
function undo() {
  const last = history.pop()
  canUndo.value = history.length > 0
  if (!last) return
  size.value = last.size
  dress(last.palette)
  cells.value = last.cells
  play('slide')
}
function put(i: number) {
  const value = tool.value === 'erase' ? -1 : color.value
  const list = targets(i).filter((t) => cells.value[t] !== value)
  if (!list.length) return
  const next = cells.value.slice()
  for (const t of list) next[t] = value
  cells.value = next
  play('tick')
}
let drawing = false
let previous = -1
function at(e: PointerEvent) {
  const r = canvas.value!.getBoundingClientRect(), n = size.value
  const x = Math.floor(((e.clientX - r.left) / r.width) * n), y = Math.floor(((e.clientY - r.top) / r.height) * n)
  return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x
}
function down(e: PointerEvent) {
  const i = at(e)
  if (i < 0 || e.button > 0) return
  if (tool.value === 'pick') { if (cells.value[i]! >= 0) { color.value = cells.value[i]!; tool.value = 'pen'; play('pop') } return }
  remember()
  if (tool.value === 'fill') { let next = cells.value; for (const t of targets(i)) next = flood(next, size.value, t, color.value); cells.value = next; play('wood'); return }
  canvas.value!.setPointerCapture(e.pointerId)
  drawing = true
  previous = i
  put(i)
}
function move(e: PointerEvent) {
  const i = at(e)
  if (e.pointerType === 'mouse' && i !== hover) {
    hover = i
    canvas.value!.title = i < 0 ? '' : '列 ' + (i % size.value + 1) + ' · 行 ' + (Math.floor(i / size.value) + 1)
    draw()
  }
  if (!drawing || i < 0 || i === previous) return
  // 快速划过时补上中间漏掉的格子
  const n = size.value, x0 = previous % n, y0 = Math.floor(previous / n), x1 = i % n, y1 = Math.floor(i / n), steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
  for (let s = 1; s <= steps; s++) put(Math.round(y0 + ((y1 - y0) * s) / steps) * n + Math.round(x0 + ((x1 - x0) * s) / steps))
  previous = i
}
const up = () => { drawing = false }
const leave = () => { if (hover >= 0) { hover = -1; draw() } }
function clear() { remember(); cells.value = blank(size.value); play('card') }
function resize(next: number) {
  if (next === size.value) return
  const old = cells.value, from = size.value, out = blank(next), k = next / from
  for (let y = 0; y < next; y++) for (let x = 0; x < next; x++) out[y * next + x] = old[Math.floor(y / k) * from + Math.floor(x / k)]!
  remember()
  size.value = next
  cells.value = out
}
function setPalette(id: PaletteId) {
  if (id === palette.value) return
  const n = PALETTES[id].colors.length
  remember()
  dress(id)
  if (cells.value.some((c) => c >= n)) cells.value = cells.value.map((c) => (c < 0 ? c : c % n))
}

// ---- 照片转像素 ----
const photo = shallowRef<ImageBitmap | null>(null)
const photoOpen = ref(false)
const dither = ref(false)
const zoom = ref(1)
const contrast = ref(1.15)
const photoSize = ref<number>(32)
const photoPalette = ref<PaletteId>('famicom')
const preview = ref('')
async function choose(files: FileList | null | undefined) {
  const file = files?.[0]
  if (!file) return
  try { photo.value?.close(); photo.value = await createImageBitmap(file, { imageOrientation: 'from-image' }); zoom.value = 1; photoOpen.value = true } catch { toast.error('打不开这张图片，换 JPG 或 PNG 试试') }
}
const converted = computed(() => (photo.value ? pixelate(photo.value, { size: photoSize.value, colors: PALETTES[photoPalette.value].colors, dither: dither.value, zoom: zoom.value, contrast: contrast.value }) : null))
watch(converted, (c) => { preview.value = c ? render(c, photoSize.value, PALETTES[photoPalette.value].colors, 384).toDataURL() : '' })
function usePhoto() { if (!converted.value) return; remember(); size.value = photoSize.value; dress(photoPalette.value); cells.value = converted.value; photoOpen.value = false; play('success'); void earn('pixel') }

// ---- 导出 ----
async function download() {
  const blob = await toBlob(render(cells.value, size.value, colors.value, 1024))
  if (await holdToSave(blob, '像素画')) { void earn('pixel'); return }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `像素画-${size.value}x${size.value}.png`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  void earn('pixel')
}
const saving = ref(false)
async function setAvatar() {
  saving.value = true
  try {
    // 头像会存成不透明的 JPG，先铺一层浅底
    const blob = await toBlob(render(cells.value, size.value, colors.value, 512, '#f5efe4'))
    auth.setUser(await uploadAvatar(new File([blob], 'pixel.png', { type: 'image/png' })))
    toast.success('已设为头像')
    void earn('pixel')
  } catch (e) { toast.error(e instanceof Error ? e.message : '头像没有设置成功') } finally { saving.value = false }
}
/** 做成磁铁贴到冰箱门上：存的是格子本身，墙上按原样画出来 */
const sticking = ref(false)
async function stick(e: Event) {
  if (sticking.value) return
  sticking.value = true
  const from = e.currentTarget as Element
  try {
    const spot = await spotOn(1, { text: '', art: true })
    const { unlocked } = await createNote({ text: '', color: 'green', emoji: '', ...spot, rotate: Math.round((Math.random() * 10 - 5) * 10) / 10, art: encodeArt(cells.value, size.value, palette.value) })
    play('stamp')
    echoAt(from, '啪！贴好了', TINTS.pine)
    toast.success('像素画已经贴在手账本第 1 页', { silent: true })
    announceUnlocked(unlocked)
    void earn('pixel')
  } catch (err) { toast.error(err instanceof Error ? err.message : '没有贴上，请重试') } finally { sticking.value = false }
}
function onKey(e: KeyboardEvent) {
  if ((e.target as HTMLElement).closest('input, [role=dialog]')) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return }
  if (e.ctrlKey || e.metaKey) return
  const next = ({ b: 'pen', e: 'erase', g: 'fill', i: 'pick' } as Record<string, Tool>)[e.key.toLowerCase()]
  if (next) tool.value = next
}
onMounted(() => { draw(); addEventListener('resize', up); addEventListener('keydown', onKey) })
onBeforeUnmount(() => { removeEventListener('resize', up); saveDraft(); removeEventListener('keydown', onKey); photo.value?.close() })
const TOOLS = [{ id: 'pen', icon: Pencil, name: '画笔 B' }, { id: 'erase', icon: Eraser, name: '橡皮 E' }, { id: 'fill', icon: PaintBucket, name: '填充 G' }, { id: 'pick', icon: Pipette, name: '取色 I' }] as const
</script>

<template>
  <div class="page fit-page">
    <header><div><h1 class="page-title">像素画板</h1><p class="page-lead">一格一格画，或者把照片变成红白机里的样子。</p></div>
      <label class="photo press"><ImageUp :size="18" />照片转像素<input type="file" accept="image/*" class="sr-only" @change="choose(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" /></label></header>
    <div class="cols">
      <canvas ref="canvas" class="paper" :class="tool" aria-label="像素画布" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @pointerleave="leave" />
      <section class="side">
        <div class="tools"><button v-for="t in TOOLS" :key="t.id" class="tool press" type="button" :aria-pressed="tool === t.id" :aria-label="t.name" :title="t.name" @click="tool = t.id"><component :is="t.icon" :size="20" /></button>
          <button class="tool press" type="button" :aria-pressed="mirror" aria-label="左右对称" title="左右对称" @click="mirror = !mirror"><FlipHorizontal2 :size="20" /></button>
          <button class="tool press" type="button" aria-label="撤销" title="撤销" :disabled="!canUndo" @click="undo"><Undo2 :size="20" /></button>
          <button class="tool press" type="button" aria-label="清空" title="清空" :disabled="isEmpty" @click="clear"><Trash2 :size="20" /></button></div>
        <div class="colors" role="radiogroup" aria-label="颜色"><button v-for="(c, i) in colors" :key="c" type="button" role="radio" data-silent :aria-checked="color === i" :aria-label="c" :style="{ background: c }" @click="color = i; if (tool === 'erase' || tool === 'pick') tool = 'pen'; play('tick')" /></div>
        <div class="set"><SegmentedControl :model-value="palette" small block label="调色板" :options="(Object.keys(PALETTES) as PaletteId[]).map((k) => ({ value: k, label: PALETTES[k].name }))" @update:model-value="setPalette($event)" />
          <SegmentedControl :model-value="size" small block label="画布大小" :options="SIZES.map((n) => ({ value: n as number, label: `${n} × ${n}` }))" @update:model-value="resize($event)" /></div>
        <div class="out"><UiButton variant="primary" :disabled="isEmpty" :loading="saving" @click="setAvatar"><UserRound v-if="!saving" :size="17" />设为头像</UiButton><UiButton :disabled="isEmpty" :loading="sticking" @click="stick"><StickyNote v-if="!sticking" :size="17" />贴进手账本</UiButton><UiButton class="wide-btn" :disabled="isEmpty" @click="download"><Download :size="17" />导出 PNG</UiButton></div>
        <p class="tip">空白格子导出后是透明的，画会自动保存在这台设备上。</p>
      </section>
    </div>
    <BaseDialog :open="photoOpen" title="照片转像素" @close="photoOpen = false">
      <div class="convert"><img v-if="preview" :src="preview" alt="转换预览" />
        <div class="set"><SegmentedControl v-model="photoSize" small block label="精细度" :options="SIZES.map((n) => ({ value: n as number, label: `${n} × ${n}` }))" /><SegmentedControl v-model="photoPalette" small block label="调色板" :options="(Object.keys(PALETTES) as PaletteId[]).map((k) => ({ value: k, label: PALETTES[k].name }))" /></div>
        <label><span>放大</span><input v-model.number="zoom" type="range" min="1" max="3" step="0.05" /></label>
        <label><span>对比度</span><input v-model.number="contrast" type="range" min="0.7" max="1.9" step="0.05" /></label>
        <UiSwitch v-model="dither" label="网点抖动" description="颜色少的时候过渡更自然" />
        <p class="tip">照片只在你的浏览器里处理，不会上传。</p></div>
      <template #footer><UiButton block variant="primary" @click="usePhoto">放到画板上</UiButton></template>
    </BaseDialog>
  </div>
</template>

<style scoped>
header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 26px; }
.photo { display: inline-flex; align-items: center; gap: 10px; min-height: 46px; padding: 0 22px; border-radius: var(--radius-ctl); background: var(--accent-solid); color: var(--on-accent); font-weight: 700; font-size: 14px; cursor: pointer; box-shadow: 0 2.5px 0 var(--accent-dark); }
.cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 330px); gap: 32px; align-items: start; }
.paper { justify-self: center; width: min(100%, 100dvh - 210px); min-width: min(100%, 300px); aspect-ratio: 1; border: 6px solid var(--wood); outline: 1.5px solid var(--ink); border-radius: 12px; box-shadow: 0 4px 0 1.5px var(--wood-dark), var(--shadow-float); image-rendering: pixelated; touch-action: none; cursor: crosshair; } .paper.pick { cursor: copy; } .paper.fill { cursor: cell; }
.side { display: grid; gap: 22px; }
.tools { display: grid; grid-template-columns: repeat(7, 1fr); gap: 9px; }
.tool { display: grid; place-items: center; min-height: 44px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); color: var(--text-h); box-shadow: 0 2.5px 0 var(--edge-3d); } .tool:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); } .tool[aria-pressed='true'] { background: var(--text-h); border-color: var(--text-h); color: var(--surface); } .tool:disabled { opacity: .4; }
.colors { display: grid; grid-template-columns: repeat(auto-fill, minmax(36px, 1fr)); gap: 9px; }
.colors button { aspect-ratio: 1; border: 1px solid #0003; border-radius: 10px; transition: transform .34s var(--ease-spring); } .colors [aria-checked='true'] { transform: scale(.82); outline: 3px solid var(--text-h); outline-offset: 3px; border-radius: 8px; }
.set { display: grid; gap: 12px; } .out { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .wide-btn { grid-column: 1 / -1; } .tip { font-size: 13px; }
.convert { display: grid; gap: 19px; } .convert img { justify-self: center; width: min(280px, 70vw); aspect-ratio: 1; border-radius: 18px; image-rendering: pixelated; background: var(--surface-3); }
.convert label { display: flex; align-items: center; gap: 14px; font-size: 15px; color: var(--text-h); } .convert label span { flex: 0 0 52px; } .convert input[type='range'] { flex: 1; accent-color: var(--accent); }
@media (max-width: 820px) { .cols { grid-template-columns: minmax(0, 1fr); gap: 16px; } .paper { width: min(100%, 58dvh); } .colors { grid-template-columns: repeat(13, minmax(0, 1fr)); gap: 5px; } }
@media (max-width: 480px) { .colors { grid-template-columns: repeat(9, minmax(0, 1fr)); } }
/* 手机一屏：画布吃掉剩下的高度，矮屏上也不小于 236px；颜色排成两行，按钮并成一行 */
@media (max-width: 767px) and (min-height: 600px) {
  /* 画布缩到底还放不下时页面跟着长高、能滚动，不让按钮钻到底栏下面 */
  .fit-page { height: auto; min-height: 100%; }
  header { flex: none; flex-wrap: nowrap; align-items: center; margin-bottom: 10px; } header > div { min-width: 0; } .photo { flex: none; gap: 7px; min-height: 42px; padding: 0 14px; font-size: 13px; }
  .cols, .side { display: flex; flex-direction: column; align-items: stretch; gap: 10px; } .cols { flex: 1; }
  .paper { align-self: center; width: clamp(236px, calc(100dvh - var(--nav-h) - var(--safe-t) - var(--tabbar-h) - var(--safe-b) - 328px), 100%); min-width: 0; }
  .tool { min-height: 40px; } .colors { grid-template-columns: repeat(13, minmax(0, 1fr)); gap: 5px; } .colors button { height: 29px; aspect-ratio: auto; border-radius: 8px; } .colors [aria-checked='true'] { outline-width: 2.5px; outline-offset: 2px; }
  .set { grid-template-columns: 1.25fr 1fr; gap: 8px; } .set :deep(button) { padding: 0 6px; }
  .out { grid-template-columns: repeat(3, 1fr); gap: 8px; } .out > * { min-height: 42px; padding-inline: 6px; font-size: 13px; } .out :deep(svg) { display: none; } .wide-btn { grid-column: auto; } .side > .tip { display: none; }
}
.fit-page { max-width: 68rem; margin-inline: auto; }
@media (orientation: landscape) and (max-height: 500px) {
  .fit-page { overflow: auto; }
  .page-lead { display: none; }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 49%); gap: 2vmin; }
  .paper { width: min(100%, 70dvh); min-width: 0; }
  .side { max-height: 71dvh; min-width: 0; overflow: auto; gap: 2vmin; }
  .tools { grid-template-columns: repeat(auto-fit, minmax(2.25rem, 1fr)); gap: 1vmin; }
  .colors { grid-template-columns: repeat(auto-fill, minmax(1.8rem, 1fr)); gap: 1vmin; }
}
@media (hover: hover) { .tool:hover { outline: 2px solid var(--accent); } }
label:has(> input[type='file']:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
label:has(> input[type='file']) { position: relative; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
