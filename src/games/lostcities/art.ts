/** 牌面与探险线的拟物色。tone 牌头底色，ink 牌头字色，deep 用来描边和画图标 */
export const PALETTE = [
  { tone: '#dda126', ink: '#372502', deep: '#a8740c' },
  { tone: '#2470c2', ink: '#ffffff', deep: '#1d60ad' },
  { tone: '#2c8a4c', ink: '#ffffff', deep: '#23753f' },
  { tone: '#c63d2d', ink: '#ffffff', deep: '#b03323' },
  { tone: '#e4edf5', ink: '#22435c', deep: '#5d7f9b' },
] as const
export const paint = (color: number) => { const p = PALETTE[color]!; return { '--tone': p.tone, '--ink': p.ink, '--deep': p.deep } }

/** 两个十六进制颜色之间取一点，t 从 0 到 1 */
export function mix(from: string, to: string, t: number): string {
  const read = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16)
  return `#${[1, 3, 5].map((at) => Math.round(read(from, at) + (read(to, at) - read(from, at)) * t).toString(16).padStart(2, '0')).join('')}`
}
/** 正数带加号，负数用真正的减号 */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
