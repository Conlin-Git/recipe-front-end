import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '猜中别人的暗牌让它亮出来，自己至少留一块没被猜出，撑到最后。',
  flow: [
    { title: '抽一块', text: '选黑还是白，抽到的牌只有自己能看' },
    { title: '猜一块', text: '点对手的暗牌，猜它是几' },
    { title: '继续或停手', text: '猜中可以接着猜；停手把新牌藏好，猜错就得亮着插' },
  ],
  legend: { title: '看牌', items: [
    { color: '#23262e', label: '黑曜石', text: '黑牌 0–11 各一块' },
    { color: '#efe5cd', label: '象牙白', text: '白牌 0–11 各一块' },
    { color: '#c8973f', label: '放倒的牌', text: '已经亮出，数字公开' },
    { label: '排列', text: '每人的牌从左到右由小到大，同数字黑在左、白在右' },
  ] },
  tour: [
    { title: '这是你的牌列', text: '从左到右由小到大。竖着的别人看不到数字，放倒的已经亮出。' },
    { title: '先抽一块', text: '轮到你时在这里选黑或白。抽到的牌先放在旁边，回合结束才插进牌列。' },
    { title: '再猜对手的牌', text: '点一块暗牌打开数字盘，灰掉的数字肯定不对。不是你的回合也能点开做笔记，只有你自己看得到。' },
  ],
}
