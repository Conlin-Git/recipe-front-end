import type { GameGuide } from '../core/registry'
import { PALETTE } from './art'
import { TERRAINS } from './rules'

export const guide: GameGuide = {
  goal: '五条探险线各算各的分，牌堆摸完时总分高的人获胜。开一条线先欠 20 分，数字加起来超过 20 才开始赚。',
  flow: [
    { title: '出一张', text: '放上自己同色的探险线，数字只能越放越大；或者弃到中间' },
    { title: '摸一张', text: '从牌堆摸，或拿某一堆弃牌最上面的一张，不能拿刚弃的' },
    { title: '看准时机', text: '牌堆摸走最后一张，这一局马上结束，手里没放的牌不算分' },
  ],
  legend: { title: '五种地貌与押注', items: [
    ...TERRAINS.map((t, c) => ({ color: PALETTE[c]!.tone, label: `${t.name}（${t.hue}）`, text: '数字 2–10 各 1 张，押注 3 张' })),
    { color: '#e9b13c', label: '押注', text: '只能放在数字前面，每张让这条线的得失多乘一倍' },
  ] },
  tour: [
    { title: '先出一张牌', text: '点一张手牌选中，能放的地方会亮起来。放不进探险线时，提示行会说明原因。' },
    { title: '五条线，上下对望', text: '下半边是你的线，上半边是对手的，中间是弃牌堆。每条线旁边写着现在净赚多少，红色是还欠着，绿色是赚了。' },
    { title: '再摸一张', text: '出完牌点牌堆摸一张，或拿亮起的弃牌。牌堆只剩 10 张时会变色提醒，摸完立刻结束。' },
  ],
}
