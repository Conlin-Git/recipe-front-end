import type { GameGuide } from '../core/registry'
import { PALETTE } from './theme'

export const guide: GameGuide = {
  goal: '把地块拼成 5×5 的王国。连成一片的同种地形，格数乘以皇冠数就是得分，总分最高的人获胜。',
  flow: [
    { title: '拼进王国', text: '把上一轮选好的地块放下，至少一格挨着同种地形或城堡' },
    { title: '选下一块', text: '把国王放到新一列里没人占的地块上' },
    { title: '轮流继续', text: '下一轮按地块编号从小到大行动，好地块编号大，要晚些动手' },
  ],
  legend: { title: '六种地形，皇冠越靠后越多', items: [
    { color: PALETTE[0], label: '麦田', text: '26 格，最常见，皇冠很少' },
    { color: PALETTE[1], label: '森林', text: '22 格，每格最多 1 冠' },
    { color: PALETTE[2], label: '湖泊', text: '18 格，每格最多 1 冠' },
    { color: PALETTE[3], label: '草地', text: '14 格，每格最多 2 冠' },
    { color: PALETTE[4], label: '沼泽', text: '10 格，每格最多 2 冠' },
    { color: PALETTE[5], label: '矿山', text: '只有 6 格，每格最多 3 冠' },
  ] },
  tour: [
    { title: '先选一块地', text: '点没人占的地块，你的国王就会站上去。编号小的下一轮先行动，编号大的皇冠更多。' },
    { title: '再拼进王国', text: '亮起的格子可以放。至少一格要挨着同种地形，或者挨着城堡，整个王国不能超过边界。' },
    { title: '转个方向再放', text: '这里显示手上的地块，点按钮或按 R 旋转。放之前会先告诉你能多几分。' },
  ],
}
