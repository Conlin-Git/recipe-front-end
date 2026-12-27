import { extensionFields } from '../core/extensions'
import type { GameModule, Summary } from '../core/registry'
import { engine } from './engine'
import { explain } from './explain'
import { guide } from './guide'
import { CHIP_VALUE, chipsOf, type LvState } from './rules'
import { aiDelay, SETTLE_LIMIT } from './timing'

/** 四轮各自的进账加上剩余筹码，就是总现金；同额时比的钞票张数另列一行作参考 */
const summarize = (s: LvState): Summary => ({
  breakdown: [
    ...s.income.map((values, i) => ({ label: `第 ${i + 1} 轮（万）`, values: [...values] })),
    ...(s.chips?.length ? [{ label: '剩余筹码（万）', values: s.wallets.map((_, i) => chipsOf(s, i) * CHIP_VALUE) }] : []),
    { label: '钞票张数', values: s.wallets.map((w) => w.length), plain: true },
  ],
})

export default {
  engine,
  view: () => import('./View.vue'),
  hotseat: true,
  landscape: true,
  options: [
    { key: 'secretCash', label: '暗置现金', hint: '默认公开记账。开启后仍可看当轮派彩，累计账本只给本人，终局一起公布', type: 'switch' },
    { key: 'neutral', label: '中立搅局骰', hint: '2–4 人时生效：每人多领几颗白骰子一起掷一起押，它赢到的钱直接弃掉', type: 'switch' },
    { key: 'chips', label: '筹码跳过', hint: '每人 2 枚筹码，花 1 枚可以这次不押；没用完的每枚算 1 万。关掉就是有骰子必须押', type: 'switch' },
    { key: 'big', label: '大骰子', hint: '每人 8 颗里有 1 颗大的，押下去比数量时顶 2 颗，数剩余骰子时还是 1 颗', type: 'switch' },
    ...extensionFields('lasvegas'),
  ],
  explain,
  hint: true,
  undo: true,
  guide,
  aiDelay,
  outro: SETTLE_LIMIT + 1300,
  summarize,
  rules: [
    { title: '目标', items: ['一共四轮，把骰子押进六座赌场抢钞票。四轮结束后现金最多的人获胜。', '现金相同时比谁的钞票张数多，仍然相同就并列获胜。方桌默认公开记账，暗置现金时仅本人查看累计收入，终局公布。'] },
    { title: '开局', items: ['每人 8 颗自己颜色的骰子。钞票共 54 张，面额从 1 万到 9 万，洗成一堆。', '每轮开始给六座赌场逐张翻钞票，翻到总额不少于 5 万为止，按面额从大到小排好。'] },
    { title: '一个回合', items: ['掷出手上剩下的全部骰子。', '从掷出的点数里选一个，把这个点数的骰子全部押到同号赌场，不能只押一部分。不想押可以花筹码跳过。', '骰子押完的人不再行动，其他人继续，直到所有人都押完。'] },
    { title: '结算', items: ['逐座赌场比较各方的骰子数。数量相同的各方全部抵消出局，不管是两方还是三方，也不管数量多少。', '剩下的按数量从多到少，依次拿走面额最大、第二大的钞票，直到钞票或人数用完。', '没人拿的钞票放回牌堆底。'] },
    { title: '中立搅局骰（房规）', items: ['默认开启，2 到 4 人时生效：两人局每人每轮多领 4 颗白骰子，三四人局每人 2 颗，五人局不用。', '白骰子和自己的骰子一起掷。选中的点数里如果有白骰子，也要一起押下。', '所有白骰子合起来算中立的一方，同样参与比较和抵消。中立方赢到的钞票直接弃掉，不再回到游戏里。'] },
    { title: '筹码跳过（皇家版规则）', items: ['默认开启。每人开局 2 枚筹码，整局只有这些，终局时剩下的每枚算 1 万现金。', '轮到自己时，掷骰前后都可以花 1 枚跳过这次：不押任何骰子，手上的骰子一颗不少，轮到下一位。', '手上筹码用完、只剩自己还有骰子，或者其他人刚刚都跳过一圈时，必须押下。'] },
    { title: '大骰子（房规）', items: ['默认关。开了以后，每人 8 颗骰子里有 1 颗镶金边的大骰子，和其他骰子一起掷。', '选中的点数里有大骰子，就必须跟着一起押下去。', '比谁的骰子多、看是不是同数抵消时，大骰子按 2 颗算；数手上还剩几颗时，仍然只算 1 颗。', '白色搅局骰没有大的。花筹码跳过时，大骰子照样留在手上。'] },
    { title: '小队先领', items: ['每轮随机选一台或两台标「少先」。零颗不排，同数仍抵消，剩余各方从少到多领钞。大骰子算两颗，搅局骰拿到的钱仍弃掉。'] },
    { title: '换票夜', items: ['第 2、4 轮，从普通台里选头钞最大和最小的两台，同额时选台号靠前的。若头钞全相同则本轮不换。', '全桌第 3 次押下后，两台互换头钞并重新按面额降序排列，不补钞。跳过不计数，即使最后一次押注也先换票再结算。'] },
    { title: '借一步', items: ['须开启筹码。每人整局一次，先选掷出的目标点数，再从相邻点数借一颗自己的普通骰，花 1 枚筹码随目标整组押下。1 和 6 不相邻，不能挪大骰和白骰。', '再点来源可取消预览。筹码仅在押下时扣除，这次不能再跳过。'] },
    { title: '轮次', items: ['第一轮的起始玩家随机决定，之后每轮顺延给下一位。', '每轮开始时所有人收回全部骰子。'] },
    { title: '小技巧', items: ['先押一两颗试探，留着骰子等别人摊牌，后出手的人更容易凑平或反超。', '钱少的赌场放一颗也可能捡漏：前面的人互相抵消，剩下的那颗就能拿走最大的一张。', '自己拿不到时，凑成平手让领先的人也拿不到，同样划算。'] },
  ],
} satisfies GameModule
