/** 房间类项目的静态元数据：大厅、首页、命令面板与邀请页共用，不引入任何游戏代码。 */
export type RoomKind =
  | 'tidebag' | 'relay' | 'lanterns' | 'werewolf' | 'guandan' | 'ridge' | 'tinfort' | 'valley' | 'burrow' | 'nightfair'
  | 'jump' | 'gomoku' | 'nes' | 'azul' | 'machikoro' | 'splendor' | 'uno' | 'codenames' | 'monopoly' | 'burgundy' | 'catan'
  | 'lasvegas' | 'camelup' | 'nimmt' | 'incan' | 'loveletter' | 'davinci' | 'kittens'
  | 'seasalt' | 'kingdomino' | 'forsale' | 'carcassonne' | 'rummikub' | 'ticket' | 'wingspan'
  | 'duel' | 'patchwork' | 'lostcities' | 'xiangqi' | 'tetris' | 'mahjong' | 'doudizhu' | 'holdem' | 'avalon'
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
  /** 排行榜比什么。不写就是比分数；wins 比胜场，没有单人榜；none 没有输赢，不设榜。单位和排法由服务端给 */
  board?: 'wins' | 'none'
  hue: string
}

export const CATEGORIES: Array<{ value: GameCategory | 'all'; label: string }> = [
  { value: 'all', label: '全部精选' },
  { value: 'casual', label: '休闲复古' },
  { value: 'board', label: '轻松桌游' },
  { value: 'strategy', label: '策略大作' },
  { value: 'party', label: '聚会语音' },
]

