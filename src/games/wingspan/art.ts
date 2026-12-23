/** 参数化画鸟：48 种鸟各一组体型、喙、尾、冠羽与配色，由同一套几何算出路径。画布 400×300。 */
export type Beak = 'short' | 'thin' | 'hook' | 'dagger' | 'flat' | 'up' | 'down'
export type Tail = 'short' | 'mid' | 'long' | 'fork' | 'fan' | 'ribbon'
export type Crest = 'none' | 'tuft' | 'fan' | 'ears' | 'plume' | 'crown'
export type Pose = 'perch' | 'stand' | 'swim'
export interface Look {
  pose: Pose
  /** 身长、身高、身体上仰角度 */
  body: [len: number, high: number, tilt: number]
  /** 头半径、脖子长度 */
  head: [r: number, neck: number]
  beak: [Beak, number, string]
  tail: [Tail, number, string]
  crest: [Crest, string]
  /** 腿长与颜色 */
  legs: [number, string]
  back: string; belly: string; wing: string; tip: string; face: string
  cap?: string; throat?: string; mask?: string; cheek?: string; spots?: string; bars?: string; ring?: string; eye?: string
}
const L = (pose: Pose, body: Look['body'], head: Look['head'], beak: Look['beak'], tail: Look['tail'], crest: Look['crest'], legs: Look['legs'], [back, belly, wing, tip, face]: [string, string, string, string, string], extra: Partial<Look> = {}): Look => ({ pose, body, head, beak, tail, crest, legs, back, belly, wing, tip, face, ...extra })
const NONE: Look['crest'] = ['none', '']

