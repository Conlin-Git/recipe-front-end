import type { GameGuide } from '../core/registry'
import { INFO, type Kind } from './data'

const item = (kind: Kind, label = INFO[kind].name, text = INFO[kind].text) => ({ color: INFO[kind].tone, label, text })
export const guide: GameGuide = {
  goal: '别被炸飞，做最后一个还在场上的人。',
  flow: [
    { title: '先出牌', text: '想出几张都行，一张一张结算，也可以不出' },
    { title: '再摸一张', text: '摸牌就结束这个回合，摸到炸弹猫要有拆弹' },
    { title: '随时否决', text: '任何人出牌后有 3.5 秒，可以用否决取消它' },
  ],
  legend: { title: '认识这些牌', items: [
    item('bomb'), item('defuse'), item('attack'), item('skip'), item('favor'), item('shuffle'), item('future'), item('nope'),
    { color: INFO['cat-4'].tone, label: '五只点心猫', text: '单张没有效果，用来凑组合' },
    { label: '组合', text: '两张同名偷一张牌，三张同名点名要一种牌，五张各不相同从弃牌堆拿一张；什么牌都能凑' },
  ] },
  tour: [
    { title: '这是你的手牌', text: '点一下选中，再按下方的按钮打出。有同名的牌时，选中一张就能凑成两张或三张。' },
    { title: '摸牌就结束回合', text: '牌堆旁写着下一张是炸弹的概率。牌堆越薄越危险，边缘的红光也跳得越急。' },
    { title: '留意否决倒计时', text: '有人出牌时，这里会写清楚他做了什么、现在有没有效。3.5 秒内可以否决，也可以否决别人的否决。' },
  ],
}
