/** 鸟卡、轮次目标、奖励卡与各档位。鸟种与翼展取自真实鸟类，数值、技能与文案均为原创。 */
export const FOODS = ['虫', '种子', '果', '鱼', '鼠'] as const
export const HABITATS = ['森林', '草原', '湿地'] as const
export const ACTIONS = ['获取食物', '下蛋', '抽鸟卡'] as const
/** 费用里的「任意」食物 */
export const ANY = -1
/** 骰子第六面：虫 / 种子二选一 */
export const EITHER = 5
export type Nest = 'bowl' | 'hole' | 'ground' | 'deck' | 'star'
export const NESTS: Record<Nest, string> = { bowl: '碗巢', hole: '洞巢', ground: '地面巢', deck: '平台巢', star: '星型巢' }

/** 垫卡之后的附赠 */
export type Then = 'draw' | 'egg' | 'bug'
export type Op =
  /** 从供应处拿固定食物 */
  | { do: 'gain'; foods: number[] }
  /** 从供应处几种食物里选一个 */
  | { do: 'pick'; from: number[] }
  /** 从骰塔拿骰子；only 限定食物；stash 拿到的直接存在鸟上 */
  | { do: 'die'; n: number; only: number[] | null; stash: boolean }
  /** 收走骰塔里某种食物的全部骰子 */
  | { do: 'sweep'; food: number }
  /** 在这只鸟上下蛋 */
  | { do: 'egg'; n: number }
  /** 选鸟下蛋，可限定巢型 */
  | { do: 'eggs'; n: number; nest: Nest | null }
  /** 某种巢型的每只鸟各下 1 蛋 */
  | { do: 'brood'; nest: Nest }
  /** deck：只从牌堆抽；否则明牌、牌堆任选 */
  | { do: 'draw'; n: number; deck: boolean }
  /** 从牌堆抽 n 张，再弃 1 张手牌 */
  | { do: 'sift'; n: number }
  /** 把手牌垫到这只鸟下面，每垫一张得一份附赠 */
  | { do: 'tuck'; n: number; then: Then }
  /** 把牌堆顶的牌垫下去；pay 是要付的食物 */
  | { do: 'flock'; n: number; pay: number | null }
  /** 把食物存在这只鸟上；pay 是要付的食物 */
  | { do: 'store'; food: number; n: number; pay: number | null }
  /** 另掷 n 颗骰子，每出现一个 food 就存 1 个 */
  | { do: 'cast'; food: number; n: number }
  /** 翻牌堆顶，翼展小于 span 就垫到这只鸟下面 */
  | { do: 'hunt'; span: number }
  /** 所有人各得一份，自己再多一份 */
  | { do: 'share'; what: 'food' | 'card'; food: number }
  /** 从自己任意一只鸟上弃 1 蛋换收益 */
  | { do: 'trade'; get: 'dice' | 'cards'; n: number }
  /** 再用一次同排另一只鸟的棕色技能 */
  | { do: 'echo' }
  /** 抽 2 张奖励卡留 1 张 */
  | { do: 'bonus' }
  /** 立刻再往这一排打出 1 只鸟 */
  | { do: 'again' }

export type Tint = 'white' | 'brown' | 'pink'
/** 粉色技能的触发时机：别人做了什么 */
export type When = 'forage' | 'lay' | 'draw' | 'play' | 'tuck'
export interface Bird { id: number; name: string; homes: number[]; cost: number[]; points: number; nest: Nest; eggs: number; span: number; tint: Tint; when: When | null; op: Op }

