import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '最先建成全部地标的人立刻获胜：基础版 4 座，港口扩展 6 座。',
  flow: [
    { title: '掷骰子', text: '按点数触发所有人的建筑' },
    { title: '收钱', text: '红 → 蓝 → 绿 → 紫依次结算' },
    { title: '买一张', text: '买一张建筑或建一座地标，也可以不买' },
  ],
  legend: { title: '四种颜色', items: [
    { color: '#d94a2b', label: '红', text: '别人掷出时，向掷骰的人收钱' },
    { color: '#2d6699', label: '蓝', text: '任何人掷出，都从银行拿钱' },
    { color: '#2d7353', label: '绿', text: '只有自己掷出才从银行拿钱' },
    { color: '#8a5a7c', label: '紫', text: '只有自己掷出才生效，每种限一张' },
  ] },
  tour: [
    { title: '回合从掷骰子开始', text: '点数对上了，建筑就会自动给你钱。' },
    { title: '用钱买建筑', text: '点一张卡看效果，再点「买下」。卡顶的数字是触发它的点数，灰掉的卡会写还差几块。' },
    { title: '攒钱建地标', text: '这几座全部建成就赢。点它们可以看效果和造价。' },
  ],
}
