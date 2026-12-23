/**
 * 璀璨宝石 90 张发展卡与 10 位贵族。
 * 逐张核对自三份公开数据，内容完全一致：github.com/monk-time/splendor-fastest-win（cards.csv）、
 * github.com/seal256/splendor（assets/cards.csv）、github.com/cestpasphoto/alpha-zero-general（splendor/SplendorLogic.py）。
 */

/** 颜色下标：0 钻石白 1 蓝宝石 2 祖母绿 3 红宝石 4 缟玛瑙黑，5 固定是黄金 */
export const COLORS = ['W', 'U', 'G', 'R', 'K'] as const
export const GEM_NAMES = ['钻石', '蓝宝石', '祖母绿', '红宝石', '玛瑙', '黄金'] as const
export const GOLD = 5

export interface Card {
  id: string
  level: 1 | 2 | 3
  color: number
  points: number
  /** 按 COLORS 顺序的五色成本 */
  cost: number[]
}
export interface Noble { id: string; cost: number[] }

/** 每行：等级 + 颜色，随后每张「分数:白蓝绿红黑」 */
const TABLE = `
1W 0:00021 0:01111 0:01211 0:02002 0:02201 0:03000 0:31001 1:00400
1U 0:00003 0:00202 0:01310 0:10002 0:10111 0:10121 0:10220 1:00040
1G 0:00030 0:01022 0:02020 0:11011 0:11012 0:13100 0:21000 1:00004
1R 0:02100 0:10013 0:11101 0:20020 0:20102 0:21101 0:30000 1:40000
1K 0:00131 0:00210 0:00300 0:11110 0:12110 0:20200 0:22010 1:04000
2W 1:00322 1:23030 2:00050 2:00053 2:00142 3:60000
2U 1:02230 1:02303 2:05000 2:20014 2:53000 3:06000
2G 1:23002 1:30230 2:00500 2:05300 2:42001 3:00600
2R 1:03023 1:20023 2:00005 2:14200 2:30005 3:00060
2K 1:30302 1:32200 2:00530 2:01420 2:50000 3:00006
3W 3:03353 4:00007 4:30036 5:30007
3U 3:30335 4:63003 4:70000 5:73000
3G 3:53033 4:07000 4:36300 5:07300
3R 3:35303 4:00700 4:03630 5:00730
3K 3:33530 4:00070 4:00363 5:00073`

export const CARDS: Card[] = TABLE.trim().split('\n').flatMap((line) => {
  const [head, ...cells] = line.split(' ')
  return cells.map((cell, i) => {
    const [points, cost] = cell.split(':')
    return {
      id: `${head}${i}`,
      level: Number(head![0]) as Card['level'],
      color: COLORS.indexOf(head![1] as (typeof COLORS)[number]),
      points: Number(points),
      cost: [...cost!].map(Number),
    }
  })
})
const BY_ID = new Map(CARDS.map((c) => [c.id, c]))
export const cardOf = (id: string): Card => BY_ID.get(id)!

export const NOBLES: Noble[] = ['44000', '04400', '00440', '00044', '40004', '33300', '03330', '00333', '30033', '33003']
  .map((cost, i) => ({ id: `N${i}`, cost: [...cost].map(Number) }))
const NOBLE_BY_ID = new Map(NOBLES.map((n) => [n.id, n]))
export const nobleOf = (id: string): Noble => NOBLE_BY_ID.get(id)!
export const NOBLE_POINTS = 3
