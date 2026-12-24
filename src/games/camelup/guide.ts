import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '看准哪只骆驼领先，押注赚金币。有骆驼跑完一圈时，金币最多的人获胜。',
  flow: [
    { title: '四选一', text: '摇骰子、拿押注票、放地形板、终局押注' },
    { title: '赛段结算', text: '五颗骰子出齐，押中第一得票面金币' },
    { title: '冲线', text: '有骆驼越过终点，结算冠军和垫底押注' },
  ],
  legend: { title: '押注收支', items: [
    { color: '#d94a2b', label: '赛段票', text: '第一名 5 / 3 / 2，第二名 1，其余扣 1' },
    { color: '#3f8580', label: '终局押注', text: '按先后 8 / 5 / 3 / 2 / 1，押错扣 1' },
    { color: '#3f8f63', label: '绿洲', text: '骆驼踩到再走 1 格，你得 1 枚' },
    { color: '#c98f4c', label: '沙漠', text: '骆驼踩到退 1 格，你得 1 枚' },
  ] },
  tour: [
    { title: '骆驼会叠罗汉', text: '下面的骆驼走，上面的跟着一起走。同一格里越靠上越领先。点金字塔摇骰子，稳拿 1 枚金币。' },
    { title: '押本赛段的第一名', text: '每种颜色的票只有几张，先拿的面额高。押错会扣 1 枚。' },
    { title: '每回合只做一件事', text: '这里会告诉你现在能做什么，左边是你的金币和押注。' },
  ],
}
