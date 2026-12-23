/** 48 块地块与六种地形。编号从小到大越来越抢手：皇冠多的地块编号大，拿了它下一轮就得后动。 */
export const TERRAINS = ['麦田', '森林', '湖泊', '草地', '沼泽', '矿山'] as const
/** 地形下标，对应 TERRAINS；城堡另用 CASTLE 表示 */
export type Terrain = 0 | 1 | 2 | 3 | 4 | 5
export const CASTLE = 6
export interface Half { kind: Terrain; crowns: number }
export interface Domino { id: number; halves: readonly [Half, Half] }

/** 每块两格，字母是地形（W 麦 F 林 L 湖 G 草 S 沼 M 矿），数字是皇冠数，不写为 0 */
const TABLE = `
  W-W W-W F-F F-F F-F F-F L-L L-L L-L G-G G-G S-S
  W-F W-L W-G W-S F-L F-G
  W1-F W1-L W1-G W1-S W1-M F1-W F1-W F1-W F1-W F1-L F1-G
  L1-W L1-W L1-F L1-F L1-F L1-F
  W-G1 L-G1 W-S1 G-S1 M1-W W-G2 L-G2 W-S2 G-S2 M2-W S-M2 S-M2 W-M3`

const half = (code: string): Half => ({ kind: 'WFLGSM'.indexOf(code[0]!) as Terrain, crowns: Number(code[1] ?? 0) })
export const DOMINOES: readonly Domino[] = TABLE.trim().split(/\s+/).map((pair, i) => {
  const [a, b] = pair.split('-') as [string, string]
  return { id: i + 1, halves: [half(a), half(b)] }
})
export const dominoOf = (id: number) => DOMINOES[id - 1]!
export const isDomino = (id: unknown): id is number => Number.isInteger(id) && (id as number) >= 1 && (id as number) <= DOMINOES.length
/** 「麦田·湖泊（1 冠）」 */
export function dominoName(id: number) {
  const [a, b] = dominoOf(id).halves, crowns = a.crowns + b.crowns
  return `${a.kind === b.kind ? `双${TERRAINS[a.kind]}` : `${TERRAINS[a.kind]}配${TERRAINS[b.kind]}`}${crowns ? `（${crowns} 冠）` : ''}`
}
