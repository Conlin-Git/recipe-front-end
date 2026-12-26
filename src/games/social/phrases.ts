/**
 * 快捷语音的台词表：五套方言 × 16 句，纯数据。
 * 声音由 scripts/voice_studio 离线制作，改了文字要同步改那里的 phrases.yaml 并重新打包（单测会核对）。
 */
export type PackId = 'sichuan' | 'dongbei' | 'cantonese' | 'mandarin' | 'english'
export type PhraseId = 'hurry' | 'praise' | 'pity' | 'laugh' | 'oops' | 'suspect' | 'luck' | 'again' | 'hello' | 'wait' | 'modest' | 'giveup' | 'cheer' | 'thanks' | 'tease' | 'combo'
export type PhraseGroup = 'banter' | 'mood' | 'polite' | 'egg'

export interface Pack { id: PackId; name: string; persona: string }
/** egg 是砸番茄连击时自动触发的彩蛋，不出现在快捷面板里 */
export interface Phrase { id: PhraseId; group: PhraseGroup; label: string }

export const PACKS: Pack[] = [
  { id: 'sichuan', name: '四川话', persona: '坐下来摆两句，催牌也带笑' },
  { id: 'dongbei', name: '东北话', persona: '快人快语，边嗑瓜子边唠嗑' },
  { id: 'cantonese', name: '粤语', persona: '香港牌友，开枱先打个招呼' },
  { id: 'mandarin', name: '普通话', persona: '熟人局里的机灵搭档' },
  { id: 'english', name: '英语', persona: '爱开玩笑的美式牌友' },
]

export const PHRASES: Phrase[] = [
  { id: 'hurry', group: 'banter', label: '催牌' },
  { id: 'praise', group: 'banter', label: '夸夸' },
  { id: 'pity', group: 'mood', label: '卖惨' },
  { id: 'laugh', group: 'mood', label: '大笑' },
  { id: 'oops', group: 'mood', label: '手滑' },
  { id: 'suspect', group: 'banter', label: '有鬼' },
  { id: 'luck', group: 'mood', label: '叹运气' },
  { id: 'again', group: 'banter', label: '再战' },
  { id: 'hello', group: 'polite', label: '打招呼' },
  { id: 'wait', group: 'polite', label: '等一下' },
  { id: 'modest', group: 'polite', label: '承让' },
  { id: 'giveup', group: 'mood', label: '认输' },
  { id: 'cheer', group: 'banter', label: '加油' },
  { id: 'thanks', group: 'polite', label: '谢谢' },
  { id: 'tease', group: 'banter', label: '调侃' },
  { id: 'combo', group: 'egg', label: '别砸了' },
]

const TEXT: Record<PackId, Record<PhraseId, string>> = {
  sichuan: {
    hurry: '搞快点撒，茶都喝完咯！',
    praise: '巴适得板！这手打得安逸！',
    pity: '哎呀，莫老是逮到我嘛！',
    laugh: '哈哈哈，笑得我肚皮都痛咯！',
    oops: '遭了遭了，手滑点错咯！',
    suspect: '不对头哦，你娃儿有名堂！',
    luck: '你这手气，硬是霸道得很！',
    again: '不得行，再来一盘！',
    hello: '人到齐没得？开整咯！',
    wait: '等哈儿嘛，让我想一哈！',
    modest: '嘿嘿，运气好噻！',
    giveup: '要得，算你凶，我服咯！',
    cheer: '雄起！雄起！莫虚他！',
    thanks: '谢咯哈，硬是够意思！',
    tease: '就这点儿本事嗦？',
    combo: '哎呀莫砸了嘛，脸都花咯！',
  },
  dongbei: {
    hurry: '快点儿呗，瓜子都嗑完了！',
    praise: '哎呀，这手打得真带劲儿！',
    pity: '咋又是我？饶我一回呗！',
    laugh: '哈哈，笑得我肚子疼！',
    oops: '哎呀，手一哆嗦点错了！',
    suspect: '你搁这儿跟我演呢吧？',
    luck: '你这手气也太好了吧！',
    again: '这把不算，再整一把！',
    hello: '都来啦？开整啊！',
    wait: '别催啊，让我寻思寻思。',
    modest: '嗐，我就瞎蒙的！',
    giveup: '整不过你，我服了！',
    cheer: '支棱起来，咱能赢！',
    thanks: '谢了老铁，真够意思！',
    tease: '就这啊？我还没使劲儿呢！',
    combo: '别砸了，成番茄酱了！',
  },
  cantonese: {
    hurry: '快啲啦，等到頸都長喇！',
    praise: '嘩，呢手打得靚呀！',
    pity: '又係我？放過我啦！',
    laugh: '哈哈，笑到我肚痛呀！',
    oops: '哎呀，撳錯咗添！',
    suspect: '你係咪收埋咗啲嘢呀？',
    luck: '嘩，你今日咁好彩嘅？',
    again: '唔制呀，再嚟一鋪！',
    hello: '齊人喇，開枱啦！',
    wait: '等陣先，畀我諗吓。',
    modest: '邊有咁叻，好彩啫！',
    giveup: '得喇，你犀利，我服喇！',
    cheer: '撐住呀，就嚟贏喇！',
    thanks: '唔該晒，夠晒老友！',
    tease: '咁就完喇？我都未出力！',
    combo: '咪再掟喇，成面都係茄汁呀！',
  },
  mandarin: {
    hurry: '快点儿呀，茶都凉了！',
    praise: '漂亮！这招我得学学。',
    pity: '怎么又是我？手下留情啊！',
    laugh: '哈哈，笑得我肚子疼！',
    oops: '哎呀，手滑了！',
    suspect: '等会儿，你是不是藏了一手？',
    luck: '这运气，借我一点儿呗！',
    again: '我不服，再来一局！',
    hello: '都到齐了？开局吧！',
    wait: '等一下，让我想想。',
    modest: '过奖了，运气好而已！',
    giveup: '行，你赢了，我认输！',
    cheer: '稳住，咱们能赢！',
    thanks: '谢啦，帮大忙了！',
    tease: '就这？我还没认真呢！',
    combo: '别砸了，满脸番茄酱了！',
  },
  english: {
    hurry: 'Your move! My tea\'s getting cold!',
    praise: 'Whoa, nice play!',
    pity: 'Me again? Give me a break!',
    laugh: 'Ha ha, my sides hurt!',
    oops: 'Oops! My finger slipped!',
    suspect: 'Hang on. What\'s up your sleeve?',
    luck: 'How are you this lucky?',
    again: 'Rematch! I\'m not done yet!',
    hello: 'Hey, everyone! Let\'s play!',
    wait: 'Wait, let me think.',
    modest: 'Just a lucky guess!',
    giveup: 'Okay, you got me. I give up!',
    cheer: 'Come on, we\'ve got this!',
    thanks: 'Thanks! You\'re a lifesaver!',
    tease: 'That\'s it? I\'m just warming up!',
    combo: 'Hey! I\'m covered in ketchup!',
  },
}

/** 气泡里显示的文字；编号不认识时返回空串，由调用方决定怎么兜底 */
export function phraseText(pack: PackId, id: PhraseId): string {
  return TEXT[pack]?.[id] ?? ''
}
