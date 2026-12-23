import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '把砖铺上墙、连成横行和竖列，有人铺满一整横行后结束，分高者胜。',
  flow: [
    { title: '拿砖', text: '从一个工厂或中央，拿走一种颜色的全部砖' },
    { title: '放进一行', text: '放进左边的样式行；放不下的掉到地板扣分' },
    { title: '轮末上墙', text: '填满的行移一块到右边墙上，连得越长分越高' },
  ],
  legend: { title: '怎么算分', items: [
    { color: '#2b6cb0', label: '上墙', text: '按横向加纵向的连续长度得分，孤零零一块得 1 分' },
    { color: '#1f7a50', label: '横行 +2', text: '整行铺满五块' },
    { color: '#d97706', label: '竖列 +7', text: '整列铺满五块' },
    { color: '#7a50a8', label: '同色 +10', text: '一种颜色铺满五块' },
    { color: '#b3261e', label: '地板扣分', text: '依次扣 1、1、2、2、2、3、3' },
  ] },
  tour: [
    { title: '先从工厂拿砖', text: '点一种颜色，会一次拿走这个工厂里同色的全部砖，剩下的推到中央。' },
    { title: '再放进亮起的行', text: '点亮起的行放下。中间的数字是会掉到地板的块数，越少越好。' },
    { title: '填满就能得分', text: '一轮结束时，填满的行会上墙计分。你的总分在这里。' },
  ],
}
