/**
 * 一局结束后的全站名次：单机对 AI 的先把成绩交上去，再问自己排第几；联机的成绩由服务端记，只管问。
 * 没登录、没有对应的榜、网络不好时都返回空，不影响结算。
 */
import { ref, watch } from 'vue'
import { getLeaderboard, submitScore, type BoardMode } from '../api/rooms'
import { boardValue } from '../games/boards'
import type { GameMeta } from '../games/catalog'
import { LocalSession, type OnlineSession } from '../games/core/session'
import { useAuthStore } from '../stores/auth'

/** 服务端收到终局后还要写库，稍等再问 */
const SETTLE_MS = 800

export function useStanding(source: () => { meta: GameMeta; session: LocalSession | OnlineSession; realtime: boolean }) {
  const auth = useAuthStore()
  const standing = ref<{ fresh: boolean; text: string } | null>(null)
  let run = 0
  watch(() => source().session.result, async (result) => {
    const own = ++run
    standing.value = null
    const { meta, session, realtime } = source(), seat = session.mySeat
    if (!result || seat === null || !auth.isLoggedIn || meta.board === 'none') return
    const alone = session.players.filter((p) => p.kind === 'human').length < 2
    const mode: BoardMode = alone ? 'solo' : 'online'
    if (alone && meta.board === 'wins') return
    try {
      if (session instanceof LocalSession) {
        // 同屏多人分不清是谁的成绩；方块这类实时游戏自己会交
        if (!alone || realtime) return
        const rival = session.players.find((p) => p.kind === 'ai')
        await submitScore(meta.id, Math.round(result.scores?.[seat] ?? 0), { duration_sec: Math.round((Date.now() - session.replay.startedAt) / 1000), players: session.players.length, difficulty: rival?.difficulty }, result.winners.includes(seat))
      } else await new Promise((done) => setTimeout(done, SETTLE_MS))
      if (own !== run) return
      const board = await getLeaderboard(meta.id, { mode, limit: 1 }), me = board.me
      if (own !== run || !me) return
      const place = `全站${board.modes.length > 1 ? (mode === 'solo' ? '单人榜' : '联机榜') : ''}第 ${me.rank} 名`
      const wins = board.metric === 'wins'
      // 最好成绩是刚打出来的，而且就是这一局：两分钟内连打两局，后一局没破纪录不能算
      const fresh = !wins && me.fresh && Math.abs(result.scores?.[seat] ?? NaN) === Math.abs(me.score)
      standing.value = { fresh, text: fresh ? `新纪录，${place}` : `${place}，${wins ? '累计' : '最好成绩'} ${boardValue(wins ? me.wins : me.score, board.unit)}` }
    } catch { /* 成绩太短、太频繁或断网：不提示名次 */ }
  })
  return standing
}
