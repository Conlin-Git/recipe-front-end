import type { OptionField } from '../core/types'

// 下拉列表和裁判共用合法取值。翻鬼的结果在发牌时产生，不能从房主参数传入。
export const values = {
  region: { sichuan: '四川麻将', guangdong: '广东麻将' },
  mode: { battle: '血战到底', flow: '血流成河', single: '一家胡即止' },
  style: { chicken: '鸡平胡', push: '推倒胡', short: '广东 100 张' },
  ghost: { none: '无鬼', red: '红中赖子', flip: '翻鬼' },
  direction: { random: '随机换', right: '给下家', across: '给对家', left: '给上家' },
  multiplier: { 1: '1 倍', 2: '2 倍', 3: '3 倍', 5: '5 倍', 10: '10 倍' },
  cap: { 3: '3 番', 4: '4 番', 5: '5 番', 6: '6 番', 8: '8 番' },
  horses: { 0: '不买马', 1: '1 匹', 2: '2 匹', 4: '4 匹', 6: '6 匹', 8: '8 匹' },
  gdScoring: { fan: '叠加计番', best: '取最高倍' },
  exposed: { 2: '2 底', 3: '3 底' },
  chicken: { yes: '可以胡', self: '只许自摸', no: '至少一番' },
  receive: { auto: '按玩法', all: '允许接炮', self: '只许自摸', clean: '无鬼可接炮' },
  selfBonus: { auto: '按玩法', base: '加一底', fan: '加一番', none: '不加' },
  flower: { all: '算自摸', one: '算点炮', cover: '点杠包三家' },
  pass: { off: '不限制', turn: '过一轮', higher: '只胡更大' },
}
export const defaults = {
  region: 'sichuan', mode: 'battle', exchange: true, direction: 'random', ding: true,
  dragon: true, wind: true, transfer: true, refund: true, pigs: true, checkReady: true,
  roots: true, gold: true, ends: true, middle: false,
  style: 'chicken', ghost: 'none', hardWin: true, fly: false, four: true, chow: true,
  chicken: 'yes', seven: true, orphans: true, honor: true, gdKong: true, emptyKong: true,
  horses: 0, reserve: false, gdScoring: 'fan', dealerDouble: false, liability: false, robCover: false, exposed: 2,
  receive: 'auto', multiple: true, rob: true, selfBonus: 'auto', flower: 'all',
  pass: 'turn', concealed: false, heaven: true, sea: true, multiplier: 1, cap: 4,
}
export type RoomOptions = typeof defaults & { extVersion?: number; xWallLight?: number; xCrossSuit?: boolean }
export type Options = RoomOptions & { jokerTile: number }
export function normalize(raw: Partial<Options>): Options {
  const o: Options = { ...defaults, jokerTile: -1 }
  for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
    const value = raw[key]
    if (typeof value !== typeof defaults[key]) continue
    if (typeof value === 'boolean' || Object.hasOwnProperty.call(values[key as keyof typeof values], String(value))) {
      Object.assign(o, { [key]: value })
    }
  }
  if (o.region === 'guangdong' && o.ghost === 'red') o.jokerTile = 31
  if (raw.extVersion === 1) {
    if (!o.sea && (raw.xWallLight === 8 || raw.xWallLight === 12)) o.xWallLight = raw.xWallLight
    if (o.region === 'sichuan' && o.mode === 'flow' && raw.xCrossSuit === true) o.xCrossSuit = true
    if (o.xWallLight || o.xCrossSuit) o.extVersion = 1
  }
  return o
}
export const tableName = (o: Options) => o.region === 'sichuan'
  ? values.mode[o.mode as keyof typeof values.mode] : values.style[o.style as keyof typeof values.style]
export const flow = (o: Options) => o.region === 'sichuan' && o.mode === 'flow'
export const push = (o: Options) => o.region === 'guangdong' && o.style !== 'chicken'
export const selfRule = (o: Options) => o.selfBonus !== 'auto' ? o.selfBonus : o.region === 'sichuan' ? 'base' : 'fan'
export const joker = (o: Options, t: number) => t >= 0 && t === o.jokerTile

