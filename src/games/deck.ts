/** 开桌牌堆：全部联机项目加上收编过来的桌面小玩具，统一成一张卡的样子。 */
import type { ArtKind } from '../components/games/GameArt.vue'
import { GAMES, playersText, type GameCategory, type GameMeta } from './catalog'
import { hasModule } from './core/registry'

export type DeckCategory = GameCategory | 'toy' | 'all'
export type Rarity = 'SSR' | 'SR' | 'EX' | 'TOY'
export interface DeckCard { id: ArtKind; name: string; tag: string; category: DeckCategory; rarity: Rarity; hue: string; players: string; to: string; meta?: GameMeta }

export const DECK_CATEGORIES: Array<{ value: DeckCategory; label: string }> = [
  { value: 'all', label: '全部精选' }, { value: 'board', label: '轻松桌游' }, { value: 'strategy', label: '策略大作' },
  { value: 'party', label: '聚会语音' }, { value: 'casual', label: '休闲复古' }, { value: 'toy', label: '桌面小玩具' },
]
/** 镇店的几款排在最前面 */
const FEATURED = ['lasvegas', 'splendor', 'wingspan', 'avalon', 'nes', 'catan', 'machikoro', 'azul', 'gomoku', 'jump']
const SSR = new Set(['lasvegas', 'splendor', 'wingspan', 'catan', 'burgundy', 'duel', 'carcassonne', 'ticket', 'azul', 'monopoly'])
const EX = new Set(['nes', 'watch', 'tetris', 'jump', 'wheel', 'typing'])

const TOYS: DeckCard[] = [
  { id: 'ambience', name: '白噪音调音台', tag: '雨声、壁炉与海浪，配番茄钟', category: 'toy', rarity: 'TOY', hue: '#2d7353', players: '单人 · 专注', to: '/life/ambience' },
  { id: 'beat', name: '8-bit 节拍器', tag: '点亮方格写旋律，分享给朋友', category: 'toy', rarity: 'TOY', hue: '#e66487', players: '单人 · 创作', to: '/life/beat' },
  { id: 'pixel', name: '像素画板', tag: '一格一格画，还能做成冰箱贴', category: 'toy', rarity: 'TOY', hue: '#2d6699', players: '单人 · 创作', to: '/life/pixel' },
]
const cardOf = (g: GameMeta): DeckCard => ({
  id: g.id, name: g.name, tag: g.tagline, category: g.category, rarity: SSR.has(g.id) ? 'SSR' : EX.has(g.id) ? 'EX' : 'SR', hue: g.hue,
  players: `${playersText(g.players)} · ${g.minutes === '∞' ? '随时' : `${g.minutes} 分`}`, to: `/games/${g.id}`, meta: g,
})
const rank = (id: string) => { const i = FEATURED.indexOf(id); return i < 0 ? FEATURED.length : i }
export const DECK: DeckCard[] = [...GAMES.filter((g) => hasModule(g.id)).map(cardOf).sort((a, b) => rank(a.id) - rank(b.id)), ...TOYS]
export const deckOf = (category: DeckCategory) => (category === 'all' ? DECK : DECK.filter((c) => c.category === category))
