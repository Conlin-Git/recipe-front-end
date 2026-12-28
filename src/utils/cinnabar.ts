/** 朱砂印：印框、印文、飞白都由一个种子画出来，同一枚印在哪儿重画都一样，换个种子就是另一枚手感。 */
import { SPRING_DAYS } from '../design-system/festival'
import { rngFrom } from '../games/core/rng'
import { isRecord, readBox, within, writeBox } from './localBox'

export interface Seal { text: string; seed: number; /** 印泥饱满度，按得越久越高 */ ink: number; /** 白文：红底留白字；朱文：红字红框 */ white: boolean }
export const INK_MIN = 0.45, CHARGE_MS = 900
export const inkOf = (held: number) => INK_MIN + (1 - INK_MIN) * Math.min(1, Math.max(0, held / CHARGE_MS))
/** 每枚印各歪各的，正负 4.5 度 */
export const tiltOf = (seed: number) => (rngFrom(seed ^ 0x51ed)() - 0.5) * 9
/** 印文只留 2–4 个字，空的用「方桌」 */
export function sealText(raw: string) { const t = [...raw.replace(/\s/g, '')].slice(0, 4); return t.length < 2 ? (t.length ? `${t[0]}印` : '方桌') : t.join('') }
/** 飞白：轻轻一按就有很多没印上的小孔 */
export const holesOf = (ink: number) => Math.round((1.12 - ink) * 420)

