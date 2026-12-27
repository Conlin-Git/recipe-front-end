/**
 * 牌友插话：谁领先了、谁被反超了、谁赢了，叫到的那位说一句。只在本机显示，不发给别人，也不影响出牌。
 *
 * 一局最多三句：打的过程中两句，中间至少隔半分钟，收尾一句。安静档不说。
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { lively } from '../design-system/lively'
import type { GameResult, GameSession, Seat } from './core/types'
import { palOf } from './pals'

export interface PalLine { seat: Seat; text: string; glad: boolean }
/** 分数是越少越好、或者按队算的，看分数说话会说反 */
const SKIP = new Set(['nimmt', 'codenames'])
const DURING = 2, GAP = 30_000, STAY = 3200

/** shown：已经可以让人知道的结果。终局演出长的游戏要等揭晓了才给，不然话说在演出前面 */
export function usePalTalk(kind: () => string, session: () => GameSession, scores: () => Record<Seat, number | string> | undefined, shown: () => GameResult | null | undefined = () => session().result) {
  const said = ref<PalLine | null>(null)
  let told = 0, last = -Infinity, leader: Seat | null = null
  let fade: ReturnType<typeof setTimeout> | undefined, settle: ReturnType<typeof setTimeout> | undefined
  const pal = (seat: Seat | null) => { const p = seat === null ? undefined : session().players[seat]; return p?.kind === 'ai' ? palOf(p.name) : undefined }
  function say(seat: Seat, lines: string[], glad: boolean) {
    if (lively.value === 'quiet' || document.hidden || session().mode === 'replay') return false
    said.value = { seat, text: lines[Math.floor(Math.random() * lines.length)]!, glad }
    clearTimeout(fade)
    fade = setTimeout(() => { said.value = null }, STAY)
    return true
  }
  /** 领先的只有一位时才算；并列、还没开张、分数不是数字的都不算 */
  function ahead(): Seat | null {
    const all = Object.entries(scores() ?? {})
    if (SKIP.has(kind()) || all.length < 2 || all.some(([, v]) => typeof v !== 'number')) return null
    const top = Math.max(...all.map(([, v]) => v as number)), at = all.filter(([, v]) => v === top)
    return at.length === 1 ? Number(at[0]![0]) : null
  }
  // 一步棋会让分数连着变几次：等它落定再看谁领先
  watch(() => JSON.stringify(scores() ?? null), () => {
    clearTimeout(settle)
    settle = setTimeout(() => {
      const now = ahead(), was = leader
      if (now === null || now === was) return
      leader = now
      // 第一次有人领先不算「翻盘」，只记下来
      if (was === null || session().result || told >= DURING || Date.now() - last < GAP) return
      const up = pal(now), down = pal(was)
      if (up ? say(now, up.up, true) : down && say(was, down.down, false)) { told++; last = Date.now() }
    }, 500)
  })
  watch(shown, (result, old) => {
    if (!result) { told = 0; last = -Infinity; leader = null; said.value = null; clearTimeout(fade); return }
    if (old || result.unranked || result.winners.length === session().players.length) return
    clearTimeout(settle)
    const pals = session().players.filter((p) => pal(p.seat)), best = pals.find((p) => result.winners.includes(p.seat)), who = best ?? pals[Math.floor(Math.random() * pals.length)]
    if (who) say(who.seat, best ? pal(who.seat)!.win : pal(who.seat)!.lose, !!best)
  })
  onBeforeUnmount(() => { clearTimeout(fade); clearTimeout(settle) })
  return said
}
