import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [3, 4],
  options: [
    { key: 'target', label: '获胜分数', type: 'select', choices: [{ value: 8, label: '8 分，快一点' }, { value: 10, label: '10 分' }, { value: 12, label: '12 分，久一点' }] },
  ],
  explain,
  summarize,
  hint: true,
  undo: true,
  guide,
  rules: [
    { title: '目标', items: ['在自己的回合里先达到目标分数（默认 10 分）就赢。村庄 1 分，城市 2 分，最长道路和最大骑士各 2 分，胜利点卡每张 1 分。'] },
    { title: '开局', items: ['按顺序每人放一个村庄和一条路，再倒着来一遍。第二个村庄会立刻得到周围地块的资源。'] },
    { title: '你的回合', items: [
      '先掷两颗骰子。点数对应的地块会给旁边的村庄 1 张资源，城市 2 张。',
      '然后可以交易和建造，次数不限，最后结束回合。',
      '银行里某种资源不够发给所有人时，谁都拿不到；只涉及一个人时，他拿走剩下的。',
    ] },
    { title: '掷出 7', items: ['手牌超过 7 张的人弃掉一半（向下取整）。', '掷骰的人把强盗移到另一块地，那块地暂停产出，再从旁边的玩家手里随机抢一张。'] },
    { title: '建造', items: [
      '路：1 砖 1 木，要接着自己的路或房子。',
      '村庄：砖、木、羊毛、麦各 1，要在自己的路旁，和别的房子至少隔两条边。',
      '城市：2 麦 3 矿，由村庄升级。',
      '发展卡：羊毛、麦、矿各 1。买到的下回合才能用，每回合最多用一张。',
    ] },
    { title: '交易', items: [
      '和银行 4 换 1；有 3:1 港口时 3 换 1；有某种资源的 2:1 港口时，这种资源 2 换 1。',
      `向大家报价：点选要给的和想要的，其他人各自决定换不换，你再从接受的人里挑一位。每回合最多报价 3 次。`,
    ] },
    { title: '特殊得分', items: ['最长道路：连续 5 条以上且最长。别人的房子会把你的路截断；长度相同时归原来的人。', '最大骑士：打出 3 张以上骑士且最多。'] },
    { title: '操作', items: ['先点要建什么，再点岛上亮起的位置；手机上第一下选中，第二下确认。', '岛屿可以双指放大、拖动。'] },
  ],
} satisfies GameModule