const [B, S, R, F, M] = [0, 1, 2, 3, 4]
const [W, G, L] = [0, 1, 2]
const T = (n: number, then: Then): Op => ({ do: 'tuck', n, then })
type Row = [name: string, homes: number[], cost: number[], points: number, nest: Nest, eggs: number, span: number, tint: Tint, op: Op, when?: When]
/* W 森林、G 草原、L 湿地；费用 B 虫、S 种子、R 果、F 鱼、M 鼠 */
const ROWS: Row[] = [
  ['白头鹎', [W], [R], 3, 'bowl', 4, 27, 'brown', { do: 'gain', foods: [R] }],
  ['灰喜鹊', [W], [R, ANY], 4, 'bowl', 5, 40, 'brown', { do: 'share', what: 'food', food: R }],
  ['红嘴蓝鹊', [W], [R, ANY], 5, 'bowl', 4, 47, 'white', { do: 'draw', n: 2, deck: false }],
  ['大斑啄木鸟', [W], [B], 3, 'hole', 4, 40, 'brown', { do: 'store', food: B, n: 1, pay: null }],
  ['星鸦', [W], [S], 4, 'bowl', 3, 55, 'brown', { do: 'store', food: S, n: 2, pay: S }],
  ['太平鸟', [W], [R, R], 4, 'bowl', 5, 34, 'white', { do: 'gain', foods: [R, R, R] }],
  ['寿带', [W], [B, R], 5, 'bowl', 4, 24, 'brown', { do: 'die', n: 1, only: null, stash: false }],
  ['黄腰柳莺', [W], [B], 3, 'bowl', 5, 15, 'white', { do: 'again' }],
  ['雕鸮', [W], [M, M, ANY], 7, 'ground', 3, 170, 'brown', { do: 'hunt', span: 100 }],
  ['苍鹰', [W], [M, ANY], 5, 'deck', 3, 110, 'brown', { do: 'hunt', span: 70 }],
  ['红腹锦鸡', [W], [S, B], 4, 'ground', 5, 70, 'white', { do: 'brood', nest: 'ground' }],
  ['大山雀', [W, G], [B], 1, 'hole', 5, 23, 'brown', { do: 'pick', from: [B, S] }],
  ['喜鹊', [W, G], [ANY, ANY], 4, 'deck', 4, 55, 'brown', { do: 'echo' }],
  ['乌鸫', [W, G], [B], 3, 'bowl', 4, 36, 'white', { do: 'sweep', food: B }],
  ['北红尾鸲', [W, G], [B], 3, 'hole', 5, 23, 'pink', { do: 'gain', foods: [B, R] }, 'play'],
  ['长耳鸮', [W, G], [M, ANY], 4, 'star', 4, 95, 'brown', { do: 'hunt', span: 75 }],
  ['渡鸦', [W, G], [ANY, ANY], 4, 'deck', 4, 130, 'brown', { do: 'trade', get: 'dice', n: 2 }],
  ['绿孔雀', [W, G], [S, R, B], 6, 'ground', 4, 150, 'white', { do: 'bonus' }],
  ['麻雀', [G], [S], 1, 'hole', 5, 21, 'brown', T(1, 'draw')],
  ['戴胜', [G], [B], 3, 'hole', 4, 46, 'brown', { do: 'eggs', n: 1, nest: 'hole' }],
  ['珠颈斑鸠', [G], [S], 3, 'deck', 3, 48, 'brown', { do: 'egg', n: 1 }],
  ['环颈雉', [G], [S, S], 4, 'ground', 6, 80, 'white', { do: 'eggs', n: 3, nest: null }],
  ['云雀', [G], [S], 2, 'ground', 4, 33, 'pink', { do: 'egg', n: 2 }, 'lay'],
  ['大鸨', [G], [S, B, ANY], 8, 'ground', 2, 210, 'white', { do: 'draw', n: 2, deck: true }],
  ['红隼', [G], [M], 3, 'star', 4, 75, 'brown', { do: 'hunt', span: 45 }],
  ['纵纹腹小鸮', [G], [M, B], 5, 'hole', 4, 56, 'brown', { do: 'cast', food: M, n: 4 }],
  ['金雕', [G], [M, M, ANY], 9, 'deck', 1, 210, 'white', { do: 'store', food: M, n: 2, pay: null }],
  ['蓝喉蜂虎', [G], [B, B], 4, 'hole', 5, 35, 'brown', T(1, 'egg')],
  ['家燕', [G, L], [B], 2, 'bowl', 5, 33, 'brown', T(1, 'bug')],
  ['牛背鹭', [G, L], [B], 3, 'deck', 4, 92, 'pink', { do: 'flock', n: 2, pay: null }, 'tuck'],
  ['普通楼燕', [W, G, L], [B, B], 4, 'hole', 3, 42, 'brown', { do: 'flock', n: 1, pay: null }],
  ['大杜鹃', [W, G, L], [B], 2, 'star', 2, 58, 'brown', { do: 'eggs', n: 1, nest: null }],
  ['黑鸢', [W, G, L], [ANY, ANY], 4, 'deck', 3, 150, 'brown', { do: 'die', n: 1, only: [F, M], stash: false }],
  ['夜鹭', [W, L], [F], 3, 'deck', 4, 108, 'pink', { do: 'gain', foods: [F, F] }, 'forage'],
  ['朱鹮', [W, L], [F, B], 4, 'deck', 3, 140, 'white', { do: 'bonus' }],
  ['鸳鸯', [W, L], [S, R], 4, 'hole', 6, 70, 'white', { do: 'again' }],
  ['普通翠鸟', [L], [F], 4, 'hole', 5, 25, 'brown', { do: 'die', n: 1, only: [F], stash: true }],
  ['苍鹭', [L], [F, F], 6, 'deck', 4, 185, 'brown', { do: 'cast', food: F, n: 5 }],
  ['白鹭', [L], [F], 4, 'deck', 4, 95, 'brown', { do: 'sift', n: 2 }],
  ['丹顶鹤', [L], [F, S, ANY], 9, 'ground', 2, 240, 'white', { do: 'gain', foods: [S] }],
  ['东方白鹳', [L], [F, F], 6, 'deck', 4, 215, 'white', { do: 'brood', nest: 'deck' }],
  ['绿头鸭', [G, L], [S, ANY], 3, 'ground', 6, 90, 'brown', { do: 'share', what: 'card', food: 0 }],
  ['大天鹅', [L], [S, S, ANY], 7, 'ground', 5, 225, 'brown', { do: 'flock', n: 2, pay: S }],
  ['小䴙䴘', [L], [F], 3, 'star', 4, 42, 'brown', { do: 'trade', get: 'cards', n: 2 }],
  ['黑水鸡', [L], [S], 3, 'ground', 6, 52, 'brown', { do: 'draw', n: 1, deck: true }],
  ['反嘴鹬', [L], [B, B], 5, 'ground', 4, 78, 'brown', { do: 'draw', n: 1, deck: false }],
  ['红嘴鸥', [L], [ANY], 4, 'star', 3, 105, 'pink', { do: 'draw', n: 1, deck: true }, 'draw'],
  ['震旦鸦雀', [L], [B], 2, 'bowl', 4, 20, 'brown', T(1, 'draw')],
]
export const BIRDS: Bird[] = ROWS.map(([name, homes, cost, points, nest, eggs, span, tint, op, when], i) => ({ id: i + 1, name, homes, cost, points, nest, eggs, span, tint, when: when ?? null, op }))
export const KINDS = BIRDS.length
/** 3–4 人局用两副：1–48 是第一副，49–96 是第二副，同一种鸟的编号相差 48 */
export const kindOf = (card: number) => ((card - 1) % KINDS) + 1
export const birdOf = (card: number): Bird => BIRDS[(card - 1) % KINDS]!

