import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '一直跳下去，别落空，分数越高越好。',
  flow: [
    { title: '按住蓄力', text: '按得越久跳得越远' },
    { title: '松开起跳', text: '落到下一块平台得 1 分' },
    { title: '瞄准中心', text: '落在正中有连击加分' },
  ],
  legend: { title: '得分', items: [
    { color: '#2d6699', label: '落稳', text: '+1 分' },
    { color: '#d99a35', label: '正中心', text: '连续命中依次 +2、+4、+6……' },
    { label: '没跳出当前平台', text: '不扣分，接着跳' },
    { color: '#b92f2a', label: '落空', text: '这一局结束' },
  ] },
  tour: [
    { title: '按住画面蓄力', text: '手指、鼠标或空格都行。按得越久跳得越远，松开就起跳。' },
    { title: '分数在这里', text: '落在白点附近算正中心，连续命中加分越来越多。' },
  ],
}
