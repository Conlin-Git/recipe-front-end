/**
 * 二维码编码：在这里另写一个解码器，按标准里的表把方阵一格一格读回来，不借用编码那边的任何中间结果；
 * 再对几组公开的已知向量（格式信息、版本信息、纠错码字、每个版本的容量）。
 */
import { describe, expect, it } from 'vitest'
import { correction, qrMatrix } from '../../src/utils/qr'

/** 标准附表：级别 M 每个版本的分块 [块数, 每块数据码字]…，以及每块纠错码字数、校正图案中心 */
const TABLE: Record<number, { ec: number; blocks: Array<[number, number]>; align: number[]; bytes: number }> = {
  1: { ec: 10, blocks: [[1, 16]], align: [], bytes: 14 },
  2: { ec: 16, blocks: [[1, 28]], align: [6, 18], bytes: 26 },
  3: { ec: 26, blocks: [[1, 44]], align: [6, 22], bytes: 42 },
  4: { ec: 18, blocks: [[2, 32]], align: [6, 26], bytes: 62 },
  5: { ec: 24, blocks: [[2, 43]], align: [6, 30], bytes: 84 },
  6: { ec: 16, blocks: [[4, 27]], align: [6, 34], bytes: 106 },
  7: { ec: 18, blocks: [[4, 31]], align: [6, 22, 38], bytes: 122 },
  8: { ec: 22, blocks: [[2, 38], [2, 39]], align: [6, 24, 42], bytes: 152 },
  9: { ec: 22, blocks: [[3, 36], [2, 37]], align: [6, 26, 46], bytes: 180 },
  10: { ec: 26, blocks: [[4, 43], [1, 44]], align: [6, 28, 50], bytes: 213 },
  14: { ec: 24, blocks: [[4, 40], [5, 41]], align: [6, 26, 46, 66], bytes: 362 },
  20: { ec: 26, blocks: [[3, 41], [13, 42]], align: [6, 34, 62, 90], bytes: 666 },
}
/** 级别 M、掩码 0–7 的格式信息，含校验位和固定异或，标准里直接给出的 15 位 */
const FORMATS = ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000']
/** 版本 7 起要写 18 位版本信息，标准附表里的值 */
const VERSION_INFO: Record<number, number> = { 7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3, 14: 0x0e60d, 20: 0x149a6 }
const MASKS: Array<(row: number, col: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
]

