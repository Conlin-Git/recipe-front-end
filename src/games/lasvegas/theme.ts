/** 六座赌场的名字、霓虹主色与各方骰子配色。名字和图案都是为这款游戏原创的。 */
export interface CasinoTheme { name: string; neon: string; glow: string; sky: [string, string] }
export const CASINO_THEMES: readonly CasinoTheme[] = [
  { name: '沙漠驿站', neon: '#4ade80', glow: '#16a34a', sky: ['#0b2a24', '#071512'] },
  { name: '樱桃转轮', neon: '#fb7185', glow: '#e11d48', sky: ['#3a0f22', '#1a0710'] },
  { name: '锦鲤水榭', neon: '#22d3ee', glow: '#0891b2', sky: ['#0a2c3d', '#06141d'] },
  { name: '流星客栈', neon: '#fbbf24', glow: '#d97706', sky: ['#38240a', '#181005'] },
  { name: '月亮剧场', neon: '#c4a1ff', glow: '#7c3aed', sky: ['#251546', '#110a22'] },
  { name: '火箭大厅', neon: '#fb923c', glow: '#ea580c', sky: ['#3b1a0c', '#190b06'] },
]
export const casinoName = (face: number) => CASINO_THEMES[face - 1]?.name ?? `${face} 号赌场`

/** 骰子配色：fill 骰面，edge 棱边，pip 点；最后一套给中立的搅局骰 */
export interface DiceColor { name: string; fill: string; edge: string; pip: string }
const PLAYER_DICE: readonly DiceColor[] = [
  { name: '红', fill: '#e5484d', edge: '#a8282d', pip: '#ffffff' },
  { name: '蓝', fill: '#3b82f6', edge: '#1d55b8', pip: '#ffffff' },
  { name: '绿', fill: '#1f9d5b', edge: '#0f6638', pip: '#ffffff' },
  { name: '黄', fill: '#f2b90c', edge: '#b07c00', pip: '#3d2a00' },
  { name: '紫', fill: '#a855f7', edge: '#6f28b8', pip: '#ffffff' },
]
const NEUTRAL_DICE: DiceColor = { name: '白', fill: '#f4f5f7', edge: '#a9b0bd', pip: '#262b36' }
export const diceColor = (party: number, n: number): DiceColor => (party >= n ? NEUTRAL_DICE : PLAYER_DICE[party % PLAYER_DICE.length]!)
export const diceVars = (party: number, n: number) => { const c = diceColor(party, n); return { '--fill': c.fill, '--edge': c.edge, '--pip': c.pip } }

