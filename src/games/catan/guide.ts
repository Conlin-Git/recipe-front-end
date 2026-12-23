import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '在自己的回合里先达到目标分数（默认 10 分）。',
  flow: [
    { title: '掷骰产资源', text: '点数对应的地块，给旁边的村庄发资源' },
    { title: '交易', text: '和银行换，或向大家报价' },
    { title: '建造', text: '修路、建村、升城、买发展卡' },
  ],
  legend: { title: '建造速查', items: [
    { label: '路', chips: [{ color: '#c05a33', text: '砖' }, { color: '#7a5230', text: '木' }] },
    { label: '村庄 1 分', chips: [{ color: '#c05a33', text: '砖' }, { color: '#7a5230', text: '木' }, { color: '#7fa94a', text: '羊' }, { color: '#d79a1c', text: '麦' }] },
    { label: '城市 2 分', chips: [{ color: '#d79a1c', text: '麦' }, { color: '#d79a1c', text: '麦' }, { color: '#6b7787', text: '矿' }, { color: '#6b7787', text: '矿' }, { color: '#6b7787', text: '矿' }] },
    { label: '发展卡', chips: [{ color: '#7fa94a', text: '羊' }, { color: '#d79a1c', text: '麦' }, { color: '#6b7787', text: '矿' }] },
    { color: '#e7ad2f', label: '最长道路 2 分', text: '连续 5 条以上且最长' },
    { color: '#e7ad2f', label: '最大骑士 2 分', text: '打出 3 张以上且最多' },
  ] },
  tour: [
    { title: '选个好路口', text: '数字下面的点越多，掷出来的机会越大。开局先放两个村庄和两条路。' },
    { title: '这是你的资源', text: '上排点要给的，下排点想要的，再选「银行」或「问大家」。' },
    { title: '攒够就建造', text: '亮起来的现在就能建：先点要建什么，再点岛上亮起的位置。' },
  ],
}