const RED = '#c8341c'
/** 从右往左、从上往下，和真的印章一样。坐标是 -1 到 1 */
const LAYOUT: Record<number, Array<[x: number, y: number, size: number, tall?: number]>> = {
  2: [[0, -0.46, 0.86], [0, 0.46, 0.86]],
  3: [[0.46, 0, 0.84, 1.8], [-0.46, -0.46, 0.84], [-0.46, 0.46, 0.84]],
  4: [[0.46, -0.46, 0.84], [0.46, 0.46, 0.84], [-0.46, -0.46, 0.84], [-0.46, 0.46, 0.84]],
}
/** 在自己的小画布上画好一枚，size 是边长。画不了时返回 null */
export function carveSeal(seal: Seal, size = 160): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas'), g = (canvas.width = canvas.height = size, canvas.getContext('2d'))
  if (!g) return null
  const random = rngFrom(seal.seed), k = size / 160, chars = [...sealText(seal.text)]
  g.translate(size / 2, size / 2)
  g.scale(k, k)
  g.fillStyle = g.strokeStyle = RED
  g.lineJoin = 'round'
  // 印边是手刻的，不会笔直
  const edge = (r: number, rough: number) => {
    g.beginPath()
    for (let i = 0; i <= 48; i++) {
      const t = (i / 48) * 4, side = Math.floor(t) % 4, u = (t % 1) * 2 - 1, n = r + (random() - 0.5) * rough, soft = 1 - Math.max(0, Math.abs(u) - 0.86) * 0.7
      const [x, y] = side === 0 ? [u * r, -n * soft] : side === 1 ? [n * soft, u * r] : side === 2 ? [-u * r, n * soft] : [-n * soft, -u * r]
      g.lineTo(x!, y!)
    }
    g.closePath()
  }
  if (seal.white) { edge(66, 3); g.fill() } else { g.lineWidth = 6.5; edge(64, 2.4); g.stroke(); g.lineWidth = 1.6; edge(55, 1.4); g.stroke() }
  const inner = seal.white ? 54 : 47
  g.save()
  if (seal.white) g.globalCompositeOperation = 'destination-out'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const [i, [x, y, scale, tall = 1]] of LAYOUT[chars.length]!.entries()) {
    g.save()
    g.translate(x * inner, y * inner)
    g.scale(1, tall)
    g.font = `900 ${inner * scale * 1.12}px "Songti SC", "STSong", "Noto Serif SC", serif`
    g.fillText(chars[i]!, 0, 1.5)
    g.restore()
  }
  g.restore()
  // 飞白和没蘸匀的一两块
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < holesOf(seal.ink); i++) {
    g.globalAlpha = 0.35 + random() * 0.65
    g.beginPath()
    g.ellipse((random() - 0.5) * 144, (random() - 0.5) * 144, 0.5 + random() * 1.9, 0.5 + random() * 1.3, random() * 3, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 3; i++) {
    const x = (random() - 0.5) * 120, y = (random() - 0.5) * 120, r = 16 + random() * 22, dry = g.createRadialGradient(x, y, 0, x, y, r)
    dry.addColorStop(0, `rgba(0,0,0,${((1 - seal.ink) * 0.75).toFixed(2)})`)
    dry.addColorStop(1, 'rgba(0,0,0,0)')
    g.globalAlpha = 1
    g.fillStyle = dry
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  return canvas
}
/** 把一枚印盖到别的画布上，中心在 (x, y) */
export function pressSeal(g: CanvasRenderingContext2D, seal: Seal, x: number, y: number, size: number) {
  const face = carveSeal(seal, Math.min(320, Math.round(size * 2)))
  if (!face) return
  g.save()
  g.translate(x, y)
  g.rotate((tiltOf(seal.seed) * Math.PI) / 180)
  g.globalAlpha = 0.72 + seal.ink * 0.26
  g.drawImage(face, -size / 2, -size / 2, size, size)
  g.restore()
}

// ---------------- 干支落款 ----------------
const STEMS = '甲乙丙丁戊己庚辛壬癸', BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const pair = (n: number) => STEMS[((n % 10) + 10) % 10]! + BRANCHES[((n % 12) + 12) % 12]!
/** 农历的哪一年。浏览器不认农历时按立春前后估，只差在正月那几天 */
function lunarYear(date: Date) {
  // 2027 年浏览器把初一算晚了一天：写明了初一的年份照写明的来
  const at = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, known = SPRING_DAYS.find((s) => s.first.slice(0, 4) === at.slice(0, 4))
  if (known) return date.getFullYear() - (at < known.first ? 1 : 0)
  try { const y = Number(new Intl.DateTimeFormat('en-u-ca-chinese', { year: 'numeric' }).formatToParts(date).find((p) => (p.type as string) === 'relatedYear')?.value); if (y) return y } catch { /* 走估算 */ }
  return date.getFullYear() - (date.getMonth() < 1 || (date.getMonth() === 1 && date.getDate() < 4) ? 1 : 0)
}
/** 「丙午年 庚子日」 */
export function ganzhi(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  // 1970-01-01 是辛巳日，排在第 17
  return `${pair(lunarYear(date) - 4)}年 ${pair(day + 17)}日`
}

// ---------------- 盖过的印 ----------------
export type Scene = 'volunteer' | 'checkin' | 'win' | 'bookplate'
export interface Stamped extends Seal { id: string; scene: Scene; /** 盖在哪一样东西上；藏书票没有 */ ref: string; day: string; at: number; /** 盖在什么上面，抽屉里看 */ on: string }
const KEY = 'fz_stamp_history', MAX = 24, FINALS = 12
export const stampHistory = (): Stamped[] => readBox(KEY, (v) => (Array.isArray(v) ? v : []).flatMap((o): Stamped[] => (isRecord(o) && typeof o.id === 'string' && typeof o.text === 'string' && typeof o.seed === 'number' && typeof o.scene === 'string'
  ? [{ id: o.id, text: sealText(o.text), seed: o.seed, ink: within(o.ink, INK_MIN, 1, 0.8), white: o.white === true, scene: o.scene as Scene, ref: String(o.ref ?? ''), day: String(o.day ?? ''), at: Number(o.at) || 0, on: String(o.on ?? '') }] : [])))
/** 同一样东西上重新盖，旧的那枚换掉 */
export function keepStamp(s: Stamped): boolean {
  const all = [s, ...stampHistory().filter((o) => o.id !== s.id && (!s.ref || o.ref !== s.ref || o.scene !== s.scene))]
  // 志愿表认的是「有没有这枚定稿印」：单独留名额，不能被后来打卡、赢局的印挤掉
  let finals = 0, rest = 0
  return writeBox(KEY, all.filter((o) => (o.scene === 'volunteer' ? ++finals <= FINALS : ++rest <= MAX)))
}
export const dropStamp = (id: string) => writeBox(KEY, stampHistory().filter((o) => o.id !== id))
export const stampOn = (scene: Scene, ref: string) => stampHistory().find((s) => s.scene === scene && s.ref === ref) ?? null
