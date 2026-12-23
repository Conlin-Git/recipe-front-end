import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '用板块填满自己的领地，5 个阶段后分数最高的人获胜。',
  flow: [
    { title: '看两颗骰子', text: '每颗骰子做一个动作，花工人可以加减点数' },
    { title: '拿板块', text: '从同点数的仓库拿一块，放进暂存区' },
    { title: '放进领地', text: '颜色和点数都对得上，触发效果和得分' },
  ],
  legend: { title: '六类板块', items: [
    { color: '#a52f48', label: '城堡', text: '马上再做一个任意点数的动作' },
    { color: '#687584', label: '矿场', text: '每个阶段结束给 1 银' },
    { color: '#2a7fb0', label: '船', text: '搬走一个仓库的货物，下轮更早行动' },
    { color: '#6d9f37', label: '牧场', text: '按动物数得分，同种动物连着再计' },
    { color: '#c67a3d', label: '建筑', text: '八种即时效果' },
    { color: '#7d58ad', label: '修道院', text: '二十六种长期能力或终局分' },
  ] },
  tour: [
    { title: '先看你的两颗骰子', text: '选一颗骰子，能做的事都会亮起来。加减号可以预览花工人调整后的点数。' },
    { title: '点发光的板块拿走', text: '骰子几点，就从几号仓库拿。拿到的板块先放进下面的暂存区。' },
    { title: '再放回自己的领地', text: '选中暂存的板块，点亮起的格子放下。填满一整片同色区域会有大笔加分。' },
  ],
}
