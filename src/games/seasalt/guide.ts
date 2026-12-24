import type { GameGuide } from '../core/registry'
import { PAPER } from './art'

export const guide: GameGuide = {
  goal: '凑对子、收集海里的动物，累计分先过目标线的人获胜。',
  flow: [
    { title: '拿一张牌', text: '摸 2 张留 1 张，或者拿走弃牌堆顶的 1 张' },
    { title: '打出对子', text: '想打几对打几对，每对都有立刻生效的效果' },
    { title: '喊停或继续', text: '满 7 分可以喊「立刻停」或赌「最后机会」' },
  ],
  legend: { title: '牌怎么算分', items: [
    { color: PAPER.sky.base, label: '对子', text: '螃蟹、船、鱼两张一对，泳者配鲨鱼，每对 1 分，没打出来的也算' },
    { color: PAPER.yellow.base, label: '收集', text: '贝壳、章鱼、企鹅、水手，同种越多分越高' },
    { color: PAPER.orange.base, label: '倍数', text: '灯塔看船、鱼群看鱼、企鹅群看企鹅、船长看水手' },
    { color: PAPER.white.base, label: '美人鱼', text: '按自己最多的颜色张数得分，自己算白色；集齐四张直接获胜' },
    { color: PAPER.purple.base, label: '花色奖励', text: '自己最多的那种颜色有几张就是几分，只在最后机会时计' },
  ] },
  tour: [
    { title: '先拿牌', text: '中间是牌堆和两个弃牌堆。点牌堆摸 2 张留 1 张，或者直接点弃牌堆拿走顶上那张。' },
    { title: '看手牌和分数', text: '左侧色带写着种类和颜色。发亮的牌能凑成对子，上方会实时算出你现在的牌面分。' },
    { title: '打对子，再决定', text: '能打的对子会出现在这里，点一下就生效。满 7 分时，两个喊停的按钮也在这里出现。' },
  ],
}
