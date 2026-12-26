/** 战利品架：每款游戏第一次赢，抽屉里多一件微缩纪念品。只记在这台设备上，各个账号分开放，没登录的单独一份。 */
import { toast } from '../composables/useToast'
import type { RoomKind } from '../games/catalog'
import { useAuthStore } from '../stores/auth'
import { userIdOf } from './jwt'
import { isRecord, readBox, writeBox } from './localBox'

/** 五十件的名字，样子在 components/table/trophyArt.ts */
export const TROPHIES: Record<RoomKind, string> = {
  tidebag: '扇贝吊坠',
  relay: '绝缘钳',
  lanterns: '荷花灯',
  werewolf: '银狼面具',
  guandan: '红心配牌',
  ridge: '雪峰营旗',
  tinfort: '发条战车',
  valley: '橡果屋',
  burrow: '冠军萝卜',
  nightfair: '招福摊车',
  jump: '小棋人', gomoku: '黑白子', tetris: 'T 形积木', nes: '红白小手柄', azul: '蓝釉花砖', machikoro: '街角面包店', splendor: '红宝石', uno: '四色万能牌',
  codenames: '特工礼帽', lasvegas: '红骰子', camelup: '小骆驼', nimmt: '牛头小印章', incan: '黄金面具', loveletter: '火漆情书', davinci: '黑白密码牌', kittens: '猫耳炸弹',
  seasalt: '小纸船', kingdomino: '小皇冠', forsale: '拍卖槌', rummikub: '笑脸牌', mahjong: '翡翠红中', doudizhu: '地主瓜皮帽', holdem: '一摞筹码', patchwork: '花纽扣', lostcities: '黄铜罗盘',
  xiangqi: '「帥」棋子', duel: '小金字塔', carcassonne: '蓝米宝', ticket: '小火车头', wingspan: '鸟蛋巢', monopoly: '绿房红旅馆', burgundy: '双塔城堡', catan: '小木屋',
  draw: '短铅笔', undercover: '放大镜', avalon: '石中剑', soup: '小海龟', watch: '爆米花桶', wheel: '小转盘', typing: 'A 键帽',
}
/** 哪天拿到的，毫秒。0 是有架子以前就赢过的，那天没有记 */
export type Shelf = Partial<Record<RoomKind, number>>

const KEY = 'fz_trophies'
/** 日期认得的最大毫秒数，再大就写不出哪天了 */
const LAST = 8.64e15
const load = () => readBox(KEY, (v): Record<string, Shelf> => Object.fromEntries(Object.entries(isRecord(v) ? v : {}).flatMap(([who, kept]) => (isRecord(kept)
  ? [[who, Object.fromEntries(Object.entries(kept).filter(([, at]) => typeof at === 'number' && at >= 0 && at <= LAST)) as Shelf]] : []))))
/** 换了账号就换一份，和没交的成绩一样按编号认人 */
const owner = () => String(userIdOf(useAuthStore().token) ?? 'guest')
const mine = (all: Record<string, Shelf>): Shelf => (Object.hasOwn(all, owner()) ? all[owner()]! : {})
export const trophies = (): Shelf => mine(load())

/** 结算弹窗出来以后再等这么久才说，不抢它的戏 */
const AFTER = 1700
/**
 * 赢下一局时叫一次；第一次赢这款才算。返回是不是新添的。
 * finale 是终局演出还要放多久：记是马上记，话等演完再说，不然演出还没揭晓就先说漏了谁赢。
 */
export function award(kind: RoomKind, finale = 900): boolean {
  const all = load(), kept = mine(all)
  if (kept[kind] !== undefined) return false
  // 存不下就不说：抽屉里并没有多一件，也免得每赢一局都说一遍
  if (!writeBox(KEY, { ...all, [owner()]: { ...kept, [kind]: Date.now() } })) return false
  setTimeout(() => toast.success(`抽屉里多了一件：${TROPHIES[kind]}`, { silent: true, duration: 3200 }), finale + AFTER)
  return true
}

/** 一个人玩、没有对手的两款，一局里够到这个数就算赢：跳一跳看分数，方块看消了几行 */
export const GOALS = { jump: 30, tetris: 40 } as const
export const reach = (kind: keyof typeof GOALS, n: number) => n >= GOALS[kind] && award(kind)

/** 有架子以前赢过的也算上，按个人战绩补齐。战绩里没有日子，记 0；已经有的照旧。存不下时这一次也照样摆出来 */
export function mergeWins(stats: Array<{ game: string; wins: number; best: number }>): Shelf {
  const all = load(), kept = mine(all)
  const missed = stats.filter((s) => Object.hasOwn(TROPHIES, s.game) && kept[s.game as RoomKind] === undefined && (s.wins > 0 || (s.game === 'jump' && s.best >= GOALS.jump)))
  if (!missed.length) return kept
  const next: Shelf = { ...Object.fromEntries(missed.map((s) => [s.game, 0])), ...kept }
  writeBox(KEY, { ...all, [owner()]: next })
  return next
}
