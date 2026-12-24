/** 58 张牌的固定构成。牌的编号是 0–57，同一编号在任何设备上都是同一张牌。 */
export const KINDS = ['crab', 'boat', 'fish', 'swimmer', 'shark', 'shell', 'octopus', 'penguin', 'sailor', 'lighthouse', 'shoal', 'colony', 'captain', 'mermaid'] as const
export type Kind = (typeof KINDS)[number]
export const COLORS = ['navy', 'sky', 'black', 'yellow', 'green', 'purple', 'gray', 'peach', 'pink', 'orange', 'white'] as const
export type Color = (typeof COLORS)[number]
export type Group = 'pair' | 'set' | 'mult' | 'mermaid'

export const KIND_NAME: Record<Kind, string> = {
  crab: '螃蟹', boat: '船', fish: '鱼', swimmer: '泳者', shark: '鲨鱼', shell: '贝壳', octopus: '章鱼', penguin: '企鹅', sailor: '水手',
  lighthouse: '灯塔', shoal: '鱼群', colony: '企鹅群', captain: '船长', mermaid: '美人鱼',
}
export const COLOR_NAME: Record<Color, string> = { navy: '深蓝', sky: '浅蓝', black: '黑', yellow: '黄', green: '浅绿', purple: '紫', gray: '灰', peach: '浅橙', pink: '粉', orange: '橙', white: '白' }
export const GROUP_OF: Record<Kind, Group> = {
  crab: 'pair', boat: 'pair', fish: 'pair', swimmer: 'pair', shark: 'pair', shell: 'set', octopus: 'set', penguin: 'set', sailor: 'set',
  lighthouse: 'mult', shoal: 'mult', colony: 'mult', captain: 'mult', mermaid: 'mermaid',
}
export const GROUP_NAME: Record<Group, string> = { pair: '对子', set: '收集', mult: '倍数', mermaid: '美人鱼' }

/**
 * 种类 × 颜色：每一列对应 COLORS 的顺序，1 表示有这样一张。
 * 每格最多 1 张，所以同一种牌里不会有两张同色（美人鱼四张都是白色，单独列）。
 */
export const SPREAD: Record<Exclude<Kind, 'mermaid'>, number[]> = {
  //           深蓝 浅蓝 黑 黄 浅绿 紫 灰 浅橙 粉 橙
  crab:       [1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  boat:       [1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
  fish:       [1, 1, 1, 1, 1, 1, 1, 0, 0, 0],
  swimmer:    [1, 1, 1, 1, 1, 0, 0, 0, 0, 0],
  shark:      [1, 1, 1, 1, 1, 0, 0, 0, 0, 0],
  shell:      [1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
  octopus:    [1, 1, 1, 1, 0, 0, 1, 0, 0, 0],
  penguin:    [1, 1, 0, 0, 0, 0, 0, 1, 0, 0],
  sailor:     [1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
  lighthouse: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0],
  shoal:      [0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
  colony:     [0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  captain:    [0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
}
export const MERMAIDS = 4

export interface Card { kind: Kind; color: Color; k: number; c: number }
export const CARDS: readonly Card[] = KINDS.flatMap((kind, k): Card[] => {
  if (kind === 'mermaid') return Array.from({ length: MERMAIDS }, () => ({ kind, color: 'white' as const, k, c: COLORS.indexOf('white') }))
  return SPREAD[kind].flatMap((count, c) => Array.from({ length: count }, () => ({ kind, color: COLORS[c]!, k, c })))
})
export const TOTAL = CARDS.length
export const isCard = (id: unknown): id is number => Number.isInteger(id) && (id as number) >= 0 && (id as number) < TOTAL
export const kindOf = (id: number) => CARDS[id]!.kind
export const colorOf = (id: number) => CARDS[id]!.color
/** 「深蓝螃蟹」这样的完整叫法 */
export const nameOf = (id: number) => `${COLOR_NAME[colorOf(id)]}${KIND_NAME[kindOf(id)]}`
/** 种类在 KINDS 里的序号，计分时按序号数张数 */
export const K = Object.fromEntries(KINDS.map((kind, i) => [kind, i])) as Record<Kind, number>

/** 收集类：下标是张数 */
export const LADDER: Record<'shell' | 'octopus' | 'penguin' | 'sailor', number[]> = { shell: [0, 0, 2, 4, 6, 8, 10], octopus: [0, 0, 3, 6, 9, 12], penguin: [0, 1, 3, 5], sailor: [0, 0, 5] }
/** 倍数类：数哪一种、每张几分 */
export const FACTOR: Record<'lighthouse' | 'shoal' | 'colony' | 'captain', { of: Kind; each: number }> = {
  lighthouse: { of: 'boat', each: 1 }, shoal: { of: 'fish', each: 1 }, colony: { of: 'penguin', each: 2 }, captain: { of: 'sailor', each: 3 },
}
/** 量词：船论艘，鱼论条，其余论只、名、张 */
export const UNIT: Record<Kind, string> = {
  crab: '只', boat: '艘', fish: '条', swimmer: '名', shark: '条', shell: '枚', octopus: '只', penguin: '只', sailor: '名', lighthouse: '座', shoal: '群', colony: '群', captain: '名', mermaid: '张',
}

export type PairKind = 'crab' | 'boat' | 'fish' | 'hunt'
export const PAIR_NAME: Record<PairKind, string> = { crab: '螃蟹对', boat: '船对', fish: '鱼对', hunt: '泳者 + 鲨鱼' }
export const PAIR_EFFECT: Record<PairKind, string> = { crab: '翻看弃牌堆，挑 1 张拿走', boat: '马上再进行一个回合', fish: '摸牌堆顶 1 张', hunt: '从一名对手手里随机偷 1 张' }
/** 两张牌能不能凑成对子，凑成哪种 */
export function pairKind(a: number, b: number): PairKind | null {
  if (a === b) return null
  const x = kindOf(a), y = kindOf(b)
  if (x === y) return x === 'crab' || x === 'boat' || x === 'fish' ? x : null
  return (x === 'swimmer' && y === 'shark') || (x === 'shark' && y === 'swimmer') ? 'hunt' : null
}

/** 一张牌怎么用，给悬停说明和长按说明 */
export function noteOf(kind: Kind): string {
  switch (kind) {
    case 'crab': case 'boat': case 'fish': return `两张凑一对得 1 分。打出一对：${PAIR_EFFECT[kind]}`
    case 'swimmer': return `和一张鲨鱼凑一对得 1 分。打出一对：${PAIR_EFFECT.hunt}`
    case 'shark': return `和一张泳者凑一对得 1 分。打出一对：${PAIR_EFFECT.hunt}`
    case 'shell': case 'octopus': case 'penguin': case 'sailor': return `收集类：1 到 ${LADDER[kind].length - 1} 张依次得 ${LADDER[kind].slice(1).join('、')} 分`
    case 'lighthouse': case 'shoal': case 'colony': case 'captain': return `倍数类：自己每有 1 ${UNIT[FACTOR[kind].of]}${KIND_NAME[FACTOR[kind].of]}得 ${FACTOR[kind].each} 分`
    case 'mermaid': return '第一张按自己最多的颜色张数得分，第二张按第二多的颜色，依此类推；美人鱼算白色牌。集齐四张直接赢得整场'
  }
}
