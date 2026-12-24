/** 一缕青烟：十六个竖着排的弹簧点，自己随热气慢慢摆，手扫过去就被带开，过几秒再聚拢。只管数和画。 */
export const NODES = 16
export interface Node { dx: number; vx: number }
export interface Hand { x: number; y: number; /** 横着的速度，像素每帧 */ vx: number }
/** 手离烟多近能带动它 */
export const NEAR = 55
const SPRING = 0.022, DAMPING = 0.93
export const plume = (): Node[] => Array.from({ length: NODES }, () => ({ dx: 0, vx: 0 }))

/** 每个点现在在哪儿：越往上摆得越开。x、y 以烟头为原点，y 向上为负 */
export const at = (node: Node, i: number, now: number, tall: number, breeze: number) => { const t = i / (NODES - 1); return { x: Math.sin(now * 0.0017 - t * 4.3) * (1 + t * (8 + breeze * 12)) + Math.sin(now * 0.0007 + t * 2) * t * 6 + node.dx, y: -t * tall } }

/** 走一步，step 是相对 60 帧的倍数。烟头粘在香上，不动 */
export function blow(nodes: Node[], hand: Hand | null, now: number, step: number, tall: number, breeze: number) {
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i]!
    if (hand && hand.vx) {
      const p = at(n, i, now, tall, breeze), d = Math.hypot(hand.x - p.x, hand.y - p.y)
      if (d < NEAR) n.vx += hand.vx * (1 - d / NEAR) * 0.3 * step
    }
    n.vx = (n.vx - n.dx * SPRING * step) * DAMPING ** step
    n.dx = Math.max(-60, Math.min(60, n.dx + n.vx * step))
  }
}
/** 两层：底下宽而柔，上面一根细丝，都越往上越淡 */
export function drawSmoke(g: CanvasRenderingContext2D, nodes: Node[], now: number, tall: number, breeze: number, dark: boolean, strength = 1) {
  const points = nodes.map((n, i) => at(n, i, now, tall, breeze)), color = dark ? '232,226,216' : '112,102,92'
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const [width, alpha, off] of [[9, dark ? 0.13 : 0.12, 0], [2.1, dark ? 0.44 : 0.4, 1.2]] as const) {
    const fade = g.createLinearGradient(0, 0, 0, -tall)
    fade.addColorStop(0, `rgba(${color},${alpha * strength})`)
    fade.addColorStop(0.65, `rgba(${color},${alpha * strength * 0.66})`)
    fade.addColorStop(1, `rgba(${color},0)`)
    g.strokeStyle = fade
    g.lineWidth = width
    g.beginPath()
    g.moveTo(points[0]!.x, points[0]!.y)
    for (let i = 1; i < points.length - 1; i++) { const p = points[i]!, q = points[i + 1]!; g.quadraticCurveTo(p.x + off, p.y, (p.x + q.x) / 2 + off, (p.y + q.y) / 2) }
    g.stroke()
  }
}
