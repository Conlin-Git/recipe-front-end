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
  { id: 'sichuan', name: '四川话', persona: '川渝暴躁热心老哥，嘴上催得凶，心里最热乎' },
  { id: 'dongbei', name: '东北话', persona: '东北喜剧大姐，嗑着瓜子看你出牌' },
  { id: 'cantonese', name: '粤语', persona: '港片茶餐厅靓女，句句都像在拍戏' },
  { id: 'mandarin', name: '普通话', persona: '综艺戏精解说员，一惊一乍全靠他' },
  { id: 'english', name: '英语', persona: '美剧毒舌派对咖，嘴毒心软' },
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
    hurry: '搞快点撒！花儿都等谢咯！',
    praise: '巴适得板！你这手简直秀翻天咯！',
    pity: '哎呀，莫老是针对我嘛，留条活路撒！',
    laugh: '哈哈哈哈，笑得我肚皮都痛咯！',
    oops: '遭了遭了，手滑点错咯！',
    suspect: '不对头哦，你娃肯定有名堂！',
    luck: '我的天，你这手气也太霸道了嘛！',
    again: '不得行不得行，再来一盘！',
    hello: '来咯来咯，都坐好没得？',
    wait: '等哈儿嘛，让我想一哈！',
    modest: '承让承让，今天手气硬是巴适！',
    giveup: '要得要得，算你凶，我服咯！',
    cheer: '雄起！雄起！莫虚他！',
    thanks: '谢咯哈，硬是够意思！',
    tease: '就这点儿本事嗦？再练哈儿嘛！',
    combo: '哎呀莫砸了嘛，脸都花咯！',
  },
  dongbei: {
    hurry: '磨叽啥呢老铁，黄花菜都凉透了！',
    praise: '哎呀妈呀，你这手整得老带劲了！',
    pity: '别可我一个人薅啊，给我留条活路呗！',
    laugh: '哈哈哈哈，哎呀妈呀，笑得我肚子疼！',
    oops: '哎呦喂，整岔劈了，手一哆嗦点错了！',
    suspect: '不对劲儿，你搁这儿跟我演呢吧？',
    luck: '你这啥手气啊，老天爷追着喂饭呢？',
    again: '不行不行，这把不算，再整一把！',
    hello: '来啦老铁们，瓜子都备好了没？',
    wait: '别催别催，容我寻思寻思！',
    modest: '承让承让，我就是瞎整的！',
    giveup: '拉倒吧，整不过你，我服了！',
    cheer: '都给我支棱起来！咱必须赢！',
    thanks: '谢了啊老铁，真够意思！',
    tease: '就这啊？我还没使劲儿呢！',
    combo: '别砸了别砸了，都成西红柿炒鸡蛋了！',
  },
  cantonese: {
    hurry: '快啲啦大佬，等到颈都长晒喇！',
    praise: '好嘢！呢手真系靓到冇朋友！',
    pity: '唔好成日针对我啦，畀条生路行下啦！',
    laugh: '哈哈哈哈，笑到我肚都痛埋！',
    oops: '哎呀哎呀，手震撳错咗添！',
    suspect: '喂，你肯定有古怪，唔好再演戏喇！',
    luck: '哗，你今日手气好到离晒谱喎！',
    again: '唔得唔得，再嚟一铺！',
    hello: '喂，各位靓仔靓女，开台喇！',
    wait: '等阵先，畀我谂一谂！',
    modest: '承让承让，好彩啫！',
    giveup: '好喇好喇，我认输，你犀利！',
    cheer: '加油呀！顶硬上！',
    thanks: '多谢晒，够义气！',
    tease: '就咁多咋？我仲未出力㗎！',
    combo: '唔好再掟喇，成面都系番茄呀！',
  },
  mandarin: {
    hurry: '快点出牌呀！再不出我就要睡着啦！',
    praise: '漂亮！这一手简直是教科书级别！',
    pity: '怎么又是我！放过我这个小可怜吧！',
    laugh: '哈哈哈哈，不行了，笑得我肚子疼！',
    oops: '完了完了，手滑了，这步能不能不算？',
    suspect: '等等！你这表情，绝对有问题！',
    luck: '天呐，这什么神仙手气，欧皇附体了吧！',
    again: '不服不服！敢不敢再来一局！',
    hello: '大家好呀！今天谁也别想跑！',
    wait: '稍等稍等，让我再想三秒钟！',
    modest: '承让承让，全靠同行衬托！',
    giveup: '好吧好吧，我认输，你赢了！',
    cheer: '加油加油！我们能赢！',
    thanks: '谢谢谢谢，你真是个大好人！',
    tease: '就这？我还没认真呢！',
    combo: '别砸啦别砸啦！我都成番茄酱啦！',
  },
  english: {
    hurry: 'Come on, hurry up! We\'re growing old here!',
    praise: 'Whoa! What a galaxy-brain move!',
    pity: 'Hey! Stop picking on me, give me a break!',
    laugh: 'Ha ha ha! Oh my gosh, my stomach hurts!',
    oops: 'Oh no, no, no! My finger slipped!',
    suspect: 'Hold on. You are definitely up to something!',
    luck: 'Are you kidding me? How are you this lucky?',
    again: 'That one didn\'t count! Let\'s go again!',
    hello: 'Hey hey hey! The party has arrived!',
    wait: 'Wait, wait, wait! Let me think!',
    modest: 'What can I say? I just got lucky!',
    giveup: 'Okay, okay, you win! I surrender!',
    cheer: 'Let\'s go! We can totally do this!',
    thanks: 'Aww, thank you! You\'re the best!',
    tease: 'Is that all you\'ve got? How adorable!',
    combo: 'Okay, okay, stop! I\'m covered in tomato!',
  },
}

/** 气泡里显示的文字；编号不认识时返回空串，由调用方决定怎么兜底 */
export function phraseText(pack: PackId, id: PhraseId): string {
  return TEXT[pack]?.[id] ?? ''
}
