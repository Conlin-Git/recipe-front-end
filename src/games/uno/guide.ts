import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '最先把手里的牌出完。',
  flow: [
    { title: '出一张', text: '和顶牌同颜色或同牌面就能出' },
    { title: '没牌就摸', text: '点牌堆摸一张，能出可以马上出' },
    { title: '剩一张喊 UNO', text: '忘了喊被抓到要罚摸 2 张' },
  ],
  legend: { title: '功能牌', items: [
    { color: '#d94a2b', label: '跳过', text: '下一位停一回合' },
    { color: '#dd9f2c', label: '反转', text: '改变出牌方向，两人时等于跳过' },
    { color: '#3b8a5c', label: '+2', text: '下一位摸 2 张并停一回合' },
    { color: '#2d6699', label: '变色', text: '随时能出，指定接下来的颜色' },
    { color: '#362d26', label: '变色 +4', text: '指定颜色，下一位摸 4 张' },
  ] },
  tour: [
    { title: '这是你的手牌', text: '抬起来的牌现在能出。手机上先点一下选中，再点一下打出。' },
    { title: '没牌可出就摸', text: '点牌堆摸一张。被 +2、+4 点名时，也在这里认罚。' },
    { title: '快出完时喊 UNO', text: '剩两张时先点亮 UNO 再出牌；别人忘了喊，这里会出现「抓」。' },
  ],
}
