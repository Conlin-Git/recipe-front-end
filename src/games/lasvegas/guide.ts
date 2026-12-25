import type { GameGuide } from '../core/registry'
import { diceColor } from './theme'

export const guide: GameGuide = {
  goal: '四轮下来，口袋里现金最多的人获胜。',
  flow: [
    { title: '全部掷出', text: '手上剩下的骰子一起掷' },
    { title: '选一个点数', text: '这个点数的骰子必须全部押进同号赌场' },
    { title: '押完结算', text: '骰子多的先拿大钞，数量相同的一起出局' },
  ],
  legend: { title: '结算速查', items: [
    { color: '#d94a2b', label: '数量相同', text: '不管几方，全部抵消，一分钱都拿不到' },
    { color: '#3b8a5c', label: '剩下最多的', text: '拿走这座赌场面额最大的钞票，第二多的拿第二大，依此类推' },
    { color: diceColor(9, 1).fill, label: '白色搅局骰', text: '和自己的骰子一起掷、一起押；算作中立的一方，赢到的钞票直接弃掉' },
    { color: '#c4821a', label: '筹码', text: '开局 2 枚。花 1 枚可以这次不押，骰子留着；没用完的每枚算 1 万' },
    { color: '#f6c945', label: '镶金边的大骰子', text: '开了这条房规才有，每人 1 颗，比数量时顶 2 颗' },
  ] },
  tour: [
    { title: '先把骰子全掷出去', text: '掷出后按点数归成几堆，点其中一堆就能预览押下去的结果。' },
    { title: '六座赌场等你来押', text: '几点就押几号。钞票下面写着照现在的骰子数谁会拿走它，数量相同会标出「抵消」。' },
    { title: '看好每个人的骰子', text: '颜色对应赌场里的骰子，数字是手上还剩几颗。剩得多的人随时能追上来，或者专门来和你凑平。' },
  ],
}
