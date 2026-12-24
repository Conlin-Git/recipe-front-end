/**
 * 生成页面底层的纸纹小图 src/assets/grain.png：node scripts/make-grain.mjs
 *
 * 原来是一段 feTurbulence 滤镜，每次重绘都要现算噪点。它的观感只取决于四个通道的均值和起伏，
 * 这里量出来照着做：透明度、红、绿、蓝各取高低两档，每个点随机选一种，正好 16 色、每点 4 位。
 */
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

const SIZE = 96
/** 原滤镜量到的 [均值, 标准差]：颜色与透明度 */
const COLOR = [186, 21], ALPHA = [127.5, 30.4]
const level = ([mean, sd], up) => Math.round(mean + (up ? sd : -sd))

const palette = Buffer.alloc(48), alpha = Buffer.alloc(16)
for (let i = 0; i < 16; i++) {
  for (let k = 0; k < 3; k++) palette[i * 3 + k] = level(COLOR, i & (1 << k))
  alpha[i] = level(ALPHA, i & 8)
}
// 固定的随机种子，重跑出来是同一张
let seed = 20261224
const nibble = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed >>> 28 }
const rows = Buffer.concat(Array.from({ length: SIZE }, () => Buffer.from([0, ...Array.from({ length: SIZE / 2 }, () => (nibble() << 4) | nibble())])))

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]), head = Buffer.alloc(4), tail = Buffer.alloc(4)
  head.writeUInt32BE(data.length)
  tail.writeUInt32BE(crc32(body))
  return Buffer.concat([head, body, tail])
}
const header = Buffer.alloc(13)
header.writeUInt32BE(SIZE, 0)
header.writeUInt32BE(SIZE, 4)
header.set([4, 3], 8) // 每点 4 位，调色板
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('PLTE', palette), chunk('tRNS', alpha), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
writeFileSync(new URL('../src/assets/grain.png', import.meta.url), png)
console.log(`grain.png ${SIZE}×${SIZE}，${png.length} 字节`)