// ---------------- 档位 ----------------
export const ROUNDS = 4
export const COLS = 5
/** 每轮每人的行动次数 */
export const TURNS = [8, 7, 6, 5]
/** 放第 1–5 只鸟要付的蛋 */
export const EGG_COST = [0, 1, 1, 2, 2]
/** 按该排已有鸟数取档：食物、蛋、卡 */
export const TIERS = [[1, 1, 2, 2, 3], [2, 2, 3, 3, 4], [1, 1, 2, 2, 3]]
export const DICE = 5
export const TRAY = 3
export const HAND = 5
/** 轮次目标：各名次得分，后面的轮更高 */
export const GOAL_POINTS = [[4, 2, 1, 0], [5, 3, 1, 0], [6, 4, 2, 0], [8, 5, 2, 0]]

// ---------------- 轮次目标 ----------------
export type Goal =
  | { kind: 'nest'; nest: Nest } | { kind: 'birds'; row: number } | { kind: 'rowEggs'; row: number }
  | { kind: 'sets' } | { kind: 'store' } | { kind: 'line' } | { kind: 'small' } | { kind: 'large' } | { kind: 'full' }
export const GOALS: Array<{ name: string; text: string; goal: Goal }> = [
  ...(['bowl', 'hole', 'ground', 'deck'] as const).map((nest) => ({ name: `${NESTS[nest]}有蛋`, text: `${NESTS[nest]}里有蛋的鸟数（星型巢也算）`, goal: { kind: 'nest', nest } as Goal })),
  ...HABITATS.map((name, row) => ({ name: `${name}的鸟`, text: `${name}这一排的鸟数`, goal: { kind: 'birds', row } as Goal })),
  ...HABITATS.map((name, row) => ({ name: `${name}的蛋`, text: `${name}这一排所有鸟身上的蛋数`, goal: { kind: 'rowEggs', row } as Goal })),
  { name: '成套蛋', text: '三排各出一颗蛋算一套，数有几套', goal: { kind: 'sets' } },
  { name: '储粮垫卡', text: '所有鸟身上的储粮与垫卡总数', goal: { kind: 'store' } },
  { name: '最长一排', text: '鸟最多的那一排有几只', goal: { kind: 'line' } },
  { name: '小型鸟', text: '翼展不超过 40 厘米的鸟数', goal: { kind: 'small' } },
  { name: '大型鸟', text: '翼展至少 100 厘米的鸟数', goal: { kind: 'large' } },
  { name: '满窝', text: '蛋数达到容量上限的鸟数', goal: { kind: 'full' } },
]

