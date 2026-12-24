/**
 * 封面里客串的方糖藏在哪儿，以及这台设备上找到了哪几只。
 *
 * 位置是占整张画的比例：x、y 是中心，r 是半径（按画宽算）。重画封面时一起改，tests/unit/cover-cameo.test.ts 会对着 SVG 核一遍。
 */
import { gameById } from '../../../games/catalog'
import { readBox, writeBox } from '../../../utils/localBox'

export interface Cameo { x: number; y: number; r: number }
export const COVER_W = 220, COVER_H = 130
/** 按画布坐标写，好和 SVG 对着看 */
const at = (x: number, y: number, r: number): Cameo => ({ x: x / COVER_W, y: y / COVER_H, r: r / COVER_W })

export const CAMEOS: Readonly<Record<string, Cameo>> = {
  /** 最右边那张贵族画像 */
  splendor: at(178, 34, 11),
  /** 右下角的小船，船舷后面探头 */
  catan: at(188, 98, 9),
  /** 圆桌最右边，混在三个骑士里 */
  avalon: at(181, 62, 12),
  /** 电视里的像素小人 */
  nes: at(102, 56, 13),
  /** 狮身猫面像 */
  duel: at(63, 87, 12),
  /** 右边音箱的喇叭 */
  beat: at(188, 79, 12),
  /** 树洞里 */
  wingspan: at(190, 58, 11),
  /** 远处那块台子后面 */
  jump: at(193, 24, 11),
}
export const cameoOf = (id: string): Cameo | null => (Object.hasOwn(CAMEOS, id) ? CAMEOS[id]! : null)
/** 要找齐的几只。只算有开局页的：节拍器是桌面小玩具，点开直接就用，那只方糖没有地方可点，算进来就永远集不齐 */
export const HUNT = Object.keys(CAMEOS).filter((id) => gameById(id))

/** 手指按不准那么小的一张脸，至少给到 40px 宽 */
const REACH = 20
/** 封面按 object-fit: cover 铺在 box 里时，方糖落在屏幕上的哪儿 */
export function placeOf(cameo: Cameo, box: { left: number; top: number; width: number; height: number }) {
  const scale = Math.max(box.width / COVER_W, box.height / COVER_H)
  return { x: box.left + box.width / 2 + (cameo.x - .5) * COVER_W * scale, y: box.top + box.height / 2 + (cameo.y - .5) * COVER_H * scale, r: Math.max(REACH, cameo.r * COVER_W * scale) }
}
export function hits(cameo: Cameo, box: Parameters<typeof placeOf>[1], x: number, y: number) {
  const spot = placeOf(cameo, box)
  return Math.hypot(x - spot.x, y - spot.y) <= spot.r
}

const KEY = 'fz_cameo'
/** 找到过的，去掉重复和不认识的 */
export const readSpotted = () => readBox(KEY, (saved) => (Array.isArray(saved) ? HUNT.filter((id) => saved.includes(id)) : []))
/** 记下找到了这一只。只有刚好集齐的那一次返回 true */
export function spot(id: string): boolean {
  const old = readSpotted()
  if (!HUNT.includes(id) || old.includes(id)) return false
  return writeBox(KEY, [...old, id]) && old.length + 1 === HUNT.length
}
