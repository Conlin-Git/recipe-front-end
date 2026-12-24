/**
 * AI 牌友：十个小食物，各有各的脾气。形象见 components/games/palArt.ts。
 *
 * 脾气只管说什么话，不管怎么出牌——强弱由难度决定。按名字认人，联机时每台设备看到的是同一批。
 */
export interface Pal { trait: string; /** 领先了、赢了；落后了、输了 */ up: string[]; down: string[]; win: string[]; lose: string[] }
export const PALS: Record<string, Pal> = {
  小麦: { trait: '稳扎稳打', up: ['收成要一点一点攒。'], down: ['没事，换一茬再种。'], win: ['颗粒归仓！'], lose: ['今年收成不太好……'] },
  阿橘: { trait: '见好就收', up: ['够甜了，不赌了。'], down: ['有点酸……'], win: ['见好就收，刚刚好。'], lose: ['早点收手就好了。'] },
  团子: { trait: '跟风押宝', up: ['跟着大家走准没错～'], down: ['诶，怎么都不跟我走？'], win: ['三颗一起赢！'], lose: ['被大家带沟里了。'] },
  豆包: { trait: '憨厚老实', up: ['我真的没有好牌……'], down: ['我就说我没有好牌。'], win: ['啊？我赢了吗？'], lose: ['大家都好厉害。'] },
  芝麻: { trait: '闷声算牌', up: ['…（在数你的牌）'], down: ['…（重新算一遍）'], win: ['第三步就算到了。'], lose: ['漏算了一粒。'] },
  年糕: { trait: '黏着你打', up: ['我就跟着你，嘿嘿。'], down: ['别走呀，等等我。'], win: ['黏住啦！'], lose: ['下一局接着黏。'] },
  布丁: { trait: '一碰就晃', up: ['别看我，我在抖。'], down: ['晃、晃得站不住了。'], win: ['激动得更晃了！'], lose: ['啪叽，摊开了。'] },
  可乐: { trait: '激进冒泡', up: ['冲！爽就完了！'], down: ['先憋着，等会儿一起喷。'], win: ['咕噜咕噜——爽！'], lose: ['气都跑光了。'] },
  汤圆: { trait: '佛系随缘', up: ['领先了？随缘随缘。'], down: ['不急，先喝口汤。'], win: ['圆满。'], lose: ['输了也是团圆。'] },
  麻薯: { trait: '软硬不吃', up: ['你吓不到我的。'], down: ['捏我也没用。'], win: ['弹回来了吧。'], lose: ['被压扁了一点点。'] },
}
export const PAL_NAMES = Object.keys(PALS)
export const palOf = (name: string): Pal | undefined => (Object.hasOwn(PALS, name) ? PALS[name] : undefined)
export const palName = (seat: number) => PAL_NAMES[((seat % PAL_NAMES.length) + PAL_NAMES.length) % PAL_NAMES.length]!
export type PalMood = 'calm' | 'think' | 'win' | 'lose'
