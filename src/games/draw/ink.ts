/** 笔迹：增量广播（约 30 次/秒），中点二次贝塞尔平滑。坐标归一化到 1000×750，任何屏幕上画面一致。 */
import type { RoomConnection } from '../core/connection'

export const W = 1000, H = 750
export const PAPER = '#ffffff'
/** 点序列为 [x0, y0, x1, y1, …] 整数，比对象数组小一半以上 */
export interface Stroke { id: number; color: string; size: number; points: number[] }
type Packet = { turn: number } & (
  | { k: 'start'; id: number; color: string; size: number; points: number[] }
  | { k: 'move'; id: number; points: number[] }
  | { k: 'undo' } | { k: 'clear' }
  /** 要一份完整笔迹。带 v 的是答「报数」：手里的对不上，请画手整份重发 */
  | { k: 'ask'; v?: number }
  /** 画手重连后报数：手里现在是什么样，漏收了的人对一下就知道 */
  | { k: 'have'; v: number; sum: string }
  | { k: 'sync'; first: boolean; last: boolean; strokes: Stroke[] })

const FLUSH_MS = 33
const COLOR = /^#[0-9a-f]{6}$/i
const validPoints = (p: unknown): p is number[] => Array.isArray(p) && p.length % 2 === 0 && p.length <= 4000 && p.every((n) => Number.isFinite(n))
/** 笔画粗细上限：发送端和接收端用同一个，超出的整笔会被丢弃 */
export const MAX_SIZE = 80
/** 橡皮比同档画笔粗一些 */
export const eraserSize = (size: number) => Math.min(MAX_SIZE, size * 1.6)
/** 发给全屋的一条最多带这么多个数，后端只放行 16KB；定向补发可以大一些。每笔的颜色、编号也占地方，折成 14 个数算 */
const PIECE = 1600, BATCH = 9000, HEAD = 14
const validStroke = (s: Stroke) => !!s && COLOR.test(s.color) && s.size > 0 && s.size <= MAX_SIZE && validPoints(s.points)

export class Ink {
  strokes: Stroke[] = []
  turn = -1
  private readonly ctx: CanvasRenderingContext2D
  private readonly canvas: HTMLCanvasElement
  private readonly conn: RoomConnection
  private readonly role: { drawing: () => boolean; drawerId: () => string | undefined }
  private readonly offs: Array<() => void>
  private current: Stroke | null = null
  private buffer: number[] = []
  private timer: ReturnType<typeof setTimeout> | undefined
  /** 正在等别人补发完整笔迹；syncing 是正在补发的那个人 */
  private wanting = false
  private syncing = ''
  /** 画手最近一次报数的编号；已经整份重发过就清零，好几个人都说对不上也只发一次 */
  private count = 0
  private scale = 1
  onChange: () => void = () => {}