function decode(m: boolean[][]) {
  const size = m.length, version = (size - 17) / 4, spec = TABLE[version]!
  const at = (row: number, col: number) => (m[row]![col] ? '1' : '0')
  // 定位图案：三个角各一个 7×7，外面一圈白
  const FINDER = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111']
  for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]]) FINDER.forEach((line, r) => expect([...line].map((_, c) => at(r0! + r, c0! + c)).join('')).toBe(line))
  for (let i = 0; i < 8; i++) for (const [r, c] of [[7, i], [i, 7], [7, size - 1 - i], [i, size - 8], [size - 8, i], [size - 1 - i, 7]]) expect(at(r!, c!)).toBe('0')
  for (let i = 8; i < size - 8; i++) expect([at(6, i), at(i, 6)]).toEqual([String((i + 1) % 2), String((i + 1) % 2)])
  // 格式信息：高位在前，两份要一致
  const first = [0, 1, 2, 3, 4, 5, 7, 8].map((c) => at(8, c)).join('') + [7, 5, 4, 3, 2, 1, 0].map((r) => at(r, 8)).join('')
  const second = Array.from({ length: 7 }, (_, i) => at(size - 1 - i, 8)).join('') + Array.from({ length: 8 }, (_, i) => at(8, size - 8 + i)).join('')
  expect(second).toBe(first)
  expect(at(size - 8, 8)).toBe('1')
  const mask = FORMATS.indexOf(first)
  expect(mask, `认不出格式信息 ${first}`).toBeGreaterThanOrEqual(0)
  if (version >= 7) {
    const bits = Array.from({ length: 18 }, (_, i) => at(size - 11 + (i % 3), Math.floor(i / 3))).reverse().join('')
    expect(parseInt(bits, 2)).toBe(VERSION_INFO[version])
    expect(Array.from({ length: 18 }, (_, i) => at(Math.floor(i / 3), size - 11 + (i % 3))).reverse().join('')).toBe(bits)
  }
  const reserved = (r: number, c: number) => (r < 9 && c < 9) || (r < 9 && c >= size - 8) || (r >= size - 8 && c < 9) || r === 6 || c === 6
    || (version >= 7 && ((r < 6 && c >= size - 11) || (c < 6 && r >= size - 11)))
    || spec.align.some((a) => spec.align.some((b) => Math.abs(r - a) <= 2 && Math.abs(c - b) <= 2 && !((a === 6 && b === 6) || (a === 6 && b === size - 7) || (a === size - 7 && b === 6))))
  let bits = ''
  let up = true
  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c--
    for (let i = 0; i < size; i++) for (const col of [c, c - 1]) { const row = up ? size - 1 - i : i; if (!reserved(row, col)) bits += String(Number(at(row, col)) ^ Number(MASKS[mask]!(row, col))) }
    up = !up
  }
  const sizes = spec.blocks.flatMap(([n, k]) => Array<number>(n).fill(k)), total = sizes.reduce((a, b) => a + b + spec.ec, 0)
  expect(Math.floor(bits.length / 8)).toBe(total)
  const words = Array.from({ length: total }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2))
  const data = sizes.map(() => [] as number[]), checks = sizes.map(() => [] as number[])
  let p = 0
  for (let i = 0; i < Math.max(...sizes); i++) sizes.forEach((k, b) => { if (i < k) data[b]!.push(words[p++]!) })
  for (let i = 0; i < spec.ec; i++) sizes.forEach((_, b) => checks[b]!.push(words[p++]!))
  // 每一块代入生成多项式的根都得 0，说明纠错码字是对的
  const times = (a: number, b: number) => { let out = 0; for (; b; b >>= 1) { if (b & 1) out ^= a; a = a & 128 ? (a << 1) ^ 0x11d : a << 1 } return out }
  data.forEach((block, b) => { for (let i = 0, root = 1; i < spec.ec; i++, root = times(root, 2)) expect([...block, ...checks[b]!].reduce((sum, w) => times(sum, root) ^ w, 0)).toBe(0) })
  const stream = data.flat().map((w) => w.toString(2).padStart(8, '0')).join('')
  expect(stream.slice(0, 4)).toBe('0100')
  const head = version < 10 ? 8 : 16, length = parseInt(stream.slice(4, 4 + head), 2)
  const text = new TextDecoder().decode(Uint8Array.from({ length }, (_, i) => parseInt(stream.slice(4 + head + i * 8, 12 + head + i * 8), 2)))
  return { version, mask, text }
}

describe('二维码', () => {
  it.each([
    'https://fangzhuo.example.com/games/lasvegas?room=K7M9P2', 'https://table.example.cn/games/gomoku?room=ABCDEF', 'http://192.168.31.20:5173/games/xiangqi?room=ZZZZZZ',
    'https://a.cn/recipe/50321', '方桌 🪵 中文也能放', 'a', '',
  ])('读得回来：%s', (text) => { expect(decode(qrMatrix(text)).text).toBe(text) })

  it('每个版本刚好装满能读回来，多一个字节就换大一号', () => {
    for (const [version, { bytes }] of Object.entries(TABLE)) {
      const text = Array.from({ length: bytes }, (_, i) => String.fromCharCode(33 + ((i * 7 + Number(version)) % 90))).join('')
      const back = decode(qrMatrix(text))
      expect([back.version, back.text]).toEqual([Number(version), text])
      if (version !== '20') expect((qrMatrix(`${text}x`).length - 17) / 4).toBe(Number(version) + 1)
    }
    expect(() => qrMatrix('x'.repeat(667))).toThrow('内容太长')
  })
  it('不同内容会选到不同的掩码，每一种都读得回来', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 80; i++) { const text = `https://x.cn/games/uno?room=${(i * 7919).toString(36).toUpperCase().padStart(6, 'A')}`, back = decode(qrMatrix(text)); expect(back.text).toBe(text); seen.add(back.mask) }
    expect(seen.size).toBeGreaterThan(4)
  })
  it('纠错码字和公开的例子一致', () => {
    expect(correction([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23])
  })
})
