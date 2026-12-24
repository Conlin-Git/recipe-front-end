/**
 * 精简的二维码编码：只做字节模式、纠错级别 M（约 15% 污损仍能扫），版本 1–20 自动选最小的一档。
 * 邀请链接七八十个字节，用不着整套标准，也就不为它引入依赖。算法按 ISO/IEC 18004。
 */

/** 级别 M 下每个版本的分块：每块多少个纠错码字、一共几块 */
const EC_LENGTH = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26]
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16]
const MAX_VERSION = 20

/** 除去定位、时序、校正、格式信息之后，这个版本一共能放多少个码字 */
function capacity(version: number): number {
  const align = version > 1 ? Math.floor(version / 7) + 2 : 0
  let bits = (16 * version + 128) * version + 64
  if (align) bits -= (25 * align - 10) * align - 55
  if (version >= 7) bits -= 36
  return Math.floor(bits / 8)
}
const dataCapacity = (version: number) => capacity(version) - EC_LENGTH[version - 1]! * BLOCKS[version - 1]!
const alignments = (version: number) => {
  if (version === 1) return []
  const n = Math.floor(version / 7) + 2, step = Math.ceil((version * 4 + 4) / (n * 2 - 2)) * 2
  return [6, ...Array.from({ length: n - 1 }, (_, i) => version * 4 + 10 - (n - 2 - i) * step)]
}

// ---------------- 里德–所罗门纠错，GF(256) 模 0x11d ----------------

const EXP: number[] = [], LOG: number[] = []
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 0x11d : x << 1 }
const multiply = (a: number, b: number) => (a && b ? EXP[(LOG[a]! + LOG[b]!) % 255]! : 0)
/** 一块数据的纠错码字 */
export function correction(data: number[], length: number): number[] {
  // 生成多项式 (x-1)(x-α)…，省略最高次项的 1
  let generator = [1]
  for (let i = 0; i < length; i++) generator = [...generator, 0].map((v, k) => v ^ (k ? multiply(generator[k - 1]!, EXP[i]!) : 0))
  const rest = Array<number>(length).fill(0)
  for (const byte of data) {
    const factor = byte ^ rest.shift()!
    rest.push(0)
    for (let k = 0; k < length; k++) rest[k]! ^= multiply(generator[k + 1]!, factor)
  }
  return rest
}

/** 数据码字：模式、长度、正文、补位，再分块加纠错、按列交错 */
function codewords(bytes: Uint8Array, version: number): number[] {
  const bits: number[] = []
  const put = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1) }
  const room = dataCapacity(version) * 8
  put(0b0100, 4)
  put(bytes.length, version < 10 ? 8 : 16)
  bytes.forEach((b) => put(b, 8))
  put(0, Math.min(4, room - bits.length))
  put(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < room; pad ^= 0xec ^ 0x11) put(pad, 8)
  const data = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((sum, b) => sum * 2 + b, 0))

  // 除不尽时，靠后的几块各多一个数据码字
  const blocks = BLOCKS[version - 1]!, short = Math.floor(data.length / blocks), long = data.length % blocks
  const parts: number[][] = []
  for (let i = 0, at = 0; i < blocks; i++) { const size = short + (i >= blocks - long ? 1 : 0); parts.push(data.slice(at, at + size)); at += size }
  const checks = parts.map((p) => correction(p, EC_LENGTH[version - 1]!))
  const weave = (rows: number[][]) => Array.from({ length: Math.max(...rows.map((r) => r.length)) }, (_, i) => rows.flatMap((r) => (i < r.length ? [r[i]!] : []))).flat()
  return [...weave(parts), ...weave(checks)]
}

// ---------------- 画到方阵上 ----------------

const MASKS: Array<(x: number, y: number) => boolean> = [
  (x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]
/** 在 value 后面接上 BCH 校验位 */
function bch(value: number, polynomial: number, length: number): number {
  let rest = value
  for (let i = 0; i < length; i++) rest = (rest << 1) ^ ((rest >>> (length - 1)) * polynomial)
  return (value << length) | rest
}

/** 扣分越低越好扫：连成一串、2×2 色块、像定位图案的条纹、黑白悬殊都要扣 */
function penalty(grid: boolean[][]): number {
  const size = grid.length
  let score = 0, dark = 0
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]!))]
  for (const line of lines) {
    for (let i = 0, run = 1; i < size; i++, run++) if (line[i] !== line[i + 1]) { if (run >= 5) score += run - 2; run = 0 }
    const text = line.map((v) => (v ? 1 : 0)).join('')
    for (const pattern of ['10111010000', '00001011101']) for (let i = text.indexOf(pattern); i !== -1; i = text.indexOf(pattern, i + 1)) score += 40
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = grid[y]![x]!
    if (v) dark++
    if (x && y && v === grid[y]![x - 1] && v === grid[y - 1]![x] && v === grid[y - 1]![x - 1]) score += 3
  }
  return score + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10
}

/** 编成黑白方阵，true 是黑格；不含四周的留白，画的时候至少空出 4 格 */
export function qrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text)
  let version = 1
  while (version <= MAX_VERSION && 4 + (version < 10 ? 8 : 16) + bytes.length * 8 > dataCapacity(version) * 8) version++
  if (version > MAX_VERSION) throw new Error('内容太长，放不进二维码')

  const size = version * 4 + 17
  const grid = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  /** 固定图案占用的格子：不放数据，也不参与掩码 */
  const fixed = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const set = (x: number, y: number, dark: boolean) => { if (x >= 0 && y >= 0 && x < size && y < size) { grid[y]![x] = dark; fixed[y]![x] = true } }

  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const ring = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, ring !== 2 && ring !== 4) }
  const centers = alignments(version), end = centers.length - 1
  centers.forEach((cy, i) => centers.forEach((cx, j) => {
    // 三个角上已经是定位图案
    if ((i === 0 && j === 0) || (i === 0 && j === end) || (i === end && j === 0)) return
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }))
  if (version >= 7) {
    const info = bch(version, 0x1f25, 12)
    for (let i = 0; i < 18; i++) { const dark = ((info >>> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, dark); set(b, a, dark) }
  }
  /** 格式信息写两份：纠错级别 M 的编号是 0，剩下就是掩码编号 */
  const format = (mask: number) => {
    const info = bch(mask, 0x537, 10) ^ 0x5412, bit = (i: number) => ((info >>> i) & 1) === 1
    for (let i = 0; i < 15; i++) {
      set(8, i < 6 ? i : i < 8 ? i + 1 : size - 15 + i, bit(i))
      set(i < 8 ? size - 1 - i : i < 9 ? 7 : 14 - i, 8, bit(i))
    }
    set(8, size - 8, true)
  }
  format(0)

  // 从右下角起两列一组蛇形往上填，竖着的时序线那一列跳过
  const stream = codewords(bytes, version)
  let at = 0
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--
    for (let k = 0; k < size; k++) for (const x of [right, right - 1]) {
      const y = up ? size - 1 - k : k
      if (fixed[y]![x]) continue
      grid[y]![x] = ((stream[at >>> 3] ?? 0) >>> (7 - (at & 7)) & 1) === 1
      at++
    }
  }

  const flip = (mask: number) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y]![x] && MASKS[mask]!(x, y)) grid[y]![x] = !grid[y]![x] }
  let best = 0, least = Infinity
  for (let mask = 0; mask < 8; mask++) {
    flip(mask)
    format(mask)
    const score = penalty(grid)
    if (score < least) { least = score; best = mask }
    flip(mask)
  }
  flip(best)
  format(best)
  return grid
}
