import type { Explained } from '../core/registry'
import type { Seat } from '../core/types'
import { likeliest, master } from './ai'
import { COLOR_NAMES, conceal, faceName, gapsFor, relayColor, relayStuck, tileName, type DavinciAction, type DavinciState } from './rules'

const percent = (p: number) => (p > 0.995 ? '可以确定' : `把握大约 ${Math.max(1, Math.round(p * 100))}%`)
const spot = (at: number, length: number) => (at <= 0 ? '最左边' : at >= length ? '最右边' : `第 ${at + 1} 位`)

/** 复盘时拿到的是完整局面，推理前先按出手的人能看到的脱敏。viewer 有值时是在用别人的视角复盘：看不到他手里的牌，理由就不替他说 */
export function explain(full: DavinciState, seat: Seat, a: DavinciAction, viewer?: Seat): Explained {
  const s = conceal(full, seat)
  if (viewer !== undefined) switch (a.type) {
    case 'ready': return { text: '就绪' }
    case 'guess': { const tile = s.rows[a.to]?.[a.at]; return { text: tile ? `猜 @${a.to} 的第 ${a.at + 1} 块是${tileName(tile.c, a.n)}` : `猜 @${a.to} 的牌是 ${faceName(a.n)}` } }
    case 'stop': return { text: '停手' }
    case 'place': return { text: `把${s.drawn?.up ? '亮出的' : '新'}牌插到${spot(a.at, s.rows[seat]!.length)}` }
  }
  switch (a.type) {
    case 'ready': return { text: a.at.length ? `百搭放在${a.at.map((at) => `第 ${at + 1} 位`).join('和')}，就绪` : '就绪', why: a.at.length ? '放在这里最不容易被看出来' : undefined, targets: ['.davinci .go-ready', '.davinci .own .tray'] }
    case 'draw': {
      const other = s.left[1 - a.c]
      return { text: `抽一块${COLOR_NAMES[a.c]}牌`, why: other ? `${COLOR_NAMES[a.c]}牌插进你的牌列后更难被猜中` : `${COLOR_NAMES[1 - a.c]}牌已经抽完了`, targets: [`.davinci [data-pool="${a.c}"]`] }
    }
    case 'guess': {
      const tile = s.rows[a.to]?.[a.at]
      if (!tile) return { text: `猜 @${a.to} 的牌是 ${faceName(a.n)}` }
      const slot = master(s, seat).find((x) => x.k === tile.k), p = slot?.p[a.n] ?? 0
      const rest = slot?.p.filter((x) => x > 0).length ?? 0
      return {
        text: `猜 @${a.to} 的第 ${a.at + 1} 块是${tileName(tile.c, a.n)}`,
        why: p > 0 ? (rest > 1 ? `这块还有 ${rest} 种可能，${percent(p)}` : '其他数字都已经排除') : '这个数字对不上已知的牌，像是在虚张声势',
        targets: [`.davinci [data-tile="${tile.k}"]`],
      }
    }
    case 'stop': {
      if (relayStuck(s)) return { text: '停手', why: `接力要猜${COLOR_NAMES[relayColor(s)!]}牌，对手已经没有这个颜色的暗牌了`, targets: ['.davinci .go-stop'] }
      const must = relayColor(s), slots = master(s, seat).filter((x) => must === null || x.c === must), next = slots.length ? likeliest(slots).p : 0
      return { text: '停手', why: s.drawn ? `再猜一块${percent(next)}，先把新牌藏好更稳` : `再猜一块${percent(next)}，猜错要亮自己的牌`, targets: ['.davinci .go-stop'] }
    }
    case 'place': {
      const row = s.rows[seat]!, only = !!s.drawn && gapsFor(row, s.drawn).length === 1
      return { text: `把${s.drawn?.up ? '亮出的' : '新'}牌插到${spot(a.at, row.length)}`, why: only ? '从小到大只有这里放得下' : '放在这里暴露的信息最少', targets: [`.davinci [data-gap="${a.at}"]`] }
    }
    case 'showDrawn': return { text: '亮新牌，保留移花接木次数' }
    case 'reveal': {
      const tile = s.rows[seat]?.[a.at]
      return { text: `亮出自己的第 ${a.at + 1} 块${tile ? `，${tileName(tile.c, tile.n)}` : ''}`, why: '亮这一块，剩下的暗牌最不容易被推出来', targets: tile ? [`.davinci [data-tile="${tile.k}"]`] : [] }
    }
  }
}
