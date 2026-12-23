/** 房间类项目的静态元数据：大厅、首页、命令面板与邀请页共用，不引入任何游戏代码。 */
export type RoomKind =
  | 'jump' | 'gomoku' | 'nes' | 'azul' | 'machikoro' | 'splendor' | 'uno' | 'codenames' | 'monopoly' | 'burgundy' | 'catan'
  | 'draw' | 'watch' | 'undercover' | 'soup' | 'wheel' | 'typing'

export type GameCategory = 'casual' | 'board' | 'strategy' | 'party'

export interface GameMeta {
  id: RoomKind
  name: string
  tagline: string
  category: GameCategory
  players: [min: number, max: number]
  minutes: string
  /** 支持本地单人（对 AI 或自己玩） */
  solo: boolean
  online: boolean
  /** 信息密度高的大棋盘，手机上提示横屏并开启缩放 */
  wide?: boolean
  hue: string
}

export const CATEGORIES: Array<{ value: GameCategory | 'all'; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'casual', label: '休闲复古' },
  { value: 'board', label: '轻松桌游' },
  { value: 'strategy', label: '策略大作' },
  { value: 'party', label: '聚会互动' },
]

export const GAMES: GameMeta[] = [
  { id: 'jump', name: '跳一跳', tagline: '长按蓄力，落在正中心有连击', category: 'casual', players: [1, 1], minutes: '1', solo: true, online: false, hue: '#6366f1' },
  { id: 'gomoku', name: '五子棋', tagline: '三档 AI、同屏对弈、在线对局', category: 'casual', players: [2, 2], minutes: '10', solo: true, online: true, hue: '#d97706' },
  { id: 'nes', name: '小霸王 FC', tagline: '房主放卡带，朋友点链接当 2P', category: 'casual', players: [1, 2], minutes: '∞', solo: true, online: true, hue: '#e11d48' },
  { id: 'azul', name: '花砖物语', tagline: '拿砖、铺墙、连行连列得分', category: 'board', players: [2, 4], minutes: '30', solo: true, online: true, wide: true, hue: '#0284c7' },
  { id: 'machikoro', name: '骰子街', tagline: '掷骰收租，建起你的小城', category: 'board', players: [2, 4], minutes: '25', solo: true, online: true, hue: '#059669' },
  { id: 'splendor', name: '璀璨宝石', tagline: '收集宝石，滚起折扣引擎', category: 'board', players: [2, 4], minutes: '30', solo: true, online: true, wide: true, hue: '#0284c7' },
  { id: 'uno', name: 'UNO', tagline: '叠加、换牌、喊出 UNO', category: 'board', players: [2, 8], minutes: '15', solo: true, online: true, hue: '#e11d48' },
  { id: 'codenames', name: '行动代号', tagline: '一个词、一个数字，猜中队友', category: 'board', players: [2, 8], minutes: '20', solo: true, online: true, hue: '#6366f1' },
  { id: 'monopoly', name: '经典大富翁', tagline: '买地盖楼、谈判交易、拍卖竞价', category: 'strategy', players: [2, 6], minutes: '60', solo: true, online: true, wide: true, hue: '#059669' },
  { id: 'burgundy', name: '勃艮第城堡', tagline: '两颗骰子，一整片领地的连锁', category: 'strategy', players: [2, 4], minutes: '60', solo: true, online: true, wide: true, hue: '#d97706' },
  { id: 'catan', name: '卡坦岛', tagline: '修路建村，和朋友换资源', category: 'strategy', players: [3, 4], minutes: '60', solo: true, online: true, wide: true, hue: '#d97706' },
  { id: 'draw', name: '你画我猜', tagline: '一人画，其他人抢答', category: 'party', players: [2, 8], minutes: '15', solo: false, online: true, hue: '#e11d48' },
  { id: 'undercover', name: '谁是卧底', tagline: 'AI 出词，描述、投票、揪出卧底', category: 'party', players: [3, 8], minutes: '15', solo: false, online: true, hue: '#6366f1' },
  { id: 'soup', name: '海龟汤', tagline: 'AI 主持，只回答是、否、无关', category: 'party', players: [1, 8], minutes: '20', solo: true, online: true, hue: '#0891b2' },
  { id: 'watch', name: '同步放映室', tagline: '一起看、一起听，弹幕同屏', category: 'party', players: [1, 8], minutes: '∞', solo: true, online: true, hue: '#6366f1' },
  { id: 'wheel', name: '聚餐决断器', tagline: '每人投两个选项，大转盘定胜负', category: 'party', players: [1, 8], minutes: '2', solo: true, online: true, hue: '#0891b2' },
  { id: 'typing', name: '打字竞速', tagline: '60 秒同题竞速，看谁手速快', category: 'party', players: [2, 2], minutes: '1', solo: false, online: true, hue: '#6366f1' },
]

export const gameById = (id: string) => GAMES.find((game) => game.id === id)
export const playersText = ([min, max]: [number, number]) => (min === max ? `${min} 人` : `${min}–${max} 人`)
