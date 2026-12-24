/**
 * 五条探险线各是一种材质：沙漠黄铜、海底晴空、雨林抹茶、火山朱砂、雪山象牙。
 * tone 牌头底色，ink 牌头字色，deep 用来描边和画图标，weave 是铺在线道上的淡纹理。
 */
export const PALETTE = [
  { tone: '#e3ad42', ink: '#3a2706', deep: '#a16c14', weave: 'radial-gradient(circle, #a16c1440 0 .8px, transparent 1.1px) 0 0 / 7px 7px' },
  { tone: '#2d6699', ink: '#fffdf7', deep: '#265a89', weave: 'radial-gradient(circle at 50% 100%, transparent 9px, #265a8924 9.500px 10.500px, transparent 11px) 0 0 / 24px 14px, radial-gradient(circle at 50% 100%, transparent 9px, #265a8924 9.500px 10.500px, transparent 11px) 12px 7px / 24px 14px' },
  { tone: '#3a8259', ink: '#fffdf7', deep: '#2a6a46', weave: 'repeating-linear-gradient(62deg, transparent 0 8px, #2a6a4626 8px 9.500px)' },
  { tone: '#cf4a2c', ink: '#fffdf7', deep: '#ab3a1f', weave: 'repeating-linear-gradient(-28deg, transparent 0 10px, #ab3a1f26 10px 11.500px)' },
  { tone: '#f3ecde', ink: '#33454f', deep: '#6d838f', weave: 'radial-gradient(circle, #6d838f38 0 1.200px, transparent 1.500px) 0 0 / 11px 11px, radial-gradient(circle, #6d838f2b 0 .8px, transparent 1.100px) 5px 6px / 11px 11px' },
] as const
export const paint = (color: number) => { const p = PALETTE[color]!; return { '--tone': p.tone, '--tone-ink': p.ink, '--deep': p.deep, '--weave': p.weave } }

/** 两个十六进制颜色之间取一点，t 从 0 到 1 */
export function mix(from: string, to: string, t: number): string {
  const read = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16)
  return `#${[1, 3, 5].map((at) => Math.round(read(from, at) + (read(to, at) - read(from, at)) * t).toString(16).padStart(2, '0')).join('')}`
}
/** 正数带加号，负数用真正的减号 */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
