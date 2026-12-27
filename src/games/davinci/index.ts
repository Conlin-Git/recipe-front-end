import { extensionFields } from '../core/extensions'
import type { GameModule, Summary } from '../core/registry'
import { engine } from './engine'
import { explain } from './explain'
import { guide } from './guide'
import { hiddenCount, type DavinciState } from './rules'

/** 出手间隔跟着上一步的演出走：翻牌、飞牌放完再动手，画面不会越落越远。摆牌时大家同时进行，不排队 */
function aiDelay(s: DavinciState): number {
  const missed = s.log.length > 0 && !s.log.at(-1)!.ok
  if (s.phase === 'ready') return 120
  if (s.phase === 'place') return missed && s.drawn?.up ? 1750 : 650
  if (s.phase === 'reveal') return 1400
  if (s.phase === 'guess' && s.streak) return 1450
  if (s.phase === 'guess' && s.drawn) return 950
  // 新回合开始：上一位猜错时还要翻牌、插牌，等久一点
  return missed ? 2200 : 1000
}

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [2, 3, 4],
  options: [{ key: 'joker', label: '百搭牌', hint: '多一块黑「-」和一块白「-」，可以插在牌列任何位置', type: 'switch' }, ...extensionFields('davinci')],
  aiDelay,
  outro: 3300,
  explain,
  hint: true,
  undo: true,
  secrets: true,
  summarize: (s: DavinciState): Summary => {
    const count = (test: (g: DavinciState['log'][number], seat: number) => boolean) => s.rows.map((_, seat) => s.log.filter((g) => test(g, seat)).length)
    return { breakdown: [
      { label: '没被猜出的牌', values: s.rows.map(hiddenCount) },
      { label: '猜中', values: count((g, seat) => g.seat === seat && g.ok), plain: true },
      { label: '猜错', values: count((g, seat) => g.seat === seat && !g.ok), plain: true },
      { label: '被人猜中', values: count((g, seat) => g.to === seat && g.ok), plain: true },
    ] }
  },
  guide,
  rules: [
    { title: '可选扩展', items: ['黑白接力首猜自由，猜中后继续必须换色，无法换色只能停手。百搭按牌色计算。','移花接木在猜错时可改亮一块原有暗牌，藏好新抽的牌。没抽牌时仍须亮原有暗牌，不耗次数。'] },
    { title: '目标', items: ['黑、白牌各有 0 到 11，共 24 块。开局每人 4 块（4 人局每人 3 块），数字只有自己能看，颜色所有人都能看。', '轮流猜别人的暗牌，猜中就亮出来。自己的牌全部亮出就出局，最后还有暗牌的人获胜。'] },
    { title: '排列', items: ['每个人的牌从左到右由小到大。同一个数字，黑牌在左、白牌在右。', '新牌插进牌列的位置所有人都看得到，这正是推理的线索。'] },
    { title: '一个回合', items: ['先从剩下的牌里抽一块，自己选黑还是白。抽到的牌放在旁边，只有自己能看。某种颜色抽完了就只能抽另一种，全部抽完就跳过这一步。', '再指定一位对手的一块暗牌，猜它的数字，每回合至少猜一次。'] },
    { title: '猜中', items: ['对方亮出那块牌。你可以继续猜，也可以停手。', '停手时把刚抽的牌暗着插进自己的牌列。'] },
    { title: '猜错', items: ['把刚抽的牌亮着插进自己的牌列，回合结束。', '牌抽完以后猜错，改为自己选一块暗牌亮出；只剩一块暗牌时直接亮出并出局。'] },
    { title: '百搭牌（房规）', items: ['多一块黑「-」和一块白「-」，可以插在自己牌列的任何位置，猜的时候也可以猜「-」。', '开局所有人先摆好自己的牌再点就绪，这样看不出谁拿到了百搭。之后每次插牌都由自己选缺口，挨着百搭的数字牌也可能有不止一个位置。'] },
    { title: '操作', items: ['点对手的暗牌打开数字盘，选好数字再点「就猜它」。灰掉的数字已经被公开信息或你自己的牌排除，下面写着原因。', '数字盘可以切换到「笔记」，给这块牌记下你怀疑的数字，只有你自己看得到，不是你的回合也能记。', '暗牌底部划掉的小数字，是大家已经猜错过的。'] },
  ],
} satisfies GameModule
