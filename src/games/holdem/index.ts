import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'
import { alive, type HoldemState } from './rules'

/** 出手前留出演完上一步的时间：刚发牌、刚翻公共牌时多等一会儿。真人都出局后加快，不让人干等 */
function aiDelay(s: HoldemState): number {
  const fast = !alive(s).some((i) => s.humans[i])
  if (s.phase === 'rest') return fast ? 1600 : 4500
  const last = s.log.at(-1)
  if (!last) return fast ? 900 : 1900 + s.players.filter((p) => p.dealt).length * 130
  if (last.street < s.street) return fast ? 700 : 2000
  return fast ? 380 : last.allin ? 1800 : 1000
}

export default {
  engine,
  view: () => import('./View.vue'),
  options: [
    { key: 'stack', label: '起始筹码', hint: '每人一样多，只计积分', type: 'select', choices: [{ value: 500, label: '500' }, { value: 1000, label: '1000' }, { value: 2000, label: '2000' }] },
    { key: 'hands', label: '打几手', hint: '打满后筹码最多的人获胜', type: 'select', choices: [{ value: 10, label: '10 手' }, { value: 20, label: '20 手' }, { value: 0, label: '只剩一人' }] },
    { key: 'rising', label: '盲注递增', hint: '每 5 手翻倍；打到只剩一人时总是开启', type: 'switch' },
    { key: 'clock', label: '下注限时', hint: '到时能过牌就过牌，否则弃牌', type: 'select', choices: [{ value: 0, label: '不限' }, { value: 20, label: '20 秒' }, { value: 40, label: '40 秒' }] },
    { key: 'bounty', label: '72 赏金', hint: '拿着一张 7 一张 2 独赢底池，这一手的其他人每人赔你一个大盲', type: 'switch' },
    ...extensionFields('holdem'),
  ],
  soloSeats: [2, 3, 4, 5, 6, 8],
  aiDelay,
  // 最后一手多半是全下：亮牌、连翻公共牌、分池都演完再弹结算。等不及可以点「查看结果」
  outro: 11_000,
  explain,
  summarize,
  hint: true,
  undo: true,
  secrets: true,
  guide,
  rules: [
    { title: '目标', items: ['每人同样多的筹码开局，筹码只是这一局的积分。打满约定的手数后筹码最多的人获胜，一样多就并列；中途只剩一人有筹码时他直接获胜。', '筹码输光的人出局，之后观战。'] },
    { title: '一手牌', items: ['按钮位（庄）每手顺移一位。他左手第一位下小盲，第二位下大盲，开局是 5 和 10。只有两人时按钮位自己下小盲。', '有人出局后，大盲照样轮到下一位还在场的人，小盲和按钮从大盲往回数，所以按钮偶尔会在原地多停一手。谁也躲不过大盲，也不会有人连着下两次。', '每人发两张底牌，只有自己能看。', '翻牌前先下一轮注，然后翻开三张公共牌、第四张、第五张，每次翻牌后再下一轮注。每次翻公共牌之前先烧掉一张，谁都不看。'] },
    { title: '轮到你时', items: ['过牌：前面没人下注时，不花积分留在牌局里。', '跟注：补到和别人一样多。', '加注：至少比上一次多加同样的数额，最少一个大盲；没有上限。', '全下：把剩下的筹码全推进去，不够跟注也可以。', '弃牌：放弃这一手，已经投进去的不退。'] },
    { title: '行动顺序', items: ['翻牌前从大盲的左手开始，大盲最后行动：没人加注时，他还可以再加。之后每轮从按钮位左手第一位开始。两人时，翻牌前按钮位先行动，翻牌后大盲先行动。', '有人全下但加得不足一次最小加注时，已经行动过的人只能跟注或弃牌，不能再加；几次不足额的全下累计超过一次最小加注，就又可以加。'] },
    { title: '主池和边池', items: ['有人全下、别人投得更多时，超出他的部分另算边池，他只争自己跟得上的那几个池。', '弃牌的人投进去的留在池里，但他不参与分配。没有人跟的多余部分退回给下注的人。', '牌一样大就平分；除不尽的零头，从按钮位左手第一位开始每人多得 1。'] },
    { title: '摊牌', items: ['两张底牌加五张公共牌，七张里选最好的五张。可以两张底牌都用，也可以只用一张或不用。', '最后主动下注的人先亮牌，之后比不过的人自动盖牌，盖掉的牌不公开。有人全下时，还在牌局里的人都要亮牌。', '其他人都弃牌时，剩下的人直接赢，不必亮牌；想给大家看，可以点「亮牌」。', '全下后没有人还能下注，就先亮牌，再把剩下的公共牌一次发完。'] },
    { title: '牌型从大到小', items: ['同花顺（最大的是 10 到 A，叫皇家同花顺）、四条、葫芦、同花、顺子、三条、两对、一对、高牌。', 'A 在顺子里可以当最大，也可以当 1，组成 A2345，是最小的顺子。', '牌型相同时先比组成牌型的点数，再依次比剩下的单张。花色不分大小。'] },
    { title: '房规：72 赏金', items: ['底牌正好是一张 7 和一张 2（花色不管），又一个人独得全部底池，这一手发到牌的其他人就各赔他一个大盲，不够的赔光为止。平分了任何一个池都不算。', '别人都弃牌赢的也算，这时会自动亮出这两张底牌。', '先分底池，再付赏金，最后才看谁出局。'] },
    { title: '房规', items: ['盲注递增：每 5 手翻一倍。选「只剩一人」时总是开启，盲注越来越大，保证能打完。', '下注限时：到点还没行动，能过牌就自动过牌，否则弃牌。', '每手结束后停几秒看结果，自动开始下一手；所有人都点「继续」就马上开始。'] },
  ],
} satisfies GameModule