/** 霓虹招牌的线稿，画布 480×200。每条线叠四层描边画出灯管的光晕；tone 不写时用赌场主色 */
export interface NeonLine { d: string; tone?: string; w?: number }
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
const star = (x: number, y: number, r: number) => `M${x} ${y - r}L${x + r * 0.26} ${y - r * 0.26}L${x + r} ${y}L${x + r * 0.26} ${y + r * 0.26}L${x} ${y + r}L${x - r * 0.26} ${y + r * 0.26}L${x - r} ${y}L${x - r * 0.26} ${y - r * 0.26}Z`
export const NEON: ReadonlyArray<readonly NeonLine[]> = [
  // 仙人掌与落日、公路驿站
  [
    { d: 'M222 168V62a20 20 0 0 1 40 0V168M222 128h-22a16 16 0 0 1-16-16V92M262 112h20a16 16 0 0 0 16-16V74' },
    { d: 'M242 58V160M230 78v74M254 78v74', w: 2 },
    { d: 'M322 130a46 46 0 0 1 92 0M306 144h124M322 157h92', tone: '#fbbf24' },
    { d: 'M236 38l6-12 6 12 12 3-12 5-6 9-6-9-12-5Z', tone: '#fb7185' },
    { d: 'M36 168h412M58 168l26-46h54l20 46', tone: '#38bdf8' },
    { d: star(74, 54, 13), tone: '#fde68a' }, { d: star(396, 46, 10), tone: '#fde68a' },
  ],
  // 樱桃与三格转轮
  [
    { d: 'M150 52h180a14 14 0 0 1 14 14v72a14 14 0 0 1-14 14H150a14 14 0 0 1-14-14V66a14 14 0 0 1 14-14ZM206 52v100M274 52v100', tone: '#fbbf24' },
    { d: `${circle(228, 122, 13)}${circle(252, 118, 13)}M230 108c2-18 10-28 22-34M252 104c0-14 0-22 0-30`, tone: '#fb7185' },
    { d: 'M252 74c10-8 18-6 20 0-8 5-14 5-20 0Z', tone: '#4ade80', w: 4 },
    { d: 'M156 80h30l-18 48M294 80h30l-18 48', tone: '#fb7185' },
    { d: 'M344 118h18V74', tone: '#38bdf8' }, { d: circle(362, 62, 11), tone: '#fb7185' },
    { d: 'M166 170h148', tone: '#38bdf8' }, { d: star(84, 98, 20), tone: '#fde68a' }, { d: star(412, 118, 15), tone: '#fde68a' },
  ],
  // 两尾锦鲤绕水纹
  [
    { d: 'M126 104c24-34 78-36 108-4-30 32-84 34-108 4ZM126 104l-30-22c4 16 4 28-2 42Z', tone: '#fb923c' },
    { d: 'M172 82c8 12 8 28 0 42M194 82c6 10 6 26 0 38M168 78c10-14 26-16 36-10', tone: '#fde68a', w: 3 },
    { d: 'M354 92c-24-34-78-36-108-4 30 32 84 34 108 4ZM354 92l30-22c-4 16-4 28 2 42Z' },
    { d: 'M308 70c-8 12-8 28 0 42M286 70c-6 10-6 26 0 38', tone: '#e0f2fe', w: 3 },
    { d: `${circle(216, 96, 2)}${circle(264, 84, 2)}`, tone: '#ffffff', w: 4 },
    { d: 'M40 158c20-14 36-14 56 0s36 14 56 0 36-14 56 0 36 14 56 0 36-14 56 0 36 14 56 0 36-14 56 0', tone: '#38bdf8' },
    { d: 'M96 180c20-12 36-12 56 0s36 12 56 0 36-12 56 0 36 12 56 0 36-12 56 0', tone: '#0ea5e9', w: 3 },
    { d: `${circle(240, 42, 8)}${circle(262, 30, 5)}`, tone: '#a5f3fc', w: 3 },
  ],
  // 流星与汽车旅馆招牌
  [
    { d: 'M300 40l12 28 30 3-23 20 7 30-26-16-26 16 7-30-23-20 30-3Z' },
    { d: 'M262 84C196 92 128 118 66 160M256 66C196 70 140 88 88 116M276 118c-46 10-92 28-134 54', tone: '#fb7185' },
    { d: 'M352 170V118h78v52M340 118h102M368 170v-28h18v28M400 138h16v14h-16Z', tone: '#38bdf8' },
    { d: 'M44 172h402', tone: '#fb923c' },
    { d: star(110, 52, 14), tone: '#fde68a' }, { d: star(396, 62, 12), tone: '#fde68a' }, { d: star(190, 36, 8), tone: '#fde68a' },
  ],
  // 月牙与舞台帷幕
  [
    { d: 'M262 34a54 54 0 1 0 30 92 44 44 0 1 1-30-92Z' },
    { d: 'M52 26h376', tone: '#fb7185' },
    { d: 'M62 26c6 58-2 100-22 146M100 26c2 54-10 100-38 146M136 26c-6 46-22 78-52 106M418 26c-6 58 2 100 22 146M380 26c-2 54 10 100 38 146M344 26c6 46 22 78 52 106', tone: '#fb7185' },
    { d: 'M130 172c60-16 160-16 220 0', tone: '#fbbf24' },
    { d: star(286, 78, 14), tone: '#fde68a' }, { d: star(180, 112, 9), tone: '#fde68a' }, { d: star(326, 118, 8), tone: '#fde68a' },
  ],
  // 火箭与环形行星
  [
    { d: 'M240 26c26 22 34 56 26 96h-52c-8-40 0-74 26-96ZM214 104l-24 30 4 14 24-14M266 104l24 30-4 14-24-14' },
    { d: circle(240, 76, 11), tone: '#38bdf8' },
    { d: 'M226 132c0 18 8 24 14 44 6-20 14-26 14-44', tone: '#fbbf24' },
    { d: `${circle(386, 82, 24)}M352 96c-14 14 12 14 40 0s46-30 28-34`, tone: '#c4a1ff' },
    { d: 'M58 172c30-26 62-26 92 0M330 172c30-20 62-20 92 0', tone: '#fb7185' },
    { d: star(96, 66, 17), tone: '#fde68a' }, { d: star(152, 112, 9), tone: '#fde68a' }, { d: star(318, 40, 9), tone: '#fde68a' },
  ],
]