  constructor(canvas: HTMLCanvasElement, conn: RoomConnection, role: Ink['role']) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.conn = conn
    this.role = role
    this.offs = [conn.onRelay('ink', (data, from) => this.receive(data as Packet, from)), conn.on('welcome', () => this.resume())]
  }
  /** 换画手：清空画布；中途加入或刷新时向其他人要一份完整笔迹。 */
  reset(turn: number, midway: boolean) {
    this.turn = turn
    this.strokes = []
    this.current = null
    this.buffer = []
    clearTimeout(this.timer)
    this.timer = undefined
    this.wanting = false
    this.redraw()
    if (midway) this.ask()
  }
  resize(width: number) {
    const ratio = Math.min(devicePixelRatio || 1, 2)
    this.canvas.width = Math.max(1, Math.round(width * ratio))
    this.canvas.height = Math.round(this.canvas.width * H / W)
    this.scale = this.canvas.width / W
    this.redraw()
  }

  // ---- 画手 ----
  start(x: number, y: number, color: string, size: number) {
    this.current = { id: Date.now(), color, size, points: [x, y] }
    this.strokes.push(this.current)
    this.paint(this.current, 0)
    this.send({ k: 'start', ...this.current, points: [x, y] })
    this.onChange()
  }
  move(x: number, y: number) {
    const s = this.current
    if (!s) return
    const n = s.points.length
    if (Math.abs(s.points[n - 2]! - x) + Math.abs(s.points[n - 1]! - y) < 3) return
    if (n >= 4000) { this.end(); this.start(x, y, s.color, s.size); return }
    s.points.push(x, y)
    this.paint(s, n)
    this.buffer.push(x, y)
    this.timer ??= setTimeout(() => this.flush(), FLUSH_MS)
  }
  end() { this.flush(); this.current = null }
  private flush() {
    clearTimeout(this.timer)
    this.timer = undefined
    if (!this.buffer.length || !this.current) return
    this.send({ k: 'move', id: this.current.id, points: this.buffer })
    this.buffer = []
  }
  undo() { if (!this.strokes.length) return; this.wanting = false; this.end(); this.strokes.pop(); this.redraw(); this.send({ k: 'undo' }); this.onChange() }
  clear() { if (!this.strokes.length) return; this.wanting = false; this.end(); this.strokes = []; this.redraw(); this.send({ k: 'clear' }); this.onChange() }

  // ---- 传输 ----
  private send(packet: Packet extends infer P ? P extends { turn: number } ? Omit<P, 'turn'> : never : never, to?: string) { this.conn.relay('ink', { ...packet, turn: this.turn }, to) }
  private ask() { if (this.turn < 0) return; this.wanting = true; this.send({ k: 'ask' }) }
  /** 画手刷新过页面：手里是空的，要等别人还给他 */
  private get blank() { return this.wanting && !this.strokes.length }
  private get sum() { return [this.strokes.length, this.strokes.reduce((n, s) => n + s.points.length, 0), this.strokes.at(-1)?.id ?? 0].join() }
  /**
   * 断线重连。画手手里的就是准的，断线时画的、撤销的、清空的别人都不知道，不能拿别人的旧笔迹盖回来：
   * 报个数，谁对不上谁来要，没画过新的就到此为止。其他人和刷新过的画手照旧去要一份。
   */
  private resume() { if (this.role.drawing() && !this.blank) this.report(); else this.ask() }
  private report() { if (this.turn < 0) return; this.flush(); this.count = Date.now(); this.send({ k: 'have', v: this.count, sum: this.sum }) }
  private receive(p: Packet, from: string) {
    if (!p || p.turn !== this.turn) return
    const mine = this.role.drawing(), pen = from === this.role.drawerId()
    if (p.k === 'ask') {
      // 观众要笔迹由画手回答；画手自己刷新后由其他人还给他
      if (!mine) { if (pen && this.strokes.length) this.reply(from); return }
      // 自己也在等：来的人手里也许就有，反过来问他。回一份空的会把他那份也清掉
      if (this.blank) this.send({ k: 'ask' }, from)
      else if (p.v === undefined) this.reply(from)
      else if (p.v === this.count) { this.count = 0; this.reply() }
      return
    }
    if (p.k === 'sync') {
      // 观众只认画手本人发来的；画手只在自己要过的时候才收别人还回来的
      if (!Array.isArray(p.strokes) || (mine ? !this.wanting : !pen)) return
      if (p.first) { this.strokes = []; this.current = null; this.buffer = []; this.syncing = from } else if (from !== this.syncing) return
      this.strokes.push(...p.strokes.filter(validStroke))
      // 收完才算结束：补发途中画手还在落笔，不能因为先收到一笔新的就丢掉整份补发
      if (p.last) this.wanting = false
      this.redraw()
      this.onChange()
      // 拿回来的这份就是以后大家看的，手里和它不一样的人再来要
      if (p.last && mine) this.report()
      return
    }
    if (!pen) return
    if (p.k === 'have') { if (p.sum !== this.sum) this.send({ k: 'ask', v: p.v }, from); return }
    if (p.k === 'start') { if (!validStroke(p)) return; const s = { id: p.id, color: p.color, size: p.size, points: p.points }; this.strokes.push(s); this.paint(s, 0) }
    else if (p.k === 'move') {
      const s = this.strokes.at(-1)
      if (!s || s.id !== p.id || !validPoints(p.points)) return
      const n = s.points.length
      s.points.push(...p.points)
      this.paint(s, n)
    } else if (p.k === 'undo') { this.strokes.pop(); this.redraw() } else if (p.k === 'clear') { this.strokes = []; this.redraw() }
    this.onChange()
  }
  /** 单条消息有大小上限，按点数分批。不写 to 就发给全屋：坐满人时逐个发会超过发送频率 */
  private reply(to?: string) {
    this.flush() // 先把还没广播的几个点发完，补发里已经包含它们，否则对方会重复收到
    let batch: Stroke[] = [], count = 0, first = true
    const flush = (last = false) => { this.send({ k: 'sync', first, last, strokes: batch }, to); first = false; batch = []; count = 0 }
    for (const s of this.strokes) {
      const head = to ? s.points : s.points.slice(0, PIECE), size = head.length + HEAD
      if (count && count + size > (to ? BATCH : PIECE + HEAD)) flush()
      batch.push({ ...s, points: head })
      count += size
      // 一笔太长，一条装不下：剩下的当成接着画
      for (let i = head.length; i < s.points.length; i += PIECE) { if (count) flush(); this.send({ k: 'move', id: s.id, points: s.points.slice(i, i + PIECE) }, to) }
    }
    flush(true)
  }

  // ---- 绘制 ----
  private redraw() {
    this.ctx.fillStyle = PAPER
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    for (const s of this.strokes) this.paint(s, 0)
  }
  /** 从第 from 个数开始补画，避免每个点都重绘整条线 */
  private paint(s: Stroke, from: number) {
    const { ctx, scale } = this, p = s.points
    ctx.strokeStyle = ctx.fillStyle = s.color
    ctx.lineWidth = s.size * scale
    ctx.lineCap = ctx.lineJoin = 'round'
    if (p.length === 2) { ctx.beginPath(); ctx.arc(p[0]! * scale, p[1]! * scale, (s.size * scale) / 2, 0, Math.PI * 2); ctx.fill(); return }
    ctx.beginPath()
    const at = (i: number) => [p[i]! * scale, p[i + 1]! * scale] as const
    const start = Math.max(0, from - 4)
    if (start === 0) ctx.moveTo(...at(0)); else { const [ax, ay] = at(start), [bx, by] = at(start + 2); ctx.moveTo((ax + bx) / 2, (ay + by) / 2) }
    for (let i = start + 2; i < p.length - 2; i += 2) { const [x, y] = at(i), [nx, ny] = at(i + 2); ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2) }
    ctx.lineTo(...at(p.length - 2))
    ctx.stroke()
  }
  /** 从已揭晓的本机笔迹恢复缩略图。微信快照是 Canvas，不能把它直接写入存储。 */
  picture(strokes: Stroke[]) {
    if (!Array.isArray(strokes) || !strokes.length || !strokes.every(validStroke)) return null
    const before = this.strokes
    try {
      this.strokes = strokes
      this.redraw()
      return this.image()
    } finally {
      this.strokes = before
      this.redraw()
    }
  }
  image() { return this.canvas.toDataURL('image/webp', 0.85) }
  dispose() { clearTimeout(this.timer); this.offs.forEach((off) => off()) }
}
