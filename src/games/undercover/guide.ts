import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '平民揪出全部卧底；卧底藏到人数不少于平民。',
  flow: [
    { title: '看词', text: '大多数人词相同，卧底的词很像' },
    { title: '轮流描述', text: '一句话形容，别把词说出来' },
    { title: '投票', text: '得票最多的人出局' },
  ],
  legend: { title: '三种身份', items: [
    { color: '#2d7353', label: '平民', text: '拿到相同的词' },
    { color: '#d94a2b', label: '卧底', text: '拿到相近的词，自己并不知道是卧底' },
    { color: '#988c7d', label: '白板', text: '没有词，靠听别人的描述混过去，和卧底算一边' },
  ] },
  tour: [
    { title: '先看你的词', text: '点开看，再点一下盖住，别让旁边的人看到。' },
    { title: '听每个人怎么说', text: '描述会显示在各自的卡片上。谁说得含糊、和大家对不上，就值得怀疑。' },
    { title: '这里提示该做什么', text: '轮到你描述或投票时会写在这里，右边是剩余时间。' },
  ],
}
