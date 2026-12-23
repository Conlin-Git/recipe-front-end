import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '横、竖、斜任意方向，先连成五颗子的一方获胜。',
  flow: [
    { title: '看局面', text: '红点标出对方刚下的那一手' },
    { title: '落子', text: '点交叉点下棋，手机上第一下出虚影、第二下确认' },
    { title: '攻守兼顾', text: '自己连三连四的同时，别忘了挡对方' },
  ],
  legend: { title: '认棋形', items: [
    { label: '活三', text: '三颗相连、两头都空，再不挡就成活四' },
    { label: '冲四', text: '四颗相连、只剩一头空，对方必须马上挡' },
    { label: '活四', text: '四颗相连、两头都空，基本赢定' },
    { label: '双三', text: '一手同时形成两个活三，对方挡不过来' },
  ] },
  tour: [
    { title: '这是棋盘', text: '点交叉点落子。手机上先出现虚影，再点一次才算下定。' },
    { title: '这里看轮到谁', text: '会写明你执黑还是执白。黑棋先走。' },
    { title: '下错了可以悔棋', text: '对 AI 时悔棋会退回两手。想不出来，点右上角的灯泡让 AI 教你一步。' },
  ],
}