function field(key: keyof typeof defaults, label: string, when?: OptionField['when'], hint?: string): OptionField {
  const common = { key, label, hint, when }
  if (typeof defaults[key] === 'boolean') return { ...common, type: 'switch' }
  const choices = Object.entries(values[key as keyof typeof values]).map(([id, name]) => ({
    value: typeof defaults[key] === 'number' ? Number(id) : id, label: name,
  }))
  return { ...common, type: 'select', choices }
}
const sc = { region: 'sichuan' }, gd = { region: 'guangdong' }
const wild = { ...gd, ghost: ['red', 'flip'] }
export const options: OptionField[] = [
  field('region', '地区玩法'),
  field('mode', '川麻打法', sc),
  field('style', '广东打法', gd, '100 张去万，推倒胡不吃牌'),
  field('ghost', '赖子玩法', gd, '鬼牌可以代任意一张'),
  field('multiplier', '积分倍数'), field('cap', '番数封顶'),
  field('exchange', '换三张', sc, '开局暗换三张同花色的牌'),
  field('direction', '换牌方向', { ...sc, exchange: true }),
  field('ding', '开局定缺', sc, '关闭后，自选打缺一门再胡'),
  field('dragon', '龙七对', sc, '七对中每有四张相同加一番'),
  field('wind', '刮风下雨', sc, '明杠、补杠和暗杠即时计分'),
  field('transfer', '呼叫转移', { ...sc, wind: true }, '杠后点炮转出刚收的杠分'),
  field('refund', '流局退税', { ...sc, wind: true }, '未听牌者退回杠分'),
  field('pigs', '查花猪', sc), field('checkReady', '查大叫', sc),
  field('roots', '数根', sc, '每四张相同加一番，七对另算'),
  field('gold', '金钩钓', sc), field('ends', '带幺九、将对和将七对', sc),
  field('middle', '中张（断幺九）', sc),
  field('hardWin', '无鬼加倍', wild), field('fly', '飞鬼加倍', wild, '自己每打出一张鬼牌加一番'),
  field('four', '四鬼即胡', wild),
  field('horses', '买马', gd, '从庄家起数，中马多收一份'),
  field('reserve', '预留马牌', { ...gd, horses: ['1', '2', '4', '6', '8'] }, '在牌尾预留，摸到马牌前流局'),
  field('gdScoring', '广东计分', gd, '取最高倍时只算最大牌型，再计自摸等加成'),
  field('chow', '允许吃上家', { ...gd, style: 'chicken' }),
  field('chicken', '鸡胡', gd), field('seven', '七小对、豪华七对', gd),
  field('orphans', '十三幺', { ...gd, style: ['chicken', 'push'] }),
  field('honor', '门风、圈风和三元刻', { ...gd, gdScoring: 'fan' }), field('dealerDouble', '庄家加倍', gd),
  field('liability', '十二张落地包自摸', gd),
  field('robCover', '抢杠包三家', { ...gd, rob: true }, '被抢杠者向每位胡家付三份'),
  field('gdKong', '杠牌计分', gd), field('emptyKong', '黄庄黄杠', { ...gd, gdKong: true }),
  field('exposed', '明杠点杠者付', { ...gd, gdKong: true }),
  field('receive', '接炮条件', undefined, '默认推倒胡和 100 张只自摸，抢杠另算'),
  field('selfBonus', '自摸加分', undefined, '默认川麻加底，广东加番'),
  field('flower', '点杠开花'), field('multiple', '一炮多响'),
  field('rob', '抢杠胡', undefined, '只抢补杠'), field('pass', '过手胡'),
  field('concealed', '门清加番'), field('heaven', '天胡、地胡'), field('sea', '海底捞月、海底炮'),
]
