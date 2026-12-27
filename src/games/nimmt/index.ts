import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'
import type { NimmtState } from './rules'

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [2, 3, 4, 6, 8, 10],
  options: [
    { key: 'limit', label: '打到什么时候', hint: '一局 10 张打完时，有人累计吃到这么多牛头就结束', type: 'select', choices: [{ value: 33, label: '33 个牛头' }, { value: 66, label: '66 个牛头' }, { value: 0, label: '一局定胜负' }] },
    { key: 'lean', label: '精简牌库', hint: '只用 1 到 人数 × 10 + 4 的牌，全部发完，更容易算牌', type: 'switch' },
    { key: 'both', label: '两头接', hint: '牌也能接在一行的左边：比行首小、又离得最近就接过去', type: 'switch' },
    ...extensionFields('nimmt'),
  ],
  // 全员同时暗选时 AI 不用排队思考；选行时留点时间让人看清局面
  aiDelay: (state: NimmtState) => (state.phase === 'pick' ? 120 : 650),
  // 最后一轮逐张接完、吃完再弹结算
  outro: 4200,
  explain,
  summarize,
  hint: true,
  undo: true,
  secrets: true,
  guide,
  rules: [
    { title: '目标', items: ['牌面上的牛头都是罚分。一局打完时有人累计吃到上限（默认 66 个），整场就结束，吃得最少的人获胜，一样少就并列。'] },
    { title: '牌', items: ['一共 104 张，数字 1 到 104，各一张。', '55 有 7 个牛头；其余 11 的倍数 5 个；10 的倍数 3 个；其余 5 的倍数 2 个；其他都是 1 个。全副共 171 个。'] },
    { title: '一局怎么打', items: ['每人发 10 张，桌上翻开 4 张，各开一行。没发出去的牌这一局不用，也不公开。', '每轮所有人同时扣下一张，都选好后一起翻开，再按数字从小到大依次接到桌上。扣下以后不能换。', '10 张都出完算一局，记下各人吃到的牛头。还没人到上限就直接发下一局。'] },
    { title: '接到哪一行', items: ['接到末尾数字比它小、又最接近的那一行。例如四行末尾是 12、30、41、67，出 45 就接在 41 后面。', '每张牌接上后行末会变，后面的牌按新的末尾找位置。'] },
    { title: '吃牛头', items: ['一行最多 5 张。接上去成为第 6 张的人，吃掉前面 5 张，自己这张留下当新的开头。', '出的牌比四行末尾都小时，自己选一行整行吃掉，这张牌留下当新的开头。大家等他选完，剩下的牌再接着接。', '吃到的牌只算罚分，不会回到手里。'] },
    { title: '结束', items: ['每局 10 张全部打完才看有没有人达到上限。中途就算到了，也要把这一局打完。', '终局的得分用负数表示，每个牛头扣 1 分。'] },
    { title: '房规', items: ['结束条件可以改成累计 33 个，或者只打一局。', '精简牌库：只用 1 到 人数 × 10 + 4 的牌，每一张都会发出来，方便推算别人手里还有什么。10 人时本来就用到全部 104 张。'] },
    { title: '房规：两头接', items: ['比一行最右边大的牌可以接在右边，比最左边小的牌可以接在左边。四行八个头里，接到和它差得最少的那一头；差得一样多就接右边。例如四行是 12–20、33、50–58、71，出 30 就接在 33 左边。', '不管接在哪一头，成为第 6 张都要吃掉原来的 5 张，自己这张留下重开一行。', '夹在每一行的两头之间、哪头都接不上时，才自己选一行收走。其余规则不变，还是从小到大依次接。'] },
    { title: '窄牧道与赶集日', items: ['窄牧道从第 1 行起逐局轮换，最多放 4 张，接第 5 张就要收走前 4 张。赶集日每隔设定手数改为从大到小接，选行后沿原队列继续。'] },
  ],
} satisfies GameModule
