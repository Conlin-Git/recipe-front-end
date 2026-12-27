import { extensionFields } from '../core/extensions'
import type { GameModule, Summary } from '../core/registry'
import { engine, seatOf, type XiangqiState } from './engine'
import { explain } from './explain'
import { guide } from './guide'
import { ODDS, type Odds, sideOf } from './rules'

/** 象棋只分胜负，不计分：这里列的都是参考数据 */
const summarize = (s: XiangqiState): Summary => {
  const count = (hit: (m: XiangqiState['moves'][number]) => boolean) => [0, 1].map((seat) => s.moves.filter((m) => seatOf(s, sideOf(m.piece)) === seat && hit(m)).length)
  const rounds = Math.ceil(s.moves.length / 2)
  return { breakdown: [
    { label: '回合数', values: [rounds, rounds], plain: true },
    { label: '吃子数', values: count((m) => m.taken !== 0), plain: true },
    { label: '将军次数', values: count((m) => m.check), plain: true },
  ] }
}

export default {
  engine,
  view: () => import('./View.vue'),
  hotseat: true,
  options: [
    { key: 'red', label: '谁执红', hint: '红方先走', type: 'select', choices: [{ value: 'host', label: '我（房主）' }, { value: 'guest', label: '对手' }, { value: 'random', label: '随机' }] },
    { key: 'odds', label: '让子', hint: '红方开局少几个子。左边按红方自己看', type: 'select', choices: (Object.keys(ODDS) as Odds[]).map((value) => ({ value, label: ODDS[value].name })) },
    { key: 'giver', label: '谁让子', hint: '让子的一方执红先走，这时不看「谁执红」', type: 'select', choices: [{ value: 'host', label: '我（房主）' }, { value: 'guest', label: '对手' }] },
    ...extensionFields('xiangqi'),
  ],
  explain,
  hint: true,
  undo: true,
  foresee: (action) => action?.type === 'move',
  guide,
  summarize,
  outro: 2300,
  rules: [
    { title: '可选扩展', items: ['渡河军令在己方回合开始时检查，过河兵卒占足指定路数且未被将军则获胜。','九宫烽火由两枚不同的兵卒先后抵达对方九宫中心取胜，被吃仍计。两项互斥，原胜负与和棋优先。'] },
    { title: '目标', items: ['红方先走，双方轮流各走一步。', '把对方的将（帅）将死就赢。对方没被将军、但一步合法的棋都走不出来，叫困毙，同样判他输。'] },
    { title: '棋子走法', items: [
      '车：横竖直走，格数不限，不能越过别的子。',
      '马：先直一格再斜一格。直的那一格有子就被蹩腿，跳不过去。',
      '炮：不吃子时和车一样走；吃子时必须正好隔着一个子。',
      '相（象）：斜走两格。中间那格有子就走不了，也不能过河。',
      '仕（士）：在九宫里沿斜线走一格。',
      '帅（将）：在九宫里横走或直走一格。',
      '兵（卒）：每次一格。过河前只能向前，过河后可以向前或横走，任何时候都不能后退。',
    ] },
    { title: '将军与照面', items: ['被将军时必须马上解开：躲开、垫子挡住，或者吃掉将军的子。', '不能走出让自己被将军的棋。', '两边的将帅不能在同一条竖线上直接对望，中间至少要隔一个子。'] },
    { title: '让子（房规）', items: ['水平差得多时，强的一方可以让左马、让双马或者让左车，默认不让。', '让子的一方执红，开局就少这几个子，照样先走。左右按红方自己看。', '其他规则都不变，棋谱和悔棋也照常。'] },
    { title: '和棋', items: ['轮到自己走时可以提和，对方同意才算和。同一方两次提和之间至少隔 10 回合。', '连续 60 回合没有吃子，判和。', '同一局面第三次出现，双方都不是长将，判和。', '双方都没有车、马、炮、兵，谁也过不了河，判和。'] },
    { title: '长将', items: ['同一局面第三次出现，而且这段时间里一方每一步都在将军、另一方不是，长将的一方判负。', '双方都在长将时判和。', '只有单方长将判负。长捉（一直追着吃子）等其他循环，局面第三次出现都判和，比正式比赛的规则简单。'] },
    { title: '看懂棋谱', items: [
      '四个字依次是：什么子、在第几路、怎么走、走到哪。比如「炮二平五」是第二路的炮横移到第五路。',
      '路数从各自的右手边数起，红方用汉字，黑方用阿拉伯数字。',
      '「进」是向前，「退」是向后，「平」是横走。车、炮、兵、帅进退时最后一个字是步数；马、相、仕最后一个字是落到第几路。',
      '同一路上有两个相同的子，用「前」「后」区分，三个兵用「前中后」，更多时从前往后编号。',
    ] },
    { title: '操作', items: ['点棋子再点落点，或者按住拖过去。落不下时下方会写明原因。', '单机和同屏可以随时悔棋，也可以让 AI 提示一步。', '认输要点两次，防止误触。'] },
    { title: '小技巧', items: ['开局先出车马炮，不要一直走同一个子。', '每走一步前先看：对方刚才那步想吃什么？', '换子时算清楚：车约等于两个炮，马和炮差不多，过河兵顶两个没过河的。'] },
  ],
} satisfies GameModule
