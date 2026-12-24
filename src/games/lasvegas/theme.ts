/** 六座赌场的名字、招牌主色与各方骰子配色。名字和图案都是为这款游戏原创的。 */
export interface CasinoTheme { name: string; /** 招牌主色，用在分隔线和「可押」小牌 */ tone: string; sky: [string, string] }
export const CASINO_THEMES: readonly CasinoTheme[] = [
  { name: '沙漠驿站', tone: '#3f8a5f', sky: ['#fbeccb', '#f3c08c'] },
  { name: '樱桃转轮', tone: '#c43d3f', sky: ['#fdeadb', '#f5bfb4'] },
  { name: '锦鲤水榭', tone: '#3c8791', sky: ['#e3efe6', '#a3cdc6'] },
  { name: '流星客栈', tone: '#b87514', sky: ['#7d5a4c', '#efb478'] },
  { name: '月亮剧场', tone: '#8a5a7c', sky: ['#5c4150', '#c98a86'] },
  { name: '火箭大厅', tone: '#c2602f', sky: ['#c7ded6', '#f9e6c4'] },
]
export const casinoName = (face: number) => CASINO_THEMES[face - 1]?.name ?? `${face} 号赌场`

/** 骰子配色：fill 骰面，edge 棱边，pip 点；最后一套给中立的搅局骰 */
export interface DiceColor { name: string; fill: string; edge: string; pip: string }
const PLAYER_DICE: readonly DiceColor[] = [
  { name: '红', fill: '#d94a2b', edge: '#9c3018', pip: '#fffdf7' },
  { name: '蓝', fill: '#2d6699', edge: '#1c466c', pip: '#fffdf7' },
  { name: '绿', fill: '#3b8a5c', edge: '#1f5b39', pip: '#fffdf7' },
  { name: '黄', fill: '#e9b13c', edge: '#a4700f', pip: '#3b2806' },
  { name: '紫', fill: '#8f5583', edge: '#5f3556', pip: '#fffdf7' },
]
const NEUTRAL_DICE: DiceColor = { name: '白', fill: '#fbf5e6', edge: '#cdbfa5', pip: '#211b16' }
export const diceColor = (party: number, n: number): DiceColor => (party >= n ? NEUTRAL_DICE : PLAYER_DICE[party % PLAYER_DICE.length]!)
export const diceVars = (party: number, n: number) => { const c = diceColor(party, n); return { '--fill': c.fill, '--edge': c.edge, '--pip': c.pip } }

