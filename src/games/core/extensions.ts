import { visibleOptions, type OptionField } from './types'

// 只登记已实现玩法。界面、等待室和裁判按同一张表处理，经典局不增加字段。
type Rule = OptionField
function choice(key: string, label: string, hint: string, values: number[], unit: string, when?: Rule['when']): Rule {
  return { key, label, hint, type: 'select', when, choices: [
    { value: 0, label: '关' }, ...values.map(value => ({ value, label: unit.includes('#') ? unit.replace('#', String(value)) : (value + ' ' + unit).trim() })),
  ] }
}
function toggle(key: string, label: string, hint: string, when?: Rule['when']): Rule {
  return { key, label, hint, type: 'switch', when }
}
const fields: Record<string, Rule[]> = {
  lasvegas: [
    choice('xSmallFirst', '小队先领', '每轮标出指定台数，同数抵消后，骰子少的先拿大钞。', [1, 2], '台'),
    toggle('xSwapNight', '换票夜', '第 2、4 轮第 3 次押注后，两座标记台交换头钞。'),
    toggle('xNudge', '借一步', '需开启筹码跳过。每人整局一次，花一枚筹码移动一颗普通骰并押下。', { chips: true }),
  ],
  guandan: [
    toggle('xRelayLead', '让先', '每队每副一次，赢下这一墩可把首出交给对家。'),
    choice('xReturnLimit', '低还贡', '升级赛可用。还牌不超过指定点数，没有则还最小牌。', [8, 9], '', { match: true }),
  ],
  doudizhu: [
    choice('xBombCap', '炸弹限倍', '每局全桌仅前几次炸弹翻倍，王炸也计入。', [1, 2], '次'),
    choice('xTimeBank', '留时牌', '需开启限时，每人每小局可在出牌时延长一次。', [5, 10], '秒', { limit: ['20', '30'] }),
  ],
  mahjong: [
    choice('xWallLight', '尾灯', '关闭海底后可选。最后几张自摸加一番，每人限一次。', [8, 12], '张', { sea: false }),
    toggle('xCrossSuit', '换门连胡', '川麻血流中，和张首次换花色加一番。', { region: 'sichuan', mode: 'flow' }),
  ],
  splendor: [
    toggle('xShowcase', '巡回展柜', '首轮标记市场第 1 列，每轮右移一列，过第 4 列回到第 1 列。直接买下该列任一级卡后，可从银行拿 1 颗与新折扣同色的宝石，缺货则跳过。保留卡不带走标记。'),
    choice('xCommission', '熟客委托', '每人首次累计买下指定数量的自留卡时，另得 1 声望。公开保留与暗留都算，单纯保留不算。', [2, 3], '# 张'),
  ],
  machikoro: [
    toggle('xLastShop', '街坊回购', '以原价买走一摞最后 1 张普通建筑后，银行返还 1 块。紫色建筑与地标不参加，不能用返款抵首付。'),
    toggle('xLocalTrain', '慢车道', '已建火车站的玩家主动只掷 1 颗骰，最终点数为 1 或 2 时，购建阶段可少付 1 块买蓝色或绿色建筑，最低付 1 块。折扣当回合过期。'),
  ],
  camelup: [
    toggle('xDuneWatch', '沙丘观测站', '每赛段开始，把当时第一名往前第 2 格标为观测站，越出赛道则本段休站。地形板放在该格并被踩中时，板主本次额外得 1 币，随后撤标。'),
    choice('xSoloTicket', '独家票', '赛段结算时，若亚军颜色的全部已取赛段票只由一人持有，该玩家额外得指定金币一次。可争抢冷门票，也可跟拿一张阻断对手。', [1, 2], '# 币'),
  ],
  nimmt: [
    toggle('xNarrowRow', '窄牧道', '每次发 10 张牌后标记一个固定行位，首局第 1 行，之后逐局向下循环。该行容量为 4，第 5 张接入时吃掉前 4 张并重开，标记留在原行。'),
    choice('xMarketTrick', '赶集日', '每局手数为所选数的倍数时，全员亮牌后改为从大到小依次接牌，其余手照旧。玩家可留大牌抢先接到安全行。', [3, 5], '每 # 手'),
  ],
  incan: [
    choice('xRopeBridge', '双人绳桥', '每轮首次恰好两人主动同时回营时，两人走绳桥，各从营地补给中额外领指定颗数，本次无法拾取路上的残留或遗物。残留多时独归更划算，残留少时可以结伴。', [1, 2], '# 颗'),
    toggle('xSafePouch', '险地封袋', '每人整场一次，至少见到两种不同陷阱后，可在暗选继续时同时封存 2 颗手中宝石，交 1 颗作费用，另 1 颗立即入营。手中不足 2 颗不能用。'),
  ],
  forsale: [
    toggle('xExitVoucher', '早退券', '每人买房阶段一次，已出过价且本轮尚无人弃权时，可随第一位弃权动作抵扣 1 枚实付款，最低为 0。仍拿当前最小房产，券不能用于最后赢家。'),
    choice('xMidSale', '中档专场', '卖房轮数为所选数的倍数时，编号最接近 15 的房产先拿最大支票，距离相同取编号较大者。其余房产仍按编号降序分配余票。', [2, 3], '每 # 轮'),
  ],
  tidebag: [
    choice('xFourStop', '四张小满', '恰有四张数字牌且含 0 到 4 中的数字时，主动停牌得额外分数，不翻倍。', [4, 6], '# 分'),
    toggle('xRiskChance', '舍盾加码', '每人每轮一次，要牌前可弃第二次机会。翻出新数字加 6 分，不翻倍，后续爆牌归零。'),
  ],
  ridge: [
    toggle('xRidgeCamp', '单道扎营', '本回合只开一条跑道且已推进至少两格，扎营额外前进一格，不超过顶点。'),
    choice('xRerollRoute', '改道重掷', '有合法配对且尚未选路时，可整组重掷四骰，次数按整场计。重掷后无路照常撤回。', [1, 2], '每人 # 次'),
  ],
  burrow: [
    toggle('xBendStop', '弯道补给', '经过 10、20、30 步刻度时，冲刺不补体力，慢跑和跟跑照常补给。若一次跨过多个刻度仍最多结算一次，40 步起沿用原规则。'),
    choice('xSlipstream', '压线借风', '每人整场一次，本轮开始时落后领跑者至少 5 步，才可花掉借风机会强化本次跟跑。仍须支付 1 体力，在原角色步数后追加指定步数。', [1, 2], '# 步'),
  ],
  azul: [
    choice('xWindowBand', '流彩窗', '首轮标记墙面第 1 列，每轮右移，过第 5 列回到第 1 列。该轮新铺到标记列的每块砖加指定分，提前填了一半的样式行也可等到合适轮次再补齐。', [1, 2], '# 分'),
    toggle('xCleanFloor', '留白工坊', '每轮铺墙时，若本轮新铺至少 2 块且地板没有掉落任何彩砖，额外加 2 分。起始标记不算彩砖，但仍占格并扣分。'),
  ],
  kingdomino: [
    choice('xTradeGate', '商路关口', '终局找出至少接触 3 种其他地形的连片领地，每片加指定分，只算共边，城堡与空格不算地形。每人最多计 2 片，分散铺地可多开关口。', [3, 5], '# 分'),
    toggle('xRoyalPost', '王室驿站', '每人一次，选到当列编号最小的地块时可立即指定为驿站。下轮拼入后，若两格分别与放置前已有的同类地形共边，额外得 6 分。未达成或被迫弃掉都消耗机会。'),
  ],
  patchwork: [
    choice('xSeamRebate', '连片缝', '买布后，新布与至少两块不同的旧布共边，返还指定纽扣，最多返这块布的标价。旧布按购买时的块编号区分，皮补丁不计。', [1, 2], '# 枚'),
    toggle('xQuickStitch', '赶工针', '每人一次，购买时间代价至少为 2 的布时，可额外付 2 枚纽扣将本次时间缩短 1 格。能保留行动权，也可能错过收入点或皮补丁。'),
  ],
  lostcities: [
    choice('xBaseCamp', '补给驿路', '每局公开一条路线，首局从沙漠起，后续按路线显示顺序轮换。该线上连续放出 3 个相邻数字即得指定分，每人每局限一次，其间可走其他路线。', [3, 5], '# 分'),
    toggle('xSurveyPass', '借道勘测', '每人每局一次，向自己的路线放数字牌时，可将数字上调或下调 1 点，结果须在 2 至 10 内且仍然严格递增。按新值计分并保留卡牌原身份。提高数字可多得分，也可能让下张牌无法接入。'),
  ],
  valley: [
    choice('xWetland', '回湾湿地', '表层为树或田且恰好邻接两格水域的格子额外得分。', [2, 3], '# 分'),
    toggle('xMigration', '迁徙廊道', '每片至少三个相连的落户格加 3 分，含自然之灵，区域合并后只算一片。'),
  ],
  nightfair: [
    choice('xStreetPair', '对街搭档', '九格里穿过中央的两条对角线各算一次。若两端为同种非灯铺摊位，中间为另一种非灯铺，两端形成搭档，加指定分。', [2, 3], '# 分'),
    toggle('xLampTour', '游灯巡场', '第 1 至 3、4 至 6、7 至 9 轮依次巡上、中、下排。在当期目标排放灯铺时，若正交相邻已有至少两个非灯铺，立即多得 2 分，每人每期一次。'),
  ],
  gomoku: [
    choice('xStoneRings', '石阵', '在 15×15 棋盘以中心为原点，四处横纵偏移量绝对值均为 3 的格点禁落。8 格档再封正上、下、左、右各距中心 4 格的位置。禁点截断连线，双方均不可占。', [4, 8], '# 格'),
    toggle('xOuterReply', '远近开局', '黑方第 2 子必须与自己的首子在横纵至少一轴相距 4 格或以上。黑方可以先抢远端，也可为中盘预留第二条战线。白方及后续手不受限。'),
  ],
  xiangqi: [
    { ...choice('xRiverCommand', '渡河军令', '一方若在自己回合开始时，仍有兵卒在对岸占据至少指定数量的不同纵线，且己方未被将军，则取得军令胜利。必须先给对手一步应对。两种军令二选一。', [2, 3], '# 路'), excludes: ['xPalaceSignal'] },
    { ...toggle('xPalaceSignal', '九宫烽火', '同一方先后用两枚不同的兵卒合法抵达对方九宫中心，即获胜。首枚即使已被吃掉也保留记录，兵卒按初始位置追踪。两种军令二选一。'), excludes: ['xRiverCommand'] },
  ],
  tinfort: [
    choice('xSupplyChain', '补给连线', '每方从自己的起始角沿正交相连的己方地格找据点。每个连通据点在原 3 分上加指定分，起始角失守则全线失效，夺回可恢复。', [1, 2], '# 分'),
    toggle('xFieldWorks', '拆炮筑垒', '每方一次，可用 1 枚剩余炮弹替代普通增援动作，将己方仅有 1 队的据点直接增至 3 队。消耗一手，失去一次远射机会。'),
  ],
  uno: [
    choice('xColorGate', '转色站', '合法打出指定数字且还有手牌时，可保留原色或指定新颜色。数字仍留在堆顶，下家也能按数字接牌。', [3, 6], '#'),
    choice('xDrawChoice', '留一张', '关闭一直摸后可选。主动普通摸牌前可花一次，私看牌堆顶两张，留一张、另一张放到底。现有牌堆不足两张时仅可正常摸。', [1, 2], '每人 # 次', { drawUntil: false }),
  ],
  loveletter: [
    toggle('xOpenSearch', '公开搜查', '每人每小局一次，出卫兵时可向全桌亮出自己留下的牌，换取对同一合法目标猜两个不同角色的机会。不能猜卫兵，任一命中即令目标出局。'),
    toggle('xScout', '侍女探路', '打出侍女时可放弃保护，私看牌堆顶一张。牌堆为空只能获得保护，开局暗弃牌不可查看。'),
  ],
  davinci: [
    toggle('xColorRelay', '黑白接力', '首猜自由，猜中后若继续，目标牌必须与刚猜中的牌异色。玩家也可停手保住新牌。'),
    choice('xDecoy', '移花接木', '有新抽牌时猜错，可改为公开自己牌列中一块旧暗牌，把新牌暗插后结束回合。没有旧暗牌时只能照常亮新牌。', [1, 2], '每人 # 次'),
  ],
  kittens: [
    choice('xBottomDraw', '从底摸', '正常摸牌时可花一次改摸牌底，照常处理炸弹、拆弹与攻击剩余回合。牌堆只剩一张时禁用。', [1, 2], '每人 # 次'),
    toggle('xBroadcast', '公开预报', '打出透视未来时可声明公开堆顶，换取私看前四张的机会。至少剩四张才可声明，否决链结算通过后才展示。'),
  ],
  seasalt: [
    toggle('xTide', '双堆赶潮', '奇数小局标左堆、偶数标右堆。每小局全桌一次，拿标记堆顶时可一并拿走另一堆顶，代价是直接结束本回合，不能打对子或喊停。'),
    toggle('xEarlyCall', '抢先喊停', '牌面恰好 6 分时可提前喊「最后机会」，必须严格高于所有对手才算成功。达到 7 分仍走原规则。'),
  ],
  rummikub: [
    choice('xSoftOpen', '试摆破冰', '低于 30 分但达到所选门槛时也可破冰，代价是自己的下一回合仍只能用手牌新建牌组，不能重组或追加。', [24, 27], '# 分'),
    toggle('xReserveSet', '留组', '每人每小局一次，提交时可锁定一组本回合全由自己手牌新建的牌，至自己下一回合开始。期间他人不能拆分、追加或替换该组。'),
  ],
  holdem: [
    choice('xOpenEvery', '半明局', '手数为所选周期的倍数时，下注前同时公开所有获发底牌者的第一张，直到本手结束。玩家可据此调整跟注或弃牌。', [3, 5], '每 # 手'),
    choice('xBetClock', '借时签', '开启限时后可选。每场限次，当前下注者可在截止前借 10 秒，下一次轮到本人下注时少 10 秒，可跨手。每次只能借一签，还时的那次不能再借，离场或终局清零。', [1, 2], '每人 # 次', { clock: ['20', '40'] }),
  ],
  relay: [
    toggle('xDoubleReport', '并线报告', '开局标记时，可放弃自己的双探测，额外公开一根蓝线。两次标记不能选同一根。'),
    toggle('xPriorityRow', '优先排', '开局按种子标出一架。首次跨玩家配对成功时，若目标在该架，全队引信加一。独剪不计。'),
  ],
  lanterns: [
    toggle('xTwinNote', '并蒂灯', '花 3 滴油，一次标注同一队友两盏尚未送出且未标记的灯。比逐次标记多花一滴油，但可让队友更早推断第三盏。'),
    choice('xWishBonus', '心愿加彩', '未标记的灯送出前可选择加彩。送对且命中心愿时全队额外得所选分数，放弃本次回油。其他结果按原规则。', [1, 2], '加 # 分'),
  ],
  wingspan: [
    toggle('xFlockSupply', '迁徙补给', '四轮依次标记森林、草原、湿地、森林。每轮全桌首只打入标记排的鸟，在付清原费用后，可将手中 1 份食物转为该鸟的 1 份储粮。放弃也撤标。'),
    choice('xReverseFlight', '逆风起飞', '激活一排时可先弃该排 1 颗蛋，使本次棕色技能从左到右执行。先取食还是先储粮由玩家权衡。', [1, 2], '每人 # 次'),
  ],
  catan: [
    toggle('xVisitingPort', '流动商港', '起始建设结束后，按海岸顺序每整轮轮换一个通用港，首港由种子选定。港口持有者每个本人回合可一次用 2 张同种资源换银行 1 张异种资源。'),
    choice('xContractRoad', '雇工修路', '主行动阶段付费建路时，可用 2 张羊毛替代 1 张砖，仍需 1 张木材。消耗更多资源以抢占关键边。', [1, 2], '每人 # 次'),
  ],
  duel: [
    choice('xUnveil', '揭幕奖', '每时代首个取牌后使至少一张背面牌翻开的玩家获得奖励。提前揭牌也可能把关键建筑留给对手。', [1, 2], '# 金'),
    toggle('xSupplyOrder', '备料单', '弃牌换钱时可少领 2 金，存一张抵 3 金的备料单，每人限持一张。当时代付费建造建筑或奇迹时可一次抵扣购料费，余值和跨时代存单失效。'),
  ],
  carcassonne: [
    choice('xInfill', '补缺奖', '新块与至少三块已有地形边接壤，且玩家选择不派米宝也不召回时，另得指定分数。没有可派米宝同样符合。', [1, 2], '# 分'),
    choice('xRecall', '返乡', '放块后可用本次派遣机会，召回自己在一处尚未闭合的道路或城中的一枚米宝。立即失去该枚的占领权，本回合不能再派。', [1, 2], '每人 # 次'),
  ],
  ticket: [
    choice('xHubBonus', '换乘枢纽', '从至少直连三座不同邻城的城市中按种子标一座。首位用自己的线路把枢纽直连两个不同邻城的玩家，立即额外得分，全桌仅一次。', [2, 3], '# 分'),
    choice('xInterline', '临时联运', '占长度至少 3 的线路时，可用两张同色的其他普通车厢牌替代一张主色牌。其余全付主色，不能再用机车。灰线先选主色。', [1, 2], '每人 # 次'),
  ],
  monopoly: [
    choice('xRenewal', '街区翻修', '每整轮按棋盘顺序轮换一个普通地色组，首组由种子选定。该组本轮首次合法增建普通房屋后，银行退指定金额。抢先盖房需预留全额现金。', [10, 20], '# 元'),
    toggle('xFirstBid', '首拍签', '开启拍卖后可选。每人每局一次，在拍卖尚无人报价时可随首次有效出价用签。最终拍得并付清后银行退成交价的四分之一，向下取整、最多 40 元。落败也耗签。', { auctions: true }),
  ],
  burgundy: [
    toggle('xDutyDepot', '当班仓库', '每轮白骰指向的仓库，首位用未经调点、点数相同的个人骰拿走板块者额外得 1 个工人。玩家可抢工人，也可保留骰子完成领地。'),
    choice('xSalvage', '拆料', '自己仍有可用骰且没有待处理效果时，可从暂存区弃掉一块板块，换 2 个工人，不耗骰。每位玩家单独计次。', [1, 2], '每阶段 # 次'),
  ],
  codenames: [
    choice('xRelayCells', '接力格', '开局独立抽取公开格位，不读取身份。翻中己方接力格，返还本次消耗的 1 次翻牌机会。翻错照常换边。', [1, 2], '# 格'),
    toggle('xCarryGuess', '留一步', '有限次数下翻对后主动收手，尚余至少 1 次便可保留 1 次，自动加到本队下一条有限线索上。每队最多存 1 次。'),
  ],
  avalon: [
    toggle('xMixedTeam', '老队带新', '第 2 次任务起，队伍中至少 1 人参加过上次实际出发的任务，且至少 1 人没参加。重组不改变参照名单。'),
    toggle('xReviseTeam', '否决换人', '本轮提案被否决后，下一位队长必须替换至少 1 名队员。只调顺序无效，任务出发即清除限制。'),
  ],
  werewolf: [
    toggle('xFirstSpeaker', '轮换首谈', '首日从存活者中按种子抽首位。以后每个白天从前一天首位的下一座顺时针找存活者，再顺序发言一圈。'),
    choice('xDefense', '自辩席', '一圈结束，若唯一最常被公开指认的人达到门槛，获得一次补充发言，可改自己的指认或跳过，随即暗投。', [2, 3], '# 次指认'),
  ],
  draw: [
    toggle('xEarlyHint', '画手求援', '每幅画可主动提前公开下一条仍适用的提示，代价是本幅画手奖励减 2 分，最低为 0。按类别、揭一字的顺序使用，每幅限 1 次。'),
    choice('xSprintSec', '首答冲刺', '首人猜中后，截止时间取原截止与当前时刻加所选秒数的较早者。猜中分仍按原始时长和经过时间算。', [10, 15], '# 秒'),
  ],
  undercover: [
    choice('xSayLimit', '短句局', '每次文字描述按去首尾空白后的 Unicode 码点计数，超限保留草稿，仍禁止直接说出自己的词。超时或托管由系统写入「……」，不走玩家提交校验。', [8, 12], '# 字'),
    toggle('xRevealTogether', '一起揭句', '本轮仍按座位依次提交，最后一人说完或超时才按原顺序一起公开文字，随后投票。后发言的人看不到前面的文字。'),
  ],
  soup: [
    choice('xQuestions', '共用问签', '全桌共用。每条有效提问或推理扣 1 签，格式无效不扣。用完仅开放一次全桌最终推理和原有看汤底投票。最终推理未中仍可投票。', [12, 20], '# 问'),
    toggle('xRefund', '排除奖励', '需开启共用问签。本局前两次获得「与此无关」的普通提问各返 1 签，重复问题按去首尾空白后文本去重。推理不返。', { xQuestions: ['12', '20'] }),
  ],
  wheel: [
    toggle('xEqualSeats', '每人等权', '至少两人。从仍有候选项的提交者中等概率抽 1 人，再从其候选项中等概率抽 1 项。扇区按最终概率分配。'),
    toggle('xSkipLast', '歇一轮', '关闭抽中就拿掉后可选。上次命中项只在下一转暂时退出候选池，随后恢复。按选项 ID 判断，若仅剩一个可选项就直接命中。', { drop: false }),
  ],
  typing: [
    choice('xMistakeCost', '错字扣分', '按现有交卷字段计算胜负分，取正确数减累计错字数乘扣分值，最低 0 分，同分平局。速度与准确率照原口径展示。', [1, 2], '# 分'),
    choice('xBlindSec', '隐藏冲刺', '最后若干秒双方停止发送进度，隐藏对手光标、进度和速度，等双人交卷后统一揭晓。', [5, 10], '# 秒'),
  ],
  tetris: [
    choice('xPreview', '短预览', '只显示指定数量的后续方块。沿用相同种子、出块顺序和得分，玩家需要在眼前消行和预留空位间取舍。', [1, 2], '# 块'),
    choice('xHoldWait', '暂存冷却', '成功暂存后，本块照常不能再换。此块锁定后另有指定数量的新块不能暂存，每次锁定扣 1，失败的输入不扣。', [1, 2], '# 块'),
  ],
  jump: [
    choice('xRingEvery', '环线目标', '从第一个待落平台起计数。指定平台把连击目标从中心改为距中心 0.5–0.75 倍平台半径的圆环，含边界。命中沿用原连击分，落在环外但仍站稳得 1 分并断连。', [3, 5], '每 # 台'),
    choice('xComboSave', '保连券', '每局发指定张数。有连击时，蓄力前可选用 1 张，成功跳到下一台才扣。错过目标只得 1 分但保留原连击，命中照常递增，落空仍结束。', [1, 2], '# 张'),
  ],
  nes: [
    choice('xPracticeMin', '限时练习', '单人选卡启动后按本机实际游玩时间计时，暂停或进入后台时停表，倍速不加快计时。到点提示，可继续自由练习或手动再开一段。', [3, 5], '# 分钟'),
    toggle('xSplits', '分段记时', '可在自己选定的检查点手动记录累计耗时和上段用时，每段练习最多 5 次。读档即标注，换卡或重启新开记录。', { xPracticeMin: ['3', '5'] }),
  ],
  watch: [
    choice('xBookmarks', '共看书签', '房主在当前播放位置添加全房可见的时间点，达到上限时需先手动移除旧签。访客可查看，跳转仍按现有播放控制权限。', [3, 5], '# 个'),
    choice('xLeadSec', '带上下文回看', '打开书签时可选择回到标记之前的指定秒数，最早到 0 秒。仅确认后同步跳转，保留原播放或暂停状态。', [5, 10], '# 秒', { xBookmarks: ['3', '5'] }),
  ],
}