/** 顺序与 data.ts 的 BIRDS 一致 */
export const LOOKS: Look[] = [
  /* 白头鹎 */ L('perch', [104, 66, 26], [27, 0], ['short', 17, '#2b2b2b'], ['mid', 62, '#6f7a3c'], ['tuft', '#fbfaf5'], [20, '#3a3532'], ['#8a9455', '#e9e7dc', '#7d8a3f', '#5b672b', '#23262a'], { cap: '#fbfaf5', throat: '#fbfaf5' }),
  /* 灰喜鹊 */ L('perch', [112, 62, 18], [28, 0], ['short', 20, '#20242a'], ['long', 128, '#6aa5cf'], NONE, [24, '#20242a'], ['#b9ada3', '#e8e2da', '#79b2da', '#4d8dbd', '#1d2127'], { throat: '#f3efe8' }),
  /* 红嘴蓝鹊 */ L('perch', [112, 62, 20], [28, 0], ['short', 24, '#d9402b'], ['ribbon', 160, '#4d86c6'], NONE, [24, '#d9402b'], ['#5b8fc9', '#eef1f4', '#3f77b9', '#2b5a94', '#15181d'], { cap: '#c9d8e6' }),
  /* 大斑啄木鸟 */ L('perch', [106, 62, 52], [28, 0], ['dagger', 30, '#3a4048'], ['mid', 52, '#1c1f24'], NONE, [16, '#5b5f66'], ['#1d2025', '#efe6d4', '#22252b', '#15171b', '#f2ead9'], { cap: '#c9302c', bars: '#f5f1e8', mask: '#1d2025' }),
  /* 星鸦 */ L('perch', [116, 68, 20], [30, 0], ['dagger', 34, '#26211d'], ['mid', 54, '#2a241f'], NONE, [22, '#26211d'], ['#6b4c36', '#7a583f', '#2f2822', '#1b1714', '#6b4c36'], { spots: '#f3eadb' }),
  /* 太平鸟 */ L('perch', [104, 68, 30], [28, 0], ['short', 16, '#2b2725'], ['mid', 50, '#8f8a86'], ['plume', '#c08a63'], [18, '#332e2b'], ['#b99a84', '#d8c3b1', '#8f8a86', '#e7b93a', '#c08a63'], { mask: '#241f1d', throat: '#241f1d' }),
  /* 寿带 */ L('perch', [88, 54, 26], [27, 0], ['short', 19, '#4079b5'], ['ribbon', 172, '#b5542c'], ['plume', '#1c2a44'], [18, '#4a5a6a'], ['#b5542c', '#f3efe9', '#a64822', '#7d3415', '#1c2a44'], { ring: '#5b9bd8' }),
  /* 黄腰柳莺 */ L('perch', [82, 54, 22], [25, 0], ['thin', 14, '#3b3a30'], ['short', 38, '#6d7a3a'], NONE, [18, '#6b5a3c'], ['#94a24b', '#f1f0dd', '#75843b', '#e9e19a', '#a9b45c'], { cap: '#5d6b30', bars: '#f0e58a', mask: '#4f5a2a' }),
  /* 雕鸮 */ L('perch', [128, 104, 64], [44, 0], ['hook', 15, '#2b2522'], ['short', 44, '#7a5530'], ['ears', '#5a3d22'], [12, '#b98a4e'], ['#a5753f', '#d9ac6c', '#7a5530', '#4b331d', '#c48f52'], { spots: '#4b331d', eye: '#f08a1d', ring: '#5a3d22' }),
  /* 苍鹰 */ L('perch', [126, 78, 50], [30, 0], ['hook', 17, '#3a3f46'], ['mid', 78, '#5f6b77'], NONE, [16, '#e0b63a'], ['#61707e', '#e8e9e8', '#54626f', '#38434e', '#4d5a67'], { bars: '#a4adb5', mask: '#2f3943', eye: '#e4502b' }),
  /* 红腹锦鸡 */ L('stand', [116, 68, 10], [26, 10], ['short', 16, '#d9b04a'], ['ribbon', 170, '#a4742c'], ['plume', '#f2bd2c'], [40, '#d3a53e'], ['#e8a823', '#c9271f', '#28567e', '#7a2a1c', '#f2bd2c'], { throat: '#e08a24', bars: '#1e3f5c' }),
  /* 大山雀 */ L('perch', [88, 58, 24], [27, 0], ['short', 14, '#23262a'], ['mid', 50, '#54697a'], NONE, [18, '#4a5560'], ['#8b9a62', '#eceee6', '#6b8496', '#3d5160', '#16191d'], { cheek: '#fdfdfb', bars: '#f2f4f2', throat: '#16191d' }),
  /* 喜鹊 */ L('perch', [116, 68, 18], [30, 0], ['short', 24, '#16181c'], ['long', 122, '#1f5a63'], NONE, [26, '#16181c'], ['#16181c', '#fbfbf9', '#fbfbf9', '#23508a', '#16181c'], { throat: '#16181c' }),
  /* 乌鸫 */ L('stand', [112, 64, 18], [28, 0], ['short', 24, '#eda621'], ['mid', 74, '#1b1b1e'], NONE, [30, '#5b4a35'], ['#26262a', '#2f2f34', '#1f1f23', '#141417', '#26262a'], { ring: '#eda621' }),
  /* 北红尾鸲 */ L('perch', [86, 56, 28], [26, 0], ['thin', 14, '#1b1b1d'], ['mid', 58, '#d8641c'], NONE, [20, '#1b1b1d'], ['#4a4745', '#e2741f', '#2c2927', '#f8f4ea', '#1a1a1c'], { cap: '#c2c6c8', throat: '#1a1a1c' }),
  /* 长耳鸮 */ L('perch', [116, 84, 66], [38, 0], ['hook', 12, '#3a322c'], ['short', 40, '#8d6a3f'], ['ears', '#4e3a24'], [12, '#c9a06a'], ['#a27e4d', '#d7b57e', '#83623a', '#53401f', '#d99f58'], { spots: '#4e3a24', eye: '#f2902a', ring: '#e9c691' }),
  /* 渡鸦 */ L('stand', [134, 78, 20], [34, 0], ['dagger', 38, '#15161a'], ['mid', 74, '#17181d'], NONE, [32, '#15161a'], ['#23252d', '#2a2c36', '#1b1d25', '#3a4260', '#23252d'], { throat: '#1a1b21' }),
  /* 绿孔雀 */ L('stand', [128, 72, 14], [22, 66], ['short', 16, '#6b6a5a'], ['fan', 150, '#2f7f55'], ['crown', '#2f8f6a'], [54, '#7a7361'], ['#2f8a5c', '#1f6f63', '#2b5b86', '#a8763a', '#2a8f78'], { cheek: '#e8c33f', spots: '#c79a34' }),
  /* 麻雀 */ L('perch', [84, 58, 20], [27, 0], ['short', 13, '#2c2724'], ['short', 44, '#7a5b3c'], NONE, [18, '#a8795a'], ['#a57a4c', '#e6ddcd', '#8a6239', '#5a3f25', '#f1ebdf'], { cap: '#7d3f24', throat: '#1f1b19', bars: '#f0e6d2', cheek: '#2a2522' }),
  /* 戴胜 */ L('stand', [104, 58, 14], [25, 6], ['down', 50, '#3b332d'], ['mid', 62, '#1f1c1a'], ['fan', '#e29a55'], [22, '#5b5048'], ['#dc9a62', '#eec39a', '#23201e', '#23201e', '#dc9a62'], { bars: '#f8f3e9' }),
  /* 珠颈斑鸠 */ L('stand', [122, 70, 12], [25, 8], ['thin', 18, '#4a4442'], ['mid', 84, '#6f625a'], NONE, [22, '#b34a4a'], ['#a08a7c', '#d3a9a2', '#8d7768', '#5c4e45', '#b7a8a8'], { spots: '#f6f2ec', eye: '#e08a3a' }),
  /* 环颈雉 */ L('stand', [128, 74, 14], [27, 20], ['short', 17, '#d8cfae'], ['long', 150, '#a87a45'], ['ears', '#1c5b46'], [44, '#8a8172'], ['#b5652a', '#8d3b1c', '#b98f5c', '#6d4423', '#1f6a52'], { cheek: '#cf2f2a', throat: '#f7f5ef', spots: '#3a2213' }),
  /* 云雀 */ L('stand', [94, 54, 16], [25, 0], ['thin', 16, '#6b5a45'], ['short', 48, '#8a6f4d'], ['tuft', '#9c7f58'], [24, '#b08d68'], ['#ab8c61', '#f1e8d6', '#8f7149', '#5b4529', '#c1a376'], { spots: '#6b5233' }),
  /* 大鸨 */ L('stand', [146, 88, 10], [27, 62], ['short', 20, '#8d8b80'], ['fan', 76, '#c08850'], NONE, [66, '#7d7566'], ['#bf8a4f', '#fbf9f4', '#f0ebe0', '#6b4a28', '#aab1b8'], { bars: '#2a2018', throat: '#c98d5c' }),
  /* 红隼 */ L('perch', [106, 62, 52], [27, 0], ['hook', 14, '#4a5158'], ['mid', 80, '#8d9aa8'], NONE, [14, '#e5b93a'], ['#b8683a', '#edd2a8', '#a85a2f', '#2b2a2c', '#93a1ae'], { spots: '#3a2620', mask: '#3a3f45' }),
  /* 纵纹腹小鸮 */ L('perch', [94, 80, 66], [38, 0], ['hook', 12, '#c9bd80'], ['short', 32, '#7d6348'], NONE, [16, '#d3c3a3'], ['#8d7153', '#eee5d2', '#775d42', '#4f3b28', '#9f8465'], { spots: '#f6eedb', eye: '#f4cc2f', ring: '#f1e9d8' }),
  /* 金雕 */ L('perch', [150, 94, 48], [33, 6], ['hook', 23, '#3a3a3e'], ['mid', 70, '#3d2a1b'], NONE, [16, '#e6b32e'], ['#5a3d26', '#4a3220', '#4b3320', '#2a1c11', '#b98236'], { cap: '#d09a45', bars: '#6d4c30' }),
  /* 蓝喉蜂虎 */ L('perch', [98, 54, 36], [25, 0], ['down', 36, '#1e2023'], ['ribbon', 84, '#4aa3c7'], NONE, [12, '#4a4440'], ['#7a3722', '#b9dca0', '#3f9a72', '#2b7a8a', '#7a3722'], { throat: '#2f86cf', mask: '#17191c', eye: '#c8352b' }),
  /* 家燕 */ L('perch', [92, 46, 22], [24, 0], ['short', 11, '#1b1c20'], ['fork', 108, '#1d2c50'], NONE, [10, '#2b2b2e'], ['#22345f', '#f5eee2', '#1d2c50', '#111a30', '#22345f'], { throat: '#b5442a' }),
  /* 牛背鹭 */ L('stand', [112, 62, 22], [23, 46], ['dagger', 32, '#eda83a'], ['short', 34, '#f7f5ef'], ['plume', '#e6a45c'], [66, '#4b4a3c'], ['#f6e2c4', '#fdfcf9', '#fbfaf6', '#ece7dc', '#e9b06e'], { cap: '#e3a057' }),
  /* 普通楼燕 */ L('perch', [98, 42, 14], [23, 0], ['short', 8, '#1d1a18'], ['fork', 66, '#352c26'], NONE, [6, '#3a322c'], ['#443830', '#51443a', '#2f2621', '#1e1815', '#443830'], { throat: '#e6ded2' }),
  /* 大杜鹃 */ L('perch', [110, 58, 14], [25, 0], ['thin', 20, '#5b5a3a'], ['long', 104, '#5c656e'], NONE, [14, '#e2b434'], ['#8b97a2', '#f4f4f1', '#6f7b86', '#454e57', '#96a2ac'], { bars: '#4d565e', ring: '#eec12f', eye: '#eec12f' }),
  /* 黑鸢 */ L('perch', [140, 80, 44], [30, 0], ['hook', 18, '#3a3d42'], ['fork', 96, '#6d4c32'], NONE, [14, '#d9b844'], ['#6b4b33', '#87634a', '#59402b', '#33241a', '#a48a72'], { mask: '#3a2b20', bars: '#8f6d4f' }),
  /* 夜鹭 */ L('stand', [122, 78, 34], [32, 14], ['dagger', 38, '#23272b'], ['short', 30, '#a8b2b9'], ['plume', '#fdfdfb'], [42, '#dcc65b'], ['#26343f', '#eef0ee', '#a3aeb6', '#87949d', '#26343f'], { eye: '#c8302a', throat: '#fbfbf9' }),
  /* 朱鹮 */ L('stand', [124, 72, 18], [26, 50], ['down', 66, '#26221f'], ['short', 40, '#f3c3b4'], ['plume', '#fbf4ef'], [58, '#c1402f'], ['#fbf1ec', '#fdf8f5', '#f6d3c7', '#eb9f8b', '#cf3b2c'], { eye: '#e8a13a' }),
  /* 鸳鸯 */ L('swim', [136, 72, 6], [32, 12], ['flat', 24, '#d0412f'], ['short', 38, '#5a4634'], ['plume', '#2f7f62'], [0, '#d8903a'], ['#6b5138', '#f0dcb4', '#d97a22', '#e9912c', '#f6efe2'], { cap: '#b5532a', cheek: '#e08a35', throat: '#6d2a4e', bars: '#fbf6ea' }),
  /* 普通翠鸟 */ L('perch', [82, 56, 34], [32, 0], ['dagger', 48, '#22252a'], ['short', 26, '#1f7fae'], NONE, [10, '#d9442f'], ['#27a3cf', '#e2802c', '#1d7e9e', '#155f7c', '#1f8fb5'], { cheek: '#e2802c', throat: '#fbf7ee', spots: '#8fdcf0' }),
  /* 苍鹭 */ L('stand', [138, 72, 28], [25, 92], ['dagger', 52, '#dba53a'], ['short', 38, '#8b98a3'], ['plume', '#20262d'], [84, '#9a8a68'], ['#97a4af', '#edf0f1', '#7f8d99', '#2f3a44', '#f7f8f7'], { cap: '#1f262d' }),
  /* 白鹭 */ L('stand', [112, 60, 28], [21, 84], ['dagger', 46, '#1f2124'], ['short', 34, '#fbfbf9'], ['plume', '#fdfdfc'], [82, '#24272a'], ['#fdfdfc', '#ffffff', '#f5f6f5', '#e3e7e8', '#fdfdfc'], { mask: '#c9d48c' }),
  /* 丹顶鹤 */ L('stand', [148, 78, 16], [23, 88], ['dagger', 44, '#9a9676'], ['fan', 60, '#1d1f22'], NONE, [84, '#2f3234'], ['#fbfbfa', '#ffffff', '#f7f8f8', '#1d1f22', '#1f2124'], { cap: '#d32a23', cheek: '#fbfbfa' }),
  /* 东方白鹳 */ L('stand', [142, 78, 20], [26, 70], ['dagger', 64, '#1c1d20'], ['short', 38, '#fafaf8'], NONE, [84, '#d2382c'], ['#fbfbf9', '#ffffff', '#23252a', '#14161a', '#fcfcfa'], { ring: '#d2382c' }),
  /* 绿头鸭 */ L('swim', [146, 72, 4], [31, 18], ['flat', 34, '#dcbc3c'], ['short', 40, '#f1efe8'], NONE, [0, '#e08430'], ['#b2aca0', '#dcd8cf', '#a39c8f', '#2f56a8', '#1c6a4c'], { throat: '#fbfaf6', spots: '#5a3626' }),
  /* 大天鹅 */ L('swim', [168, 88, 6], [27, 104], ['flat', 36, '#1d1e20'], ['short', 44, '#f6f7f7'], NONE, [0, '#1d1e20'], ['#fcfcfb', '#ffffff', '#f1f4f5', '#dfe5e8', '#fcfcfb'], { mask: '#eebf33' }),
  /* 小䴙䴘 */ L('swim', [108, 66, 4], [28, 8], ['short', 22, '#26211c'], ['short', 14, '#8a7256'], NONE, [0, '#4a4a3a'], ['#54402f', '#c4a57c', '#463527', '#2f241b', '#8c3b22'], { cap: '#2c211a', cheek: '#e9e07c', eye: '#f1e25a' }),
  /* 黑水鸡 */ L('swim', [126, 70, 8], [29, 12], ['short', 26, '#d9352a'], ['short', 34, '#f4f3ee'], NONE, [0, '#a9b23c'], ['#3f372c', '#3c434c', '#4a3f30', '#2a241c', '#262b32'], { cap: '#d9352a', bars: '#f4f3ee' }),
  /* 反嘴鹬 */ L('stand', [108, 58, 14], [25, 34], ['up', 60, '#1b1c1f'], ['short', 34, '#fbfbf9'], NONE, [82, '#8fa6b8'], ['#fbfbf9', '#ffffff', '#1c1d21', '#1c1d21', '#fbfbf9'], { cap: '#1c1d21' }),
  /* 红嘴鸥 */ L('stand', [118, 60, 12], [28, 6], ['thin', 26, '#b9302a'], ['short', 44, '#fbfbf9'], NONE, [36, '#c23a30'], ['#c1c9cf', '#fdfdfc', '#aeb8c0', '#26282c', '#4a2f24'], { ring: '#f8f6f1' }),
  /* 震旦鸦雀 */ L('perch', [84, 56, 24], [28, 0], ['hook', 15, '#e8bf3f'], ['long', 98, '#b88a58'], NONE, [18, '#d09a7a'], ['#c19a72', '#dfa886', '#a87b4a', '#f3ece0', '#cfc8bf'], { mask: '#1e1b19' }),
]

