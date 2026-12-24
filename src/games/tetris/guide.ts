import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '填满整行就能消掉。单人比谁分高，双人比谁撑得久。',
  flow: [
    { title: '移动和旋转', text: '找一个严丝合缝的位置，浅色轮廓就是落点' },
    { title: '硬降锁定', text: '一步到底；不好放的先暂存，下次再用' },
    { title: '攒起来一起消', text: '一次消四行最划算，对战时还能压垮对手' },
  ],
  legend: { title: '一次消几行', items: [
    { color: '#83cdc9', label: '单消', text: '100 分' },
    { color: '#f6d365', label: '双消', text: '300 分，对战送 1 行' },
    { color: '#e39a48', label: '三消', text: '500 分，对战送 2 行' },
    { color: '#cf3d22', label: '四消', text: '800 分，对战送 4 行' },
    { color: '#c97fae', label: 'T 旋双消', text: '1200 分，对战送 4 行' },
    { color: '#5a9655', label: '全清', text: '额外加分，对战再送 10 行' },
  ] },
  tour: [
    { title: '这里是场地', text: '键盘用方向键移动、空格硬降；手机用下方按键，也可以在场地上拖动和轻点。' },
    { title: '暂存和成绩', text: '不好放的方块先存起来，点这一格或按 C，每个方块限换一次。' },
    { title: '接下来的五个', text: '提前看好后面的方块，想好再放。' },
  ],
}
