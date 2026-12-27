import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'
import type { LostState } from './rules'

export default {
  engine,
  view: () => import('./View.vue'),
  options: [{ key: 'rounds', label: '局数', hint: '三局制累计总分，后一局由上一局得分高的人先手', type: 'select', choices: [{ value: 1, label: '1 局' }, { value: 3, label: '3 局累计' }] }, ...extensionFields('lostcities')],
  // 出牌前留出看清上一手的时间；自己出完接着摸牌可以快一点
  aiDelay: (s: LostState) => (s.phase === 'rest' ? 3000 : s.step === 'draw' ? 700 : 950),
  // 最后一张牌飞到手里，再看一眼终局的五条线
  outro: 1900,
  explain,
  summarize,
  hint: true,
  undo: true,
  secrets: true,
  guide,
  rules: [
    { title: '可选扩展', items: ['补给驿路从沙漠开始每局轮换，连续放三个相邻数字另加分，每人每局仅一次，不受押注倍率影响。','借道勘测每人每局可将一张数字牌调整一点后放入路线。新值须在二到十之间且严格递增，按调整值计分。'] },
    { title: '目标', items: ['两个人各自经营五条探险线：沙漠、深海、雨林、火山、雪山。牌堆摸完时，五条线的净分加起来更高的人获胜，相同就是平局。'] },
    { title: '牌', items: ['一共 60 张。每种颜色 12 张：数字 2–10 各 1 张，押注卡 3 张。', '每人 8 张手牌，剩下 44 张是牌堆。先手随机。'] },
    { title: '回合', items: ['第一步，出一张牌：放上自己同色的探险线，或者弃到中央同色的弃牌堆。', '第二步，摸一张牌：从牌堆摸，或者拿任意一堆弃牌最上面的那张。刚刚自己弃的那张这一手不能拿，下一次轮到你时还在就可以拿。', '两步都要做，手牌始终补回 8 张。'] },
    { title: '探险线', items: ['数字必须比这条线上最后一个数字大，可以跳着放，但跳过的就放不回去了。', '押注卡只能在这条线还没有数字时放，最多 3 张。', '只能放自己的线，不能动对手的。'] },
    { title: '计分', items: ['每条开了的线：（数字之和 − 20）×（1 + 押注卡张数）。没开的线是 0 分。', '一条线满 8 张（押注卡也算）再加 20 分，这 20 分不乘倍数。', '例：两张押注加上 3、5、8、10，是（26 − 20）× 3 = 18 分；只放了 4 和 6，是 10 − 20 = −10 分。'] },
    { title: '结束', items: ['有人摸走牌堆最后一张，这一局立即结束，手里没放出去的牌不算分。', '拿弃牌堆不会消耗牌堆，可以用来拖时间。', '防止互相拖着不结束（本站加的，实体版没有）：连续 12 手都只弃牌、又都从弃牌堆拿牌时，下一手必须摸牌堆。'] },
    { title: '房规', items: ['局数可选 1 局或 3 局，三局累计总分。后一局由上一局得分高的人先手，得分相同就换另一个人先手。', '局间可以看清结果再继续；两个真人一起玩时最多等 20 秒。'] },
    { title: '看牌桌', items: ['每条线旁边的数字是现在的净分，下面写着还差多少回本，或者离 8 张还差几张。', '对手从弃牌堆拿走的牌大家都看见了，会一直标在名牌上，直到打出来；你拿走的牌也会在手牌上标一只眼睛。'] },
  ],
} satisfies GameModule