export const extensionFields = (kind: string): Rule[] => Object.prototype.hasOwnProperty.call(fields, kind) ? fields[kind]! : []
const extensionKey = (key: string) => /^x[A-Z]/.test(key) || key === 'extVersion'
export function isExtensionGame(options: object | null | undefined): boolean {
  return (options as { extVersion?: unknown } | null)?.extVersion === 1
}

/** 桌沿和规则弹窗只读已生效的公开设置，不读取引擎的私有状态。 */
export function extensionNotes(kind: string, options?: object | null): string[] {
  if (!isExtensionGame(options)) return []
  const values = options as Record<string, unknown>
  return extensionFields(kind).filter(f => values[f.key]).map(f => {
    const choice = f.choices?.find(c => c.value === values[f.key])
    return f.label + (choice ? ' · ' + choice.label : '') + '　' + f.hint
  })
}

/** 草稿保留隐藏选项。提交只带启用且满足依赖的值，不改变原房规。 */
export function normalizeRoomOptions(kind: string, options: object): Record<string, any> {
  const source = options as Record<string, unknown>
  const out = Object.fromEntries(Object.entries(source).filter(([k]) => !extensionKey(k)))
  const rules = extensionFields(kind)
  for (const field of visibleOptions(rules, source)) {
    const value = source[field.key]
    if (field.type === 'switch' ? value === true : value !== 0 && field.choices?.some(c => c.value === value)) {
      out[field.key] = value
      out.extVersion = 1
    }
  }
  return out
}

/** 线上不静默修正无效输入，避免不同版本把同一桌解释成不同玩法。 */
export function extensionError(kind: string, raw: object, defaults: object): string | null {
  const options = raw as Record<string, unknown>
  const keys = Object.keys(options).filter(extensionKey)
  if (!keys.length) return null
  if (!isExtensionGame(options)) return '当前扩展版本不支持，请更新后再开桌'
  const rules = extensionFields(kind)
  const current: Record<string, unknown> = { ...defaults, ...options }
  const valid = normalizeRoomOptions(kind, current)
  for (const k of keys) {
    if (k === 'extVersion') continue
    const rule = rules.find(f => f.key === k)
    if (!rule) return '本桌不支持这项扩展'
    for (const parent of Object.keys(rule.when ?? {})) {
      const dep = rules.find(f => f.key === parent)
      const expected = dep ? (dep.type === 'switch' ? false : 0) : (defaults as Record<string, unknown>)[parent]
      if (typeof current[parent] !== typeof expected) return '前置房规类型不正确'
    }
    if (options[k] !== valid[k]) return '请检查「' + rule.label + '」的取值和前置房规'
  }
  return valid.extVersion === 1 ? null : '请选择至少一项扩展或使用经典房规'
}