const rad = (deg: number) => (deg * Math.PI) / 180
const n = (v: number) => Math.round(v * 10) / 10
export interface Shape {
  tail: string[]; neck: string | null; neckWidth: number; body: string; belly: string; wing: string; feathers: string[]
  head: { x: number; y: number; r: number }; beak: string; beakLine: string; crest: string[]; legs: string[]; base: { x: number; y: number }
  spots: Array<{ x: number; y: number; r: number }>
}
/** 由参数算出各部件路径；鸟头朝右，站在 base 上 */
export function shapeOf(k: Look): Shape {
  const [len, high, tilt] = k.body, [r, neck] = k.head, [legs] = k.legs
  const span = high / 2, ground = k.pose === 'swim' ? 226 : 262
  const cx = 192 - (neck > 60 ? 12 : 0) + (k.tail[1] > 110 ? 26 : 0), cy = k.pose === 'swim' ? ground - span * 0.62 : ground - legs - span * (tilt > 40 ? 1.12 : 0.92)
  const a = rad(-tilt), cos = Math.cos(a), sin = Math.sin(a)
  /** 身体坐标（右为头、下为腹）转画布坐标 */
  const at = (x: number, y: number) => ({ x: cx + x * cos - y * sin, y: cy + x * sin + y * cos })
  const p = (x: number, y: number) => { const q = at(x, y); return `${n(q.x)} ${n(q.y)}` }
  const half = len / 2
  const body = `M${p(half * 0.98, -span * 0.12)} C${p(half * 0.8, -span * 1.02)} ${p(-half * 0.1, -span * 1.12)} ${p(-half * 1.02, -span * 0.1)} C${p(-half * 0.72, span * 0.72)} ${p(-half * 0.1, span * 1.12)} ${p(half * 0.36, span * 0.94)} C${p(half * 0.86, span * 0.76)} ${p(half * 1.12, span * 0.32)} ${p(half * 0.98, -span * 0.12)}Z`
  const belly = `M${p(half, span * 0.06)} C${p(half * 0.7, span * 0.1)} ${p(-half * 0.3, span * 0.3)} ${p(-half * 0.92, span * 0.06)} C${p(-half * 0.66, span * 0.76)} ${p(-half * 0.08, span * 1.1)} ${p(half * 0.36, span * 0.94)} C${p(half * 0.84, span * 0.76)} ${p(half * 1.08, span * 0.4)} ${p(half, span * 0.06)}Z`
  const wing = `M${p(half * 0.56, -span * 0.5)} C${p(half * 0.3, -span * 0.94)} ${p(-half * 0.5, -span * 0.72)} ${p(-half * 1.24, span * 0.14)} C${p(-half * 0.7, span * 0.46)} ${p(half * 0.06, span * 0.62)} ${p(half * 0.44, span * 0.2)} C${p(half * 0.62, 0)} ${p(half * 0.66, -span * 0.3)} ${p(half * 0.56, -span * 0.5)}Z`
  const feathers = [0, 1, 2].map((i) => `M${p(half * (0.18 - i * 0.2), span * (0.34 - i * 0.02))} C${p(-half * (0.2 + i * 0.12), span * (0.34 - i * 0.12))} ${p(-half * (0.6 + i * 0.05), span * (0.2 - i * 0.1))} ${p(-half * (1.02 - i * 0.03), span * (0.1 - i * 0.1))}`)
  // 头：没有脖子的紧贴身体前上方；长脖子的画成 S 形
  const root = at(half * 0.78, -span * 0.3), upright = tilt > 40
  const head = neck > 0 ? { x: root.x + 16 + neck * 0.28, y: Math.max(r + 14, root.y - r * 0.55 - neck), r } : { x: root.x + r * (upright ? 0.12 : 0.42), y: root.y - r * (upright ? 0.62 : 0.5), r }
  const neckPath = neck > 0 ? `M${n(root.x - 8)} ${n(root.y + 12)} C${n(root.x + 34)} ${n(root.y - neck * 0.1)} ${n(head.x - 34)} ${n(head.y + neck * 0.52)} ${n(head.x - 2)} ${n(head.y + 2)}` : null
  const [kind, size] = k.beak, bx = head.x + r * 0.86, by = head.y + r * 0.1, w = Math.max(5, r * 0.3)
  const beaks: Record<Beak, string> = {
    short: `M${n(bx)} ${n(by - w)} Q${n(bx + size * 0.7)} ${n(by - w * 0.6)} ${n(bx + size)} ${n(by + 1)} Q${n(bx + size * 0.5)} ${n(by + w)} ${n(bx - 1)} ${n(by + w)}Z`,
    thin: `M${n(bx)} ${n(by - w * 0.6)} L${n(bx + size)} ${n(by + 1)} L${n(bx)} ${n(by + w * 0.6)}Z`,
    hook: `M${n(bx - 3)} ${n(by - w)} Q${n(bx + size)} ${n(by - w)} ${n(bx + size * 0.86)} ${n(by + w * 1.5)} Q${n(bx + size * 0.5)} ${n(by + w * 0.5)} ${n(bx - 2)} ${n(by + w * 0.8)}Z`,
    dagger: `M${n(bx - 1)} ${n(by - w * 0.85)} L${n(bx + size)} ${n(by + 2)} L${n(bx - 2)} ${n(by + w * 0.85)}Z`,
    flat: `M${n(bx - 3)} ${n(by - w)} Q${n(bx + size * 0.4)} ${n(by - 1)} ${n(bx + size)} ${n(by + 1)} Q${n(bx + size + 4)} ${n(by + w * 0.9)} ${n(bx + size * 0.7)} ${n(by + w)} L${n(bx - 2)} ${n(by + w)}Z`,
    up: `M${n(bx)} ${n(by - w * 0.55)} Q${n(bx + size * 0.6)} ${n(by + 5)} ${n(bx + size)} ${n(by - 15)} Q${n(bx + size * 0.6)} ${n(by + 11)} ${n(bx)} ${n(by + w * 0.55)}Z`,
    down: `M${n(bx)} ${n(by - w * 0.6)} Q${n(bx + size * 0.66)} ${n(by - 3)} ${n(bx + size)} ${n(by + size * 0.4)} Q${n(bx + size * 0.55)} ${n(by + 6)} ${n(bx - 1)} ${n(by + w * 0.6)}Z`,
  }
  const [type, long] = k.tail, end = half * 0.86, tails: Record<Tail, string[]> = {
    short: [`M${p(-end, -span * 0.22)} L${p(-end - long, -span * 0.12)} L${p(-end - long * 0.92, span * 0.26)} L${p(-end * 0.86, span * 0.28)}Z`],
    mid: [`M${p(-end, -span * 0.24)} L${p(-end - long, span * 0.02)} Q${p(-end - long * 1.06, span * 0.2)} ${p(-end - long * 0.94, span * 0.34)} L${p(-end * 0.84, span * 0.28)}Z`],
    long: [`M${p(-end, -span * 0.24)} L${p(-end - long, span * 0.1)} Q${p(-end - long * 1.05, span * 0.24)} ${p(-end - long * 0.97, span * 0.34)} L${p(-end * 0.84, span * 0.26)}Z`, `M${p(-end, span * 0.06)} L${p(-end - long * 0.7, span * 0.38)} L${p(-end * 0.84, span * 0.32)}Z`],
    fork: [`M${p(-end, -span * 0.2)} Q${p(-end - long * 0.6, -span * 0.3)} ${p(-end - long, -span * 0.5)} Q${p(-end - long * 0.5, span * 0.1)} ${p(-end * 0.9, span * 0.1)}Z`, `M${p(-end, 0)} Q${p(-end - long * 0.6, span * 0.3)} ${p(-end - long * 0.96, span * 0.62)} Q${p(-end - long * 0.4, span * 0.44)} ${p(-end * 0.84, span * 0.26)}Z`],
    fan: [-0.42, -0.14, 0.14, 0.42].map((t) => `M${p(-end * 0.9, span * t * 0.5)} Q${p(-end - long * 0.6, span * (t * 2.1 - 0.2))} ${p(-end - long, span * (t * 2.2 + 0.1))} Q${p(-end - long * 0.7, span * (t * 2.2 + 0.5))} ${p(-end * 0.84, span * (t * 0.5 + 0.2))}Z`),
    ribbon: [`M${p(-end, -span * 0.2)} Q${p(-end - long * 0.5, -span * 0.42)} ${p(-end - long, span * 0.44)} Q${p(-end - long * 0.5, -span * 0.02)} ${p(-end * 0.86, span * 0.16)}Z`, `M${p(-end, -span * 0.02)} Q${p(-end - long * 0.46, span * 0.02)} ${p(-end - long * 0.82, span * 0.94)} Q${p(-end - long * 0.4, span * 0.36)} ${p(-end * 0.84, span * 0.26)}Z`],
  }
  const hx = head.x, hy = head.y, crests: Record<Crest, string[]> = {
    none: [],
    tuft: [`M${n(hx - r * 0.86)} ${n(hy - r * 0.4)} Q${n(hx - r * 0.5)} ${n(hy - r * 1.44)} ${n(hx + r * 0.36)} ${n(hy - r * 0.9)}Z`],
    fan: [0, 1, 2, 3, 4].map((i) => { const t = rad(-168 + i * 25); return `M${n(hx - r * 0.2)} ${n(hy - r * 0.5)} Q${n(hx + Math.cos(t - 0.16) * r * 1.6)} ${n(hy + Math.sin(t - 0.16) * r * 1.6)} ${n(hx + Math.cos(t) * r * 2.05)} ${n(hy + Math.sin(t) * r * 2.05)} Q${n(hx + Math.cos(t + 0.16) * r * 1.6)} ${n(hy + Math.sin(t + 0.16) * r * 1.6)} ${n(hx + r * 0.3)} ${n(hy - r * 0.6)}Z` }),
    ears: [-1, 1].map((d) => `M${n(hx + d * r * 0.22)} ${n(hy - r * 0.82)} L${n(hx + d * r * 0.76)} ${n(hy - r * 1.56)} L${n(hx + d * r * 0.86)} ${n(hy - r * 0.44)}Z`),
    plume: [`M${n(hx + r * 0.1)} ${n(hy - r * 0.94)} Q${n(hx - r * 1.3)} ${n(hy - r * 1.3)} ${n(hx - r * 2.05)} ${n(hy - r * 0.1)} Q${n(hx - r * 1.2)} ${n(hy - r * 0.6)} ${n(hx - r * 0.7)} ${n(hy + r * 0.1)}Z`],
    crown: [-0.42, -0.12, 0.18].map((d) => `M${n(hx + d * r)} ${n(hy - r * 0.8)} l${n(d * 16 - 2)} ${n(-r * 1.25)} q4 -8 8 0 l${n(-d * 10 - 2)} ${n(r * 1.25)}Z`),
  }
  // 腿：站姿两条长腿，栖枝只露一截，浮水不画
  const foot = upright ? at(-half * 0.42, span * 0.42) : at(-half * 0.02, span * 0.82), legList = k.pose === 'swim' ? [] : [0, 1].map((i) => { const x = foot.x - 6 + i * 20, y = foot.y - 4; return `M${n(x)} ${n(y)} L${n(x - (legs > 50 ? 5 : 1))} ${n((y + ground) / 2)} L${n(x + 1)} ${ground} M${n(x - 11)} ${ground} H${n(x + 15)}` })
  const spots = [[0.2, 0.3], [-0.08, 0.5], [0.42, 0.52], [-0.36, 0.22], [0.12, 0.7], [-0.24, -0.1], [0.62, 0.3], [-0.56, 0], [0.04, -0.3], [0.34, -0.12]].map(([x, y], i) => ({ ...at(half * x!, span * y!), r: 2.6 + (i % 3) * 0.7 }))
  return { tail: tails[type], neck: neckPath, neckWidth: Math.max(17, r * 1.06), body, belly, wing, feathers, head, beak: beaks[kind], beakLine: `M${n(bx + 1)} ${n(by + 1)} h${n(size * 0.5)}`, crest: crests[k.crest[0]], legs: legList, base: { x: foot.x, y: ground }, spots }
}
