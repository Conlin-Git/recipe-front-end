// 输入是去除刘海、胶囊和底部手势区后的桌面。屏宽只用于计算 14 张牌的目标宽度。
// 微信 Canvas 和浏览器都按 CSS 像素计量，不能再乘设备像素比。
// 消掉减法产生的浮点尾数，避免小游戏把 1e-15px 当作减法。
const px = (n: number) => Math.round(n * 10000) / 10000 + 'px'
const clamp = (min: number, v: number, max: number) => Math.max(min, Math.min(v, max))
const size = (w: number, h: number) => ({ width: px(w), height: px(h) })
const rect = (x: number, y: number, w: number, h: number) => ({ left: px(x), top: px(y), ...size(w, h) })

export function landscapeLayout(w: number, h: number, screenW: number, screenH: number, slots: number, plays: number, responses: number) {
  const pad = clamp(4, h * .016, 9)
  const gap = clamp(1, h * .004, 2)
  const drawGap = 12, lift = 16
  // 每副碰杠归还三张手牌的位置。摸牌槽始终留在原地，等待时不会重新分摊牌宽。
  const target = Math.min(w - 2 * pad, screenW * .86)
  const tile = Math.min((target - 12 * gap - drawGap) / 14, h * .165)
  const span = 14 * tile + 12 * gap + drawGap
  const hand = tile * 1.38
  const rackY = h - Math.max(7, pad) - hand
  const rackX = (w + span) / 2 - (tile + gap) * slots - drawGap + 2 * gap
  const rack = {
    ...rect(rackX, rackY, (tile + gap) * slots - gap, hand),
    gap: px(gap), gridTemplateColumns: 'repeat(' + slots + ', minmax(0, 1fr))',
  }
  const button = clamp(44, h * .12, 50)
  // 吃牌最多有三个顺子可选。保留独立热区，过、胡、杠、碰在同一行。
  const columns = responses > 4 ? 4 : responses > 2 && w < 600 ? 2 : plays >= 3 ? Math.ceil(plays / 2) : 0
  const rowGap = gap * 1.65
  const controlsW = Math.max(w * .25 - pad, (responses ? 40 : 58) * columns + (columns - 1) * rowGap)
  const controlsH = columns ? 2 * button + rowGap : button
  const actionY = rackY - lift - controlsH - pad
  const badge = clamp(24, h * .079, 34)
  const header = clamp(36, h * .11, 44)
  const sideY = Math.max(header + button + pad, h * .25)
  const sideW = Math.min(w * .235, h * .38)
  const groupW = Math.min(w * .25, h * .49)
  const backW = clamp(24, h * .072, 28)
  const backH = hand * .45
  const acrossY = header + gap * 2

  function seat(pos: string, melds: number, count: number) {
    const right = pos === 'right'
    if (right || pos === 'left') {
      const top = right && columns ? header + pad : sideY
      const groupY = top + badge + pad
      const floor = right ? actionY : rackY - lift - pad - badge
      const backY = groupY + Math.max(0, (floor - groupY - backW * 1.38) / 2)
      const available = floor - groupY - pad - 2 * gap * (melds - 1)
      const setW = groupW - backW - pad
      const small = Math.min(hand * .65, Math.max(1, available) / Math.max(1, melds), setW * 1.38 / 4)
      return {
        place: rect(right ? w - pad - sideW : pad, top, sideW, badge),
        stack: rect(right ? w - pad - backW : pad, backY, backW, backW * 1.38),
        sets: { ...rect(right ? w - pad - groupW : 2 * pad + backW, groupY, setW, small * melds + 2 * gap * (melds - 1)), gap: px(2 * gap) },
        micro: size(small / 1.38, small),
      }
    }
    if (pos === 'self') {
      const setW = Math.max(0, rackX - (w - span) / 2 - pad)
      const small = Math.min(hand * .76, (setW - pad * (melds - 1)) * 1.38 / (4 * Math.max(melds, 1)))
      return {
        place: rect(pad, rackY - lift - pad - badge, sideW, badge),
        sets: { ...rect((w - span) / 2, rackY, setW, hand), gap: px(pad) },
        micro: size(small / 1.38, small),
      }
    }
    const back = Math.min(backH / 1.38, (w * .49 - pad * melds) / Math.max(1, count + 4 * melds))
    const stackW = back * count
    const setW = (back * 4 + pad) * melds
    const start = (w - stackW - setW) / 2
    return {
      place: rect(w * .39, (header - badge) / 2, w * .22, badge),
      stack: rect(start + setW, acrossY, stackW, backH),
      sets: { ...rect(start, acrossY, Math.max(0, setW - pad), backH), gap: px(pad) },
      micro: size(back * .9, backH * .9),
    }
  }

  // 四条牌河围绕风向盘，左右按自己的六列排。弃牌增多只缩小本区，保留全部历史。
  const riverW = w * .48
  const bottom = rackY - lift - pad
  const top = acrossY + backH + pad
  const riverH = Math.min(screenH * .45, bottom - top)
  const centre = clamp(top + riverH / 2, h / 2, bottom - riverH / 2)
  const box = Math.min(riverH * .31, riverW * .19)
  const lanes = rect((w - riverW) / 2, centre - riverH / 2, riverW, riverH)
  const middle = rect((riverW - box) / 2, (riverH - box) / 2, box, box)
  function river(pos: string, count: number) {
    const flank = pos === 'left' || pos === 'right'
    const rows = Math.max(1, Math.ceil(count / 6))
    const inset = pos === 'right' && columns ? Math.max(0, controlsW + 2 * pad - (w - riverW) / 2) : 0
    const maxW = flank ? (riverW - box) / 2 - pad - inset : riverW * .48
    const maxH = flank ? box : (riverH - box) / 2 - pad
    const tw = Math.min((maxW - 5 * gap) / 6, (maxH - (rows - 1) * rowGap) * .74 / rows)
    const rw = tw * 6 + 5 * gap, rh = tw / .74 * rows + rowGap * (rows - 1)
    const x = flank ? (pos === 'left' ? 0 : riverW - rw - inset) : (riverW - rw) / 2
    const y = flank ? (riverH - rh) / 2 : pos === 'self' ? (riverH + box) / 2 + pad : (riverH - box) / 2 - pad - rh
    return { ...rect(x, y, rw, rh), gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: px(rowGap) + ' ' + px(gap) }
  }
  return {
    hand, rack, seat, lanes, river, middle, header,
    playMarks: !columns || controlsW / columns >= 78,
    drawn: px(drawGap - gap), lift: px(-lift),
    rail: rect(pad, actionY, w - 2 * pad, controlsH),
    controls: columns ? size(controlsW, controlsH) : undefined,
    grid: columns ? { gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))', gap: px(rowGap) } : undefined,
    prompt: { left: px(pad), top: px(header + 2), width: px(w * .25 - pad) },
    sample: size(box * .62, box * .84),
  }
}
