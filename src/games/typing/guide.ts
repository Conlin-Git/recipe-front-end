import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '时间到时，正确字数更多的人获胜。',
  flow: [
    { title: '倒数三秒', text: '两个人看到同一段文字' },
    { title: '照着打', text: '打错可以退格，不改也能继续' },
    { title: '自动交卷', text: '时间到直接比成绩' },
  ],
  legend: { title: '怎么算速度', items: [
    { color: '#6366f1', label: '古诗词', text: '每分钟正确的字数' },
    { color: '#0891b2', label: '代码', text: '每 5 个字符算一个词，即 WPM' },
    { label: '准确率', text: '打错再改也会算一次错误，稳一点更划算' },
  ] },
  tour: [
    { title: '双方进度', text: '进度条和速度实时更新，上面是谁一目了然。' },
    { title: '在这里打字', text: '倒数结束直接开始打。紫色竖线是对手现在的位置。' },
    { title: '剩余时间', text: '最后 10 秒会变红，时间到自动交卷。' },
  ],
}
