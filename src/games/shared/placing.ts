/** 摆放拼块的界面状态：朝向、位置、能不能放。拖拽和点击共用，拼块永远贴在棋盘内，不会拖出边界。 */
import { computed, ref, watch } from 'vue'
import { moveTo, orient, sizeOf, type Cell, type Shape } from './polyomino'

export function usePlacing(options: { shape: () => Shape | null; h: number; w: number; legal: (cells: Cell[]) => boolean }) {
  const turn = ref(0)
  const flipped = ref(false)
  /** 光标所指的格子；null 表示还没有放到棋盘上 */
  const anchor = ref<Cell | null>(null)
  const cells = computed(() => { const s = options.shape(); return s ? orient(s, { turn: turn.value, flipped: flipped.value }) : [] })
  /** 拼块中心对着光标，再收回棋盘内 */
  const origin = computed<Cell | null>(() => {
    if (!anchor.value || !cells.value.length) return null
    const { h, w } = sizeOf(cells.value)
    const clamp = (v: number, top: number) => Math.min(top, Math.max(0, v))
    return [clamp(anchor.value[0] - Math.floor((h - 1) / 2), options.h - h), clamp(anchor.value[1] - Math.floor((w - 1) / 2), options.w - w)]
  })
  const placed = computed(() => (origin.value ? moveTo(cells.value, origin.value[0], origin.value[1]) : []))
  const legal = computed(() => placed.value.length > 0 && options.legal(placed.value))
  const reset = () => { turn.value = 0; flipped.value = false; anchor.value = null }
  // 换了一块就从头摆起
  watch(options.shape, (now, old) => { if (now !== old) reset() })
  return {
    turn, flipped, anchor, cells, origin, placed, legal, reset,
    rotate: (step = 1) => { turn.value = (turn.value + step + 4) % 4 },
    mirror: () => { flipped.value = !flipped.value },
    aim: (row: number, col: number) => { anchor.value = [row, col] },
    /** 直接套用一个已知的放法，例如 AI 提示或点了高亮的落点 */
    apply: (p: { turn: number; flipped: boolean; row: number; col: number }) => {
      turn.value = p.turn; flipped.value = p.flipped
      const s = options.shape()
      if (!s) return
      const { h, w } = sizeOf(orient(s, p))
      anchor.value = [p.row + Math.floor((h - 1) / 2), p.col + Math.floor((w - 1) / 2)]
    },
  }
}
