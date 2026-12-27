/**
 * 一局结束后的全站名次：单机对 AI 的先把成绩交上去，再问自己排第几；联机的成绩由服务端记，只管问。
 * 没登录、没有对应的榜时返回空，不影响结算；成绩没交上时说明原因。
 */
import { ref, watch } from 'vue'
import { getLeaderboard, type BoardMode } from '../api/rooms'
import { isExtensionGame } from '../games/core/extensions'
import { scoreProof } from '../games/core/scoreProof'
import { boardValue } from '../games/boards'
import type { GameMeta } from '../games/catalog'
import { LocalSession, type OnlineSession } from '../games/core/session'
import { useAuthStore } from '../stores/auth'
import { userIdOf } from '../utils/jwt'
import { newScoreId, settleScore } from '../utils/scoreBox'

/** 服务端收到终局后还要写库，稍等再问 */
const SETTLE_MS = 800

export function useStanding(source: () => { meta: GameMeta; session: LocalSession | OnlineSession; realtime: boolean }) {
  const auth = useAuthStore()
  const standing = ref<{ fresh: boolean; text: string } | null>(null)
  let run = 0
  /** 开局时是谁：局中登录过期了，打完的这一局先替他存着 */
  const player = userIdOf(auth.token ?? '')
  watch(() => source().session.result, async (result) => {
    const own = ++run
    standing.value = null
    if (result?.unranked) return
    const { meta, session, realtime } = source(), seat = session.mySeat
    if (result && isExtensionGame(session instanceof LocalSession ? session.replay.options : session.roomOptions)) {
      standing.value = { fresh: false, text: '扩展局 · 不计入经典排行榜' }
      return
    }
    if (!result || seat === null || !(auth.isLoggedIn || (player !== null && session instanceof LocalSession)) || meta.board === 'none') return
    const alone = session.players.filter((p) => p.kind === 'human').length < 2
    const mode: BoardMode = alone ? 'solo' : 'online'
    if (alone && meta.board === 'wins') return
    try {
      if (session instanceof LocalSession) {
        // 同屏多人分不清是谁的成绩；方块这类实时游戏自己会交
        if (!alone || realtime) return
        const rival = session.players.find((p) => p.kind === 'ai')
        const saved = await settleScore({ id: newScoreId(), game: meta.id, proof: scoreProof(session.replay, seat), score: Math.round(result.scores?.[seat] ?? 0), detail: { duration_sec: Math.round((Date.now() - session.replay.startedAt) / 1000), players: session.players.length, difficulty: rival?.difficulty }, won: result.winners.includes(seat) && (result.cooperative === true || session.players.length === 1 || result.winners.length < session.players.length) }, player)
        // 没记上要说出来，不能悄悄没了
        if (!saved.ok) { if (own === run) standing.value = { fresh: false, text: saved.kept ? `成绩${saved.later}` : saved.message }; return }
      } else await new Promise((done) => setTimeout(done, SETTLE_MS))
      if (own !== run) return
      const board = await getLeaderboard(meta.id, { mode, limit: 1 }), me = board.me
      if (own !== run || !me) return
      const place = `全站${board.modes.length > 1 ? (mode === 'solo' ? '单人榜' : '联机榜') : ''}第 ${me.rank} 名`
      const wins = board.metric === 'wins'
      // 最好成绩是刚打出来的，而且就是这一局：两分钟内连打两局，后一局没破纪录不能算
      const fresh = !wins && me.fresh && Math.abs(result.scores?.[seat] ?? NaN) === Math.abs(me.score)
      standing.value = { fresh, text: fresh ? `新纪录，${place}` : `${place}，${wins ? '累计' : '最好成绩'} ${boardValue(wins ? me.wins : me.score, board.unit)}` }
    } catch { /* 名次没问到：成绩已经记上了，只是不显示第几 */ }
  })
  return standing
}