/** 招牌画的一笔，画布 480×200。默认墨线、不填色；粗枝条用同一条线先描粗墨线再描细彩线，叠出带描边的圆柱 */
export interface SignStroke { d: string; fill?: string; tone?: string; w?: number }
const INK = '#211b16'
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
const star = (x: number, y: number, r: number) => `M${x} ${y - r}L${x + r * 0.26} ${y - r * 0.26}L${x + r} ${y}L${x + r * 0.26} ${y + r * 0.26}L${x} ${y + r}L${x - r * 0.26} ${y + r * 0.26}L${x - r} ${y}L${x - r * 0.26} ${y - r * 0.26}Z`
const spark = (x: number, y: number, r: number, fill = '#f6d365'): SignStroke => ({ d: star(x, y, r), fill, w: 2.4 })
const stem = (d: string, tone: string, w: number): SignStroke[] => [{ d, w: w + 7 }, { d, tone, w }]
const wash = (d: string, fill: string): SignStroke => ({ d, fill, tone: 'none' })
export const SCENES: ReadonlyArray<readonly SignStroke[]> = [
  // 仙人掌与落日、公路驿站
  [
    { d: circle(352, 104, 44), fill: '#f6d365' },
    { d: 'M-10 152q90-44 196-16t196-10 110 8V210H-10Z', fill: '#e7bd7d' },
    { d: 'M52 150V98h84v52Z', fill: '#fbf1dc' }, { d: 'M42 98h104l-12-20H54Z', fill: '#d94a2b' }, { d: 'M84 150v-32h22v32', fill: '#8c6239' }, { d: 'M60 110h14v14H60ZM116 110h12v14h-12Z', fill: '#f6d365', w: 2.6 },
    ...stem('M242 176V66', '#4d9468', 36), ...stem('M216 132h-12a14 14 0 0 1-14-14V92M268 116h10a14 14 0 0 0 14-14V80', '#4d9468', 18), { d: 'M216 132h14M254 116h14', tone: '#4d9468', w: 17 },
    { d: 'M242 62V160M231 74v82M253 74v82', tone: '#2a5f40', w: 2.4 },
    { d: 'M242 50c-14-2-16-16-6-20 2-10 12-10 14 0 12 2 10 16-8 20Z', fill: '#e66487', w: 3 },
    { d: 'M-10 180q120-28 250-8t260-8V210H-10Z', fill: '#c98f4c' },
    spark(168, 46, 11, '#fffdf7'), spark(420, 44, 9, '#fffdf7'),
  ],
  // 樱桃与三格转轮
  [
    wash('M240 100 60-20H160ZM240 100 200-20h90ZM240 100 330-20h90ZM240 100 500 20v70ZM240 100-20 20v70ZM240 100 500 140v70ZM240 100-20 140v70Z', '#fffdf766'),
    { d: 'M344 116h22V74', w: 9 }, { d: 'M344 116h22V74', tone: '#c4821a', w: 3.4 }, { d: circle(366, 60, 13), fill: '#d94a2b' },
    { d: 'M150 34h180a18 18 0 0 1 18 18v96a14 14 0 0 1-14 14H146a14 14 0 0 1-14-14V52a18 18 0 0 1 18-18Z', fill: '#d94a2b' }, { d: 'M132 146h216v24H120v-12Z', fill: '#c4821a' },
    { d: 'M148 58h56v78h-56ZM212 58h56v78h-56ZM276 58h56v78h-56Z', fill: '#fffaf0' },
    { d: 'M160 78h30l-17 42M288 78h30l-17 42', tone: '#a63218', w: 8 },
    { d: 'M230 108c2-18 8-26 20-34M250 106c2-14 2-22 0-32', tone: '#2d7353', w: 3.4 }, { d: 'M250 74c8-8 14-7 18-1-7 6-13 6-18 1Z', fill: '#4d9468', w: 2.4 },
    { d: circle(228, 116, 10), fill: '#d94a2b', w: 2.8 }, { d: circle(250, 114, 10), fill: '#d94a2b', w: 2.8 },
    ...[160, 184, 208, 232, 256, 280, 304, 320].map((x): SignStroke => ({ d: circle(x, 46, 3.4), fill: '#f6d365', w: 1.6 })),
    spark(84, 86, 20), spark(414, 124, 15), spark(420, 50, 9, '#fffdf7'), spark(56, 136, 9, '#fffdf7'),
  ],
  // 两尾锦鲤绕水纹
  [
    { d: 'M-10 60q60-18 120 0t120 0 120 0 150 0V210H-10Z', fill: '#8fc3bf', tone: 'none' },
    { d: 'M20 62q22-10 44 0M150 50q22-10 44 0M300 48q22-10 44 0M410 66q22-10 44 0', tone: '#fffdf7', w: 3 },
    { d: 'M392 36a34 15 0 1 0 34 22l-32-6Z', fill: '#5f9f6a' }, { d: 'M50 44a26 12 0 1 0 26 16l-24-4Z', fill: '#5f9f6a', w: 3 }, { d: 'M414 40c-10-2-12-14-2-18 6-8 16-6 16 2 10 4 8 16-14 16Z', fill: '#f19ab1', w: 2.8 },
    { d: 'M126 106c24-36 80-38 110-4-30 34-86 36-110 4Z', fill: '#e8713c' }, { d: 'M128 106 92 82c6 18 6 30-2 46Z', fill: '#f0935a' }, { d: 'M170 78q22-22 44-2-22 0-44 2Z', fill: '#f0935a', w: 3 },
    wash('M158 86q18-10 30-2-4 16-26 14ZM196 110q14-6 18 4-10 10-22 4Z', '#fffaf0'), { d: 'M202 84c-7 12-7 28 0 40', w: 3 }, { d: circle(218, 96, 2.4), fill: INK, w: 2 },
    { d: 'M354 94c-24-36-80-38-110-4 30 34 86 36 110 4Z', fill: '#fffaf0' }, { d: 'M352 94 390 70c-6 18-6 30 2 46Z', fill: '#fbe3cf' }, { d: 'M310 66q-22-22-44-2 22 0 44 2Z', fill: '#fbe3cf', w: 3 },
    wash('M288 68q22-6 30 6-12 16-30 6ZM312 100q18-4 22 4-14 14-28 6ZM258 84q8-10 16-6 0 12-12 14Z', '#d94a2b'), { d: 'M278 72c7 12 7 28 0 40', w: 3 }, { d: circle(262, 84, 2.4), fill: INK, w: 2 },
    { d: 'M-10 158q30-16 60 0t60 0 60 0 60 0 60 0 60 0 60 0 60 0 30-8V210H-10Z', fill: '#5aa09f' }, { d: 'M60 184q20-10 40 0t40 0M260 180q20-10 40 0t40 0', tone: '#e3efe6', w: 3 },
    { d: circle(240, 44, 7), fill: '#fffdf7', w: 2.4 }, { d: circle(258, 32, 4), fill: '#fffdf7', w: 2 },
  ],
  // 流星与小客栈
  [
    { d: 'M282 88C206 94 134 122 62 172l12 10C150 134 220 116 296 112Z', fill: '#f9dc9a', tone: 'none' }, { d: 'M262 80C192 88 128 114 72 152M276 120c-46 10-92 28-134 54', tone: '#fffaf0', w: 4 },
    { d: 'M300 32l14 32 34 3-26 23 8 34-30-18-30 18 8-34-26-23 34-3Z', fill: '#f6d365', w: 4 }, { d: 'M290 70v8M310 70v8M293 88q7 6 14 0', w: 3 },
    { d: 'M-10 170q120-24 250-8t260-10V210H-10Z', fill: '#8c5a45' },
    { d: 'M350 172v-50h84v50Z', fill: '#fbf1dc' }, { d: 'M336 122 392 88l56 34Z', fill: '#b9452b' }, { d: 'M364 172v-28h20v28', fill: '#6b4e38' }, { d: 'M398 134h22v16h-22Z', fill: '#f6d365', w: 3 },
    spark(108, 48, 13), spark(410, 48, 11), spark(190, 34, 8, '#fffdf7'), spark(44, 96, 8, '#fffdf7'),
  ],
  // 月牙与舞台帷幕
  [
    { d: circle(240, 96, 74), fill: '#e9b59a66', tone: 'none' },
    { d: 'M262 34a54 54 0 1 0 30 92 44 44 0 1 1-30-92Z', fill: '#f6d365' }, { d: 'M222 84q-8 6-14 0M226 110q-8 8-18 2', w: 3 },
    { d: 'M-10 176q250-34 500 0V210H-10Z', fill: '#c98f4c' }, { d: 'M40 184q200-24 400 0', tone: '#8c6239', w: 3 },
    { d: 'M-10 22H156C150 86 108 130 44 176H-10Z', fill: '#c43d3f' }, { d: 'M490 22H324c6 64 48 108 112 154h54Z', fill: '#c43d3f' },
    { d: 'M20 26c0 56-10 98-24 130M62 26c-2 54-18 96-48 134M106 26c-6 48-28 86-66 122M460 26c0 56 10 98 24 130M418 26c2 54 18 96 48 134M374 26c6 48 28 86 66 122', tone: '#8f2422', w: 3.4 },
    { d: 'M-10 10h500v18q-20 16-41 0-21 16-42 0-21 16-42 0-21 16-42 0-21 16-42 0-21 16-42 0-21 16-42 0-21 16-42 0-21 16-42 0-21 16-42 0-21 16-42 0-21 16-41 0Z', fill: '#d94a2b' },
    spark(292, 78, 14, '#fffdf7'), spark(178, 60, 8, '#fffdf7'), spark(326, 128, 8),
  ],
  // 火箭与环形行星
  [
    { d: circle(388, 78, 26), fill: '#e9b13c' }, wash('M366 68q22 8 48-2l3 10q-26 10-53 2Z', '#c4821a'), { d: 'M360 88c-18 16 10 18 42 0s46-32 24-34', w: 8 }, { d: 'M360 88c-18 16 10 18 42 0s46-32 24-34', tone: '#fffaf0', w: 3 },
    { d: 'M224 130c0 20 8 28 16 48 8-20 16-28 16-48', fill: '#f6d365' }, { d: 'M232 130c0 12 4 18 8 28 4-10 8-16 8-28', fill: '#ef7e46', tone: 'none' },
    { d: 'M212 98l-28 34 4 18 28-16M268 98l28 34-4 18-28-16', fill: '#d94a2b' },
    { d: 'M240 20c30 24 38 62 28 112h-56c-10-50-2-88 28-112Z', fill: '#fffaf0' }, { d: 'M240 20c12 10 20 22 25 36h-50c5-14 13-26 25-36Z', fill: '#d94a2b' }, { d: 'M212 118h56', w: 3 },
    { d: circle(240, 84, 13), fill: '#8fc3c6' }, { d: 'M233 80q3-4 7-4', tone: '#fffdf7', w: 3 },
    { d: 'M-10 184q8-26 36-22 10-24 38-16 22-14 40 6 26-6 30 18 26-16 46 2 14-20 36-10 24-18 44 0 20-14 40 2 22-20 46-4 22-16 44 0 26-14 40 4 22-4 60 10V210H-10Z', fill: '#fbf1dc' },
    spark(96, 62, 17), spark(152, 104, 9, '#fffdf7'), spark(322, 40, 9, '#fffdf7'), spark(56, 108, 8, '#fffdf7'),
  ],
]
