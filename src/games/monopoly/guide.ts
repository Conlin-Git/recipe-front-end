import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '让其他人破产；到了回合上限，总资产最高的人获胜。',
  flow: [
    { title: '掷骰前进', text: '经过起点领 200 元' },
    { title: '买地或付租', text: '空地可以买，别人的地自动付租' },
    { title: '盖房加价', text: '集齐同色盖房，再结束回合' },
  ],
  legend: { title: '租金怎么涨', items: [
    { color: '#8a5f3f', label: '集齐同色', text: '空地租金翻倍，还能盖房' },
    { color: '#2d7353', label: '1–4 栋房', text: '一栋一栋均衡地盖，租金飞涨' },
    { color: '#d94a2b', label: '酒店', text: '第五级，租金最高' },
    { color: '#40362e', label: '车站', text: '持有越多越贵：25、50、100、200' },
    { color: '#a3917a', label: '公用事业', text: '按骰子点数的 4 倍或 10 倍收' },
  ] },
  tour: [
    { title: '从掷骰子开始', text: '轮到你时按钮出现在这里，买地、拍卖、出狱也都在这里选。' },
    { title: '点格子看地契', text: '点任意一块地，能看到租金表、抵押价，自己的地还能直接盖房。' },
    { title: '这里管理资产', text: '盖房、拆房、抵押都在这儿。点上面的头像可以看别人的家底。' },
  ],
}
