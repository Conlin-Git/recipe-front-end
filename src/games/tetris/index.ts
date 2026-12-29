import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { clock, engine, totalOf, type Action, type State } from './engine'
import { guide } from './guide'

export default {
  engine,
  options: [...extensionFields('tetris')],
  view: () => import('./View.vue'),
  soloSeats: [1],
  // 等顶死的动画放完再弹结算
  outro: 1500,
  realtime: { leave: '这款游戏没有代打，离开就算认输。', leaveSolo: '现在离开，就按已经拿到的分数记成绩。' },
  guide,
  explain: (_s: State, _seat: number, a: Action) => ({
    text: a.type === 'dead' ? `顶到顶了，坚持 ${clock(a.me.ms)}，得分 ${totalOf(a.me)}，消了 ${a.me.lines} 行`
      : a.type === 'alive' ? '对手先出局，撑到了最后'
        : a.type === 'claim' ? '等了 20 秒对手还没有回来，判定获胜'
          : a.type === 'settle' ? '对手先出局，到点自动结算' : a.ousted ? '被请出了房间' : '离开了对局',
  }),
  summarize: (s: State) => {
    if (s.over?.unranked) return { breakdown: [] }
    const row = (label: string, pick: (r: NonNullable<State['reports'][number]>) => number, plain = false) => ({ label, values: s.reports.map((r) => (r ? pick(r) : 0)), ...(plain ? { plain } : {}) })
    return { breakdown: [
      row('消行与旋转', (r) => r.parts[0]), row('连击', (r) => r.parts[1]), row('全清', (r) => r.parts[2]), row('软降硬降', (r) => r.parts[3]),
      row('发送垃圾行', (r) => r.sent, true), row('消行数', (r) => r.lines, true), row('四消次数', (r) => r.quads, true), row('T 旋次数', (r) => r.spins, true), row('最长连击', (r) => r.combo, true),
      // 双方都是 0 的项目不列，手机上少翻一屏
    ].filter((line) => line.values.some(Boolean)) }
  },
  rules: [
    { title: '基本玩法', items: ['方块从上方落下，把一整行填满就会消掉，上面的往下落。', '七种方块每 7 个一轮，每轮各出一次，不会很久等不到长条。右侧能看到接下来的 5 个。', '新方块没有地方出生，或者锁定后整块都在场地上方，这一局就结束。'] },
    { title: '键盘操作', items: ['← → 移动，长按连续移动；↓ 软降；空格硬降，立即锁定。', '↑ 或 X 右旋，Z 左旋；C 或 Shift 暂存，每个方块限换一次。', '单人时 P 暂停，R 重开。'] },
    { title: '手机操作', items: ['场地下方有七个按键，左右长按连续移动。', '也可以直接在场地上操作：左右拖动移动，轻点右旋，快速下划硬降，慢慢下拉软降，上划暂存。', '点「设置」选择只用按键、只用手势，或两个都用。只用手势时场地更大。'] },
    { title: '落地与旋转', items: ['方块落地后有 0.5 秒可以调整，移动或旋转会重新计时，最多 15 次。', '贴着墙或别的方块旋转时会自动错开一点位置，能钻进看起来进不去的缝。'] },
    { title: '计分', items: ['一次消 1、2、3、4 行得 100、300、500、800 分，再乘等级。单人每消 10 行升一级，越来越快。', 'T 旋：T 块最后一步是旋转，且中心四个斜角至少占了三个。消 0、1、2、3 行得 400、800、1200、1600 分；没完全卡住的小 T 旋得 100 分，消一行 200 分，消两行 400 分。', '连续做出四消或 T 旋消行是「背靠背」，得分 ×1.5。连着几块都消行，每次再加 50 × 连击数 × 等级。', '软降每格 1 分，硬降每格 2 分。把场地清空，消 1 到 4 行分别再加 800、1200、1800、2000 分，乘等级。'] },
    { title: '双人对战', items: ['两个人拿到的方块顺序完全一样，先顶到顶的输。每 30 秒加速一级，与消了几行无关。', '消行会给对手送垃圾行：双消 1、三消 2、四消 4；T 旋单、双、三消 2、4、6，小 T 旋双消 1；背靠背再加 1，连击越长加得越多，全清再加 10。', '对手送来的先显示在场地左侧的红条里，你的消行会先抵消它，剩下的才发给对手。', '红条里的垃圾行过 1 秒后，在你下一次锁定又没有消行时顶上来，一次最多 8 行。同一批的缺口在同一列。'] },
    { title: '掉线与切后台', items: ['对战不能暂停。切到别的页面或锁屏，方块照常按真实时间下落，回来时会一次追上。', '刷新页面可以接着打，离开的那段时间同样会追上。', '对手失去联系超过 20 秒，或者主动离开，判他输。这款游戏没有代打，交给托管也算认输。', '断线时漏收的攻击不会让输的人翻盘：先顶死的照样判输。赢的一方漏收了攻击，这局才不计胜负。', '房主不能替对手托管。打到一半把对手移出房间，这局不计胜负。', '两人几乎同时顶死（相差 0.1 秒以内），先比发送的垃圾行，再比得分，都一样算平局。'] },
  ],
} satisfies GameModule
