import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '先用硬币抢房产，再拿房产换支票。最后支票加剩余硬币最多的人获胜。',
  flow: [
    { title: '竞价买房', text: '轮流加价或弃权。弃权拿走最便宜的一套，只付出价的一半' },
    { title: '留到最后', text: '最后一个没弃权的人付全额，拿走最好的一套' },
    { title: '暗选卖房', text: '每轮同时出一套房产，编号越大，换到的支票越多' },
  ],
  legend: { title: '房产分五档，一共 30 套', items: [
    { color: '#7c736a', label: '将就', text: '1–6 号，从纸箱到拖挂小屋' },
    { color: '#3f7d58', label: '安身', text: '7–12 号' },
    { color: '#2c6ca3', label: '舒适', text: '13–18 号' },
    { color: '#7a4bb0', label: '豪华', text: '19–24 号' },
    { color: '#c08a1a', label: '传奇', text: '25–30 号，最好的是环月别墅' },
    { color: '#e5bb4e', label: '支票', text: '0、2、3……15 万，每种两张' },
  ] },
  tour: [
    { title: '本轮拍品', text: '从便宜到贵排好。下一个弃权的人拿最左边那套，留到最后的人拿最右边那套。' },
    { title: '你的硬币', text: '硬币数只有你自己看得到。弃权前会写明要付几枚、拿回几枚，没花完的硬币终局也算钱。' },
    { title: '其他玩家', text: '每个人当前出了多少、有没有弃权、手里有哪些房产，都公开摆在这里。' },
  ],
}
