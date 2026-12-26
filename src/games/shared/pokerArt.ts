/** 纸牌绘制坐标为 70 × 98。手写字和花色均为绝对路径，不依赖设备的字体或 emoji。 */
export const rankInk: Record<string, string> = {
  '2': 'M0 4 C3 -3 13 -1 10 6 Q9 9 0 16 Q7 15 11 16',
  '3': 'M1 2 C8 -3 15 3 5 7 C17 7 11 20 0 15',
  '4': 'M8 0 L0 11 12 11 M9 1 L8.7 16',
  '5': 'M11 0 L2 .5 1 7 C15 2 14 21 0 15',
  '6': 'M10 1 C2 -3 -5 16 6 16 C14 16 12 4 4 7 L1 9',
  '7': 'M0 1 L11 0 Q7 6 3 16 M3 8 L9 8',
  '8': 'M6 8 C-8 3 9 -5 11 3 C11 7 -1 8 0 13 C1 19 14 17 11 11 Q10 9 6 8',
  '9': 'M10 7 C6 12 -2 9 1 3 C5 -4 14 1 10 11 Q7 18 2 15',
  T: 'M-2 4 L1 0 .7 16 M-2 16 L3 16 M10 0 C4 -1 4 15 9 16 C15 17 16 0 10 0',
  J: 'M3 0 L12 0 M9 0 Q10 11 8 14 Q5 18 0 14',
  Q: 'M5.7 0 C-1 -1 -3 15 5 15 C14 15 14 0 5.7 0 M6 11 L12 17',
  K: 'M1 0 L.5 16 M11 0 L1 9 M5 6 L12 16',
  A: 'M-.6 16 Q3 5 6 0 L12 16 M2 11 L10 10',
  X1: 'M6 0 L6 14 4 15 M1 6 L-1 11 M11 6 L13 11',
  X2: 'M0 6 L12 5 M6 0 Q7 11 0 15 M6 6 Q8 12 12 15',
}
export const suitInk: Record<string, string> = {
  H: 'M0 9 C-4 5 -11 1 -9 -5 Q-6 -12 0 -6 C5 -13 12 -6 9 -1 Q8 2 0 9Z',
  S: 'M0 -10 C-4 -5 -13 1 -8 5 Q-5 8 -1 5 L-3 10 3 10 1 5 Q6 8 9 4 C12 0 4 -6 0 -10Z',
  D: 'M0 -11 Q4 -5 9 0 Q4 5 0 11 Q-3 6 -9 0 Q-4 -5 0 -11Z',
  C: 'M-4 -2 C-11 -12 11 -12 4 -2 C14 -4 11 12 1 5 L3 10 -3 10 -1 5 C-11 12 -14 -4 -4 -2Z',
}

// 按点数排好牌心。上下两半中的花色相对，中央单个花色始终正向。
function pipRows(n: number) {
  const marks: string[] = []
  function put(x: number, y: number, size: number) {
    marks.push(`translate(${x} ${y}) scale(${y > 49 ? -size : size})`)
  }
  if (n <= 3) {
    put(35, 23, .75)
    put(35, 75, .75)
  } else {
    const rows = n <= 5 ? [21, 77] : n <= 8 ? [21, 49, 77] : [16, 38, 60, 82]
    for (const y of rows) for (const x of [28.4, 41.6]) put(x, y, n >= 9 ? .51 : .59)
  }
  if (n % 2 && n !== 7) put(35, 49, n === 9 ? .5 : .65)
  if (n === 7 || n === 8) put(35, 34, .55)
  if (n === 8) put(35, 63, .55)
  if (n === 10) { put(35, 27, .55); put(35, 71, .55) }
  return marks
}

export const spots: Record<string, string[]> = Object.fromEntries(
  Array.from({ length: 9 }, (_, i) => [i === 8 ? 'T' : String(i + 2), pipRows(i + 2)]),
)
