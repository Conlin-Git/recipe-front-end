import { counts, discardable, pattern, remaining, winning, type Meld, type State } from './rules'

export function visibleMeld(meld: Meld, own: boolean) {
  return meld.kind === 'hidden' && !own ? meld.tiles.map(() => -1) : meld.tiles
}

export interface Wait { tile: number; unseen: number; selfOnly: boolean }

/** 上限只扣本人手牌和公开牌。选中的一张从手移进河，既不能漏扣也不能再扣一次。 */
export function waitsAfter(s: State, seat: number, index: number): Wait[] {
  const mine = s.players[seat], discard = mine?.hand[index]
  if (!mine || discard == null || discard < 0 || s.phase !== 'play' || s.turn !== seat ||
      !remaining(s) || !discardable(s, mine, discard)) return []
  const player = { ...mine, hand: mine.hand.filter((_, i) => i !== index), river: [...mine.river, discard] }
  const players = s.players.map((p, i) => i === seat ? player : p)
  const seen = counts([
    ...player.hand, ...s.wonTiles, ...(s.indicator === null ? [] : [s.indicator]),
    ...players.flatMap((p, i) => [...p.river, ...p.melds.flatMap(m => visibleMeld(m, i === seat))]),
  ].filter(t => t >= 0))
  const result: Wait[] = []
  const sc = s.options.region === 'sichuan'
  for (let tile = !sc && s.options.style === 'short' ? 9 : 0; tile < (sc ? 27 : 34); tile++) {
    const unseen = 4 - seen[tile]!
    if (unseen <= 0 || !pattern(player, s.options, tile, seat, false)) continue
    // 普通接炮另按房规和过手胡校验。上一手杠的加番不会带到下一位玩家。
    const last = { seat: (seat + 1) % 4, tile, rob: false }
    const selfOnly = !winning({ ...s, players, last, kong: null, drawn: null }, seat)
    result.push({ tile, unseen, selfOnly })
  }
  return result
}
