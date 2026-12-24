/** 像素冰箱贴的编码：每格一个字符，「.」是透明，其余依次是调色盘的下标。和后端 note_media.py 对应。 */
import type { NoteArt } from '../../api/life'
import { PALETTES, render, SIZES, type PaletteId } from '../toys/pixel'

const CODE = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
export const encodeArt = (cells: Int16Array, size: number, palette: PaletteId): NoteArt => ({ size, palette, cells: Array.from(cells, (c) => (c < 0 ? '.' : CODE[c] ?? '.')).join('') })
export function decodeArt(art: NoteArt): { cells: Int16Array; colors: string[]; size: number } | null {
  const palette = PALETTES[art.palette as PaletteId]
  if (!palette || !(SIZES as readonly number[]).includes(art.size) || art.cells.length !== art.size ** 2) return null
  return { size: art.size, colors: palette.colors, cells: Int16Array.from(art.cells, (c) => CODE.indexOf(c)) }
}
const drawn = new Map<string, string>()
/** 画成图片地址；同一张只画一次。认不出来的返回空串 */
export function artUrl(art: NoteArt | null | undefined): string {
  if (!art) return ''
  const key = `${art.palette}:${art.cells}`
  let url = drawn.get(key)
  if (url === undefined) {
    const data = decodeArt(art)
    try { url = data ? render(data.cells, data.size, data.colors, 192).toDataURL('image/png') : '' } catch { url = '' }
    if (drawn.size > 80) drawn.clear()
    drawn.set(key, url)
  }
  return url
}