// ---------------- 奖励卡 ----------------
export type Bonus =
  | { kind: 'span'; min: number; max: number } | { kind: 'nest'; nest: Nest } | { kind: 'full' } | { kind: 'least' } | { kind: 'stored' }
  | { kind: 'meal'; min: number } | { kind: 'homes' } | { kind: 'hand' } | { kind: 'line' } | { kind: 'fine'; min: number }
export const BONUSES: Array<{ name: string; text: string; each: number; bonus: Bonus }> = [
  { name: '掌心画册', text: '翼展不超过 40 厘米的鸟，每只 2 分', each: 2, bonus: { kind: 'span', min: 0, max: 40 } },
  { name: '长空剪影', text: '翼展至少 100 厘米的鸟，每只 2 分', each: 2, bonus: { kind: 'span', min: 100, max: 999 } },
  { name: '满窝计划', text: '蛋数达到容量上限的鸟，每只 2 分', each: 2, bonus: { kind: 'full' } },
  { name: '三地均衡', text: '数鸟最少的那一排，每只 3 分', each: 3, bonus: { kind: 'least' } },
  { name: '粮仓管家', text: '身上有储粮或垫卡的鸟，每只 3 分', each: 3, bonus: { kind: 'stored' } },
  { name: '大胃口名录', text: '费用是 3 个食物的鸟，每只 4 分', each: 4, bonus: { kind: 'meal', min: 3 } },
  { name: '杯碗收藏', text: '碗巢的鸟（含星型巢），每只 2 分', each: 2, bonus: { kind: 'nest', nest: 'bowl' } },
  { name: '树洞邻居', text: '洞巢的鸟（含星型巢），每只 2 分', each: 2, bonus: { kind: 'nest', nest: 'hole' } },
  { name: '草丛巡查', text: '地面巢的鸟（含星型巢），每只 2 分', each: 2, bonus: { kind: 'nest', nest: 'ground' } },
  { name: '高台测绘', text: '平台巢的鸟（含星型巢），每只 2 分', each: 2, bonus: { kind: 'nest', nest: 'deck' } },
  { name: '四处为家', text: '能住两种以上栖息地的鸟，每只 2 分', each: 2, bonus: { kind: 'homes' } },
  { name: '未完手稿', text: '终局时手里每留 1 张鸟卡得 1 分', each: 1, bonus: { kind: 'hand' } },
  { name: '一字长队', text: '至少有 4 只鸟的栖息地，每排 5 分', each: 5, bonus: { kind: 'line' } },
  { name: '明星名册', text: '卡面至少 5 分的鸟，每只 2 分', each: 2, bonus: { kind: 'fine', min: 5 } },
]
