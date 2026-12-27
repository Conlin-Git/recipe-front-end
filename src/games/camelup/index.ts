import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain } from './explain'
import { guide } from './guide'
import { START_COINS, type CamelState } from './rules'
import { aiDelay, OUTRO } from './timing'

export default {
  engine,
  view: () => import('./View.vue'),
  options: [{ key: 'crazy', label: '疯狂骆驼', hint: '多一黑一白两只逆行骆驼，会把背上的骆驼往回带', type: 'switch' }, ...extensionFields('camelup')],
  explain,
  hint: true,
  undo: true,
  secrets: true,
  aiDelay,
  outro: OUTRO,
  guide,
  summarize: (s: CamelState) => {
    const of = (key: keyof CamelState['players'][number]['ledger']) => s.players.map((p) => p.ledger[key])
    const waived = of('waived')
    return { breakdown: [
      { label: '起始金币', values: s.players.map(() => START_COINS) },
      { label: '金字塔奖励', values: of('pyramid') },
      { label: '赛段押注', values: of('leg') },
      { label: '地形板', values: of('tile') },
      { label: '冠军押注', values: of('win') },
      { label: '垫底押注', values: of('lose') },
      // 金币扣到 0 就不再扣，把没扣的部分补回来，各项相加才等于总分
      ...(waived.some(Boolean) ? [{ label: '不足免扣', values: waived }] : []),
    ] }
  },
  rules: [
    { title: '目标', items: ['五只骆驼绕 16 格赛道跑一圈，大家押注谁领先。有骆驼越过终点时比赛立即结束，金币最多的人获胜，可以并列。每人 3 枚金币起步。'] },
    { title: '骆驼怎么走', items: ['每颗骰子对应一只骆驼，点数是 1–3。骆驼移动时背着它上面的所有骆驼一起走。', '走到有骆驼的格子时，整叠放到最上面。', '走得更远的领先；在同一格里，越靠上越领先。'] },
    { title: '你的回合：四选一', items: ['摇金字塔：从还没出过的骰子里随机出一颗，对应的骆驼移动，你得 1 枚金币。', '拿赛段票：押一只骆驼在本赛段领先。每种颜色有 5、3、2 三张，开了疯狂骆驼再多一张 2，从大到小拿。', '放地形板：每人一块，放在空格上，绿洲或沙漠朝上。不能放第 1 格、有骆驼的格子，也不能和别人的地形板同格或相邻。已经放下的可以挪走或翻面。', '终局押注：秘密押一只骆驼夺冠或垫底。每种颜色整局只能用一次，别人只看得到张数和先后。'] },
    { title: '地形板', items: ['骆驼停到地形板上，板主得 1 枚金币。', '绿洲：整叠再往前走 1 格。沙漠：整叠退 1 格，那里有骆驼的话垫到最下面。', '所有人连着一整圈都只动地形板时，下一位必须做别的。'] },
    { title: '赛段结算', items: ['五颗骰子出齐就结算：押中第一名得票面金币，押中第二名每张得 1，其余每张扣 1。先收后付，金币扣到 0 为止。', '然后收回所有票和地形板，骰子装回金字塔，从下一位玩家继续。'] },
    { title: '终局结算', items: ['骆驼越过终点时先结算本赛段，再依次翻开冠军堆和垫底堆。', '押对的按先后得 8、5、3、2、1 枚，之后都是 1 枚；押错每张扣 1。两堆合起来先收后付，扣到 0 为止。'] },
    { title: '疯狂骆驼（房规）', items: ['加入黑白两只逆行骆驼，从赛道另一端出发往回走，会背着身上的骆驼一起倒退，不计名次。它们逆行越过终点线，比赛也立即结束，被背过线的骆驼算最落后。', '两只共用一颗灰骰子，每赛段最多出其中一只。六颗骰子里仍然是出满五颗就结束，会剩一颗。', '灰骰子掷出黑或白，就由那只走，有两条例外：一只正好直接压着另一只时，不看颜色，动上面那只；否则，只有一只驮着参赛骆驼时，不看颜色，动驮着的那只。', '对它们来说，绿洲是顺着自己的方向再走 1 格，沙漠是反方向退 1 格。'] },
    { title: '沙丘观测站与独家票', items: ['每赛段开场，领先者前两格内的第 2 格设站，越界休站。地形板首次在站点被踩，板主多得 1 币。亚军票若只有一人持有，独家奖每赛段领一次。'] },
  ],
} satisfies GameModule