export const GAMES: GameMeta[] = [
  { id: 'jump', name: '跳一跳', tagline: '长按蓄力，落在正中心有连击', category: 'casual', players: [1, 1], minutes: '1', solo: true, online: false, hue: '#d94a2b' },
  { id: 'gomoku', name: '五子棋', tagline: '三档 AI、同屏对弈、在线对局', category: 'casual', players: [2, 2], minutes: '10', solo: true, online: true, board: 'wins', hue: '#8c6239' },
  { id: 'tetris', name: '俄罗斯方块', tagline: '单人冲榜，或者把垃圾行丢给朋友', category: 'casual', players: [1, 2], minutes: '5', solo: true, online: true, hue: '#c4821a' },
  { id: 'nes', name: '小霸王全能掌机', tagline: 'FC、GBA、SFC 卡带拖进来就玩', category: 'casual', players: [1, 2], minutes: '∞', solo: true, online: true, board: 'none', hue: '#c4821a' },
  { id: 'azul', name: '花砖物语', tagline: '拿砖、铺墙、连行连列得分', category: 'board', players: [2, 4], minutes: '30', solo: true, online: true, wide: true, hue: '#2d6699' },
  { id: 'machikoro', name: '骰子街', tagline: '掷骰收租，建起你的小城', category: 'board', players: [2, 4], minutes: '25', solo: true, online: true, board: 'wins', hue: '#2d7353' },
  { id: 'splendor', name: '璀璨宝石', tagline: '收集宝石，滚起折扣引擎', category: 'board', players: [2, 4], minutes: '30', solo: true, online: true, wide: true, hue: '#2d6699' },
  { id: 'uno', name: 'UNO', tagline: '叠加、换牌、喊出 UNO', category: 'board', players: [2, 8], minutes: '15', solo: true, online: true, hue: '#d94a2b' },
  { id: 'codenames', name: '行动代号', tagline: '一个词、一个数字，猜中队友', category: 'board', players: [2, 8], minutes: '20', solo: true, online: true, board: 'wins', hue: '#6b4e38' },
  { id: 'lasvegas', name: '拉斯维加斯', tagline: '押骰子抢钞票，同数就一起白干', category: 'board', players: [2, 5], minutes: '15', solo: true, online: true, hue: '#d94a2b' },
  { id: 'camelup', name: '骆驼大赛', tagline: '骆驼叠罗汉，押中领先者', category: 'board', players: [2, 8], minutes: '20', solo: true, online: true, wide: true, hue: '#c4821a' },
  { id: 'nimmt', name: '谁是牛头王', tagline: '同时亮牌，别当吃牛头的那个', category: 'board', players: [2, 10], minutes: '10', solo: true, online: true, hue: '#8c6239' },
  { id: 'incan', name: '印加宝藏', tagline: '再走一步，还是见好就收', category: 'board', players: [3, 8], minutes: '10', solo: true, online: true, hue: '#2d7353' },
  { id: 'loveletter', name: '情书', tagline: '手里只有一张牌的推理', category: 'board', players: [2, 4], minutes: '5', solo: true, online: true, board: 'wins', hue: '#e66487' },
  { id: 'davinci', name: '达芬奇密码', tagline: '猜出对手的数字，守住自己的', category: 'board', players: [2, 4], minutes: '10', solo: true, online: true, board: 'wins', hue: '#6b4e38' },
  { id: 'kittens', name: '炸弹猫', tagline: '摸到炸弹就出局，除非你会拆', category: 'board', players: [2, 5], minutes: '10', solo: true, online: true, board: 'wins', hue: '#d94a2b' },
  { id: 'seasalt', name: '海盐与纸', tagline: '凑对、收集，喊停还是再赌一轮', category: 'board', players: [2, 4], minutes: '10', solo: true, online: true, hue: '#4a9a94' },
  { id: 'kingdomino', name: '多米诺王国', tagline: '拼地块连领地，皇冠让分数翻倍', category: 'board', players: [2, 4], minutes: '15', solo: true, online: true, wide: true, hue: '#2d7353' },
  { id: 'forsale', name: '房产拍卖', tagline: '先抢房子，再暗标换支票', category: 'board', players: [3, 6], minutes: '15', solo: true, online: true, hue: '#c4821a' },
  { id: 'rummikub', name: '拉密', tagline: '拆开桌面重新组合，先出完的赢', category: 'board', players: [2, 4], minutes: '20', solo: true, online: true, wide: true, hue: '#2d6699' },
  { id: 'mahjong', name: '麻将', tagline: '川麻血战、广东鸡平胡，自选玩法和倍数', category: 'board', players: [4, 4], minutes: '10', solo: true, online: true, board: 'wins', hue: '#237560' },
  { id: 'doudizhu', name: '斗地主', tagline: '叫分抢地主，两个农民一条心', category: 'board', players: [3, 3], minutes: '10', solo: true, online: true, hue: '#d94a2b' },
  { id: 'holdem', name: '德州扑克', tagline: '纯积分筹码局，比的是胆量和算牌', category: 'board', players: [2, 8], minutes: '20', solo: true, online: true, board: 'wins', hue: '#2d7353' },
  { id: 'patchwork', name: '拼布艺术', tagline: '花纽扣和时间，拼满一床被子', category: 'board', players: [2, 2], minutes: '15', solo: true, online: true, wide: true, hue: '#e66487' },
  { id: 'lostcities', name: '失落的城市', tagline: '五条探险线，开了就先欠二十分', category: 'board', players: [2, 2], minutes: '10', solo: true, online: true, hue: '#4a9a94' },
  { id: 'xiangqi', name: '中国象棋', tagline: '三档 AI，能悔棋，能复盘', category: 'strategy', players: [2, 2], minutes: '15', solo: true, online: true, board: 'wins', hue: '#8c6239' },
  { id: 'duel', name: '七大奇迹：对决', tagline: '军事、科技、文明，三条路都能赢', category: 'strategy', players: [2, 2], minutes: '30', solo: true, online: true, wide: true, hue: '#c4821a' },
  { id: 'carcassonne', name: '卡卡颂', tagline: '拼城修路，把米宝放在对的地方', category: 'strategy', players: [2, 5], minutes: '30', solo: true, online: true, wide: true, hue: '#2d7353' },
  { id: 'ticket', name: '车票之旅', tagline: '攒车厢、抢铁路，连起秘密车票', category: 'strategy', players: [2, 5], minutes: '30', solo: true, online: true, wide: true, hue: '#d94a2b' },
  { id: 'wingspan', name: '展翅翱翔', tagline: '四十八种鸟，搭出你的连锁栖息地', category: 'strategy', players: [2, 4], minutes: '30', solo: true, online: true, wide: true, hue: '#2d7353' },
  { id: 'monopoly', name: '经典大富翁', tagline: '买地盖楼、谈判交易、拍卖竞价', category: 'strategy', players: [2, 6], minutes: '60', solo: true, online: true, wide: true, hue: '#2d7353' },
  { id: 'burgundy', name: '勃艮第城堡', tagline: '两颗骰子，一整片领地的连锁', category: 'strategy', players: [2, 4], minutes: '60', solo: true, online: true, wide: true, hue: '#8a5a7c' },
  { id: 'catan', name: '卡坦岛', tagline: '修路建村，和朋友换资源', category: 'strategy', players: [3, 4], minutes: '60', solo: true, online: true, wide: true, hue: '#b57c1c' },
  { id: 'tidebag', name: '7 连翻', tagline: '要牌还是停牌？翻齐七种数字，冲刺 200 分', category: 'board', players: [3, 10], minutes: '12', solo: true, online: true, board: 'wins', hue: '#297c83' },
  { id: 'relay', name: '炸弹克星', tagline: '从排列和线索推断号码，搭档剪线解除危机', category: 'board', players: [2, 5], minutes: '15', solo: true, online: true, board: 'wins', hue: '#c25b32' },
  { id: 'lanterns', name: '灯会密语', tagline: '帮别人认灯，把看不见的花灯送上天', category: 'board', players: [2, 5], minutes: '15', solo: true, online: true, board: 'wins', hue: '#aa4050' },
  { id: 'werewolf', name: '狼人杀', tagline: '月下查验、守护，白天发言找出狼人', category: 'party', players: [6, 10], minutes: '25', solo: true, online: true, board: 'wins', hue: '#65578b' },
  { id: 'guandan', name: '掼蛋', tagline: '双副牌四人对家，红心配牌抢头游', category: 'board', players: [4, 4], minutes: '20', solo: true, online: true, board: 'wins', hue: '#237560' },
  { id: 'ridge', name: '欲罢不能', tagline: '四骰配对，三枚白子抢占三座山顶', category: 'board', players: [2, 4], minutes: '12', solo: true, online: true, board: 'wins', hue: '#32729a' },
  { id: 'tinfort', name: '铁皮前线', tagline: '两军抢据点，开炮击退铁皮兵', category: 'strategy', players: [2, 2], minutes: '15', solo: true, online: true, board: 'wins', hue: '#b74730' },
  { id: 'valley', name: '自然和弦', tagline: '叠山种树，引水筑巢，让动物安家落户', category: 'board', players: [1, 4], minutes: '20', solo: true, online: true, board: 'wins', hue: '#43805d' },
  { id: 'burrow', name: '萝卜接力', tagline: '攒力、借风、冲刺，小动物弯道超车', category: 'board', players: [3, 6], minutes: '12', solo: true, online: true, board: 'wins', hue: '#c3821e' },
  { id: 'nightfair', name: '夜市九格', tagline: '安排摊位，点亮通往夜市的灯串', category: 'board', players: [2, 5], minutes: '15', solo: true, online: true, board: 'wins', hue: '#91496b' },
  { id: 'draw', name: '你画我猜', tagline: '一人画，其他人抢答', category: 'party', players: [2, 8], minutes: '15', solo: false, online: true, hue: '#e66487' },
  { id: 'undercover', name: '谁是卧底', tagline: '每局换新词，描述、投票、揪出卧底', category: 'party', players: [3, 8], minutes: '15', solo: false, online: true, board: 'wins', hue: '#6b4e38' },
  { id: 'avalon', name: '阿瓦隆', tagline: '组队、表决、出任务，开着语音找内鬼', category: 'party', players: [5, 10], minutes: '30', solo: true, online: true, board: 'wins', hue: '#e66487' },
  { id: 'soup', name: '海龟汤', tagline: 'AI 主持，只回答是、否、无关', category: 'party', players: [1, 8], minutes: '20', solo: true, online: true, board: 'wins', hue: '#4a9a94' },
  { id: 'watch', name: '同步放映室', tagline: '一起看、一起听，弹幕同屏', category: 'party', players: [1, 8], minutes: '∞', solo: true, online: true, board: 'none', hue: '#d94a2b' },
  { id: 'wheel', name: '聚餐决断器', tagline: '每人投两个选项，大转盘定胜负', category: 'party', players: [1, 8], minutes: '2', solo: true, online: true, board: 'none', hue: '#c4821a' },
  { id: 'typing', name: '打字竞速', tagline: '60 秒同题竞速，看谁手速快', category: 'party', players: [2, 2], minutes: '1', solo: false, online: true, hue: '#2d7353' },
]

export const gameById = (id: string) => GAMES.find((game) => game.id === id)
export const playersText = ([min, max]: [number, number]) => (min === max ? `${min} 人` : `${min}–${max} 人`)
