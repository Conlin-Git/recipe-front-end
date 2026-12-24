/** 互动道具表：加一个道具只要放一张图、写一行配置，不用改其他代码。编号要和服务端允许的格式一致：小写字母、数字、横线。 */
import type { SoundName } from '../../design-system/sound'
import type { PhraseId } from './phrases'
import cheers from './assets/props/cheers.webp'
import egg from './assets/props/egg.webp'
import flowers from './assets/props/flowers.webp'
import rocket from './assets/props/rocket.webp'
import slipper from './assets/props/slipper.webp'
import snowball from './assets/props/snowball.webp'
import thunder from './assets/props/thunder.webp'
import tomato from './assets/props/tomato.webp'

/** 命中效果：splat 汁液、petals 花瓣、bonk 弹开冒星、fizz 泡沫、blast 爆炸、zap 电击、frost 雪花 */
export type HitKind = 'splat' | 'petals' | 'bonk' | 'fizz' | 'blast' | 'zap' | 'frost'
export interface PropDef {
  id: string
  name: string
  /** 连击横幅里的动词短语：「触发 5 连番茄暴击」 */
  combo: string
  /** 命中时蹦出来的漫画拟声词 */
  word: string
  image: string
  hit: HitKind
  colors: [string, string, ...string[]]
  sfx: SoundName
  vibrate: number[]
  /** 连击满 5 次时，挨砸的人喊的那句方言 */
  cry?: PhraseId
  /** 善意的道具不抖头像 */
  kind?: boolean
  /** 飞行时转几圈 */
  spin: number
}
export const PROPS: PropDef[] = [
  { id: 'tomato', name: '砸番茄', combo: '番茄暴击', word: '啪叽!', image: tomato, hit: 'splat', colors: ['#d94a2b', '#a63218', '#ff9e82', '#2d7353'], sfx: 'splat', vibrate: [15, 25, 45], spin: 1.5, cry: 'combo' },
  { id: 'egg', name: '扔鸡蛋', combo: '鸡蛋暴击', word: '咔嚓!', image: egg, hit: 'splat', colors: ['#fdfbf2', '#ffc933', '#fff3c4', '#f5e8d0'], sfx: 'crack', vibrate: [12, 20, 30], spin: 1.25 },
  { id: 'slipper', name: '丢拖鞋', combo: '拖鞋暴击', word: '咣!', image: slipper, hit: 'bonk', colors: ['#f6d365', '#fffdf7'], sfx: 'slap', vibrate: [30, 20, 30], spin: 3 },
  { id: 'snowball', name: '砸雪球', combo: '雪球暴击', word: '冻住!', image: snowball, hit: 'frost', colors: ['#e4f0f8', '#8fbfe0', '#fffdf7'], sfx: 'frost', vibrate: [15, 20, 20], spin: 1 },
  { id: 'thunder', name: '放闪电', combo: '雷霆暴击', word: '噼啪⚡', image: thunder, hit: 'zap', colors: ['#f6d365', '#fffdf7', '#6ea5d8'], sfx: 'zap', vibrate: [60, 30, 60], spin: 0 },
  { id: 'flowers', name: '送鲜花', combo: '鲜花攻势', word: '送你花~', image: flowers, hit: 'petals', colors: ['#e66487', '#ffc6d9', '#f6d365', '#c79ab8'], sfx: 'sparkle', vibrate: [12], kind: true, spin: 0.15 },
  { id: 'cheers', name: '干一杯', combo: '豪饮攻势', word: '干杯✨', image: cheers, hit: 'fizz', colors: ['#ffc83d', '#fff7df', '#ffe9a8'], sfx: 'clink', vibrate: [12, 30, 12], kind: true, spin: 0.1 },
  { id: 'rocket', name: '放火箭', combo: '火箭升空', word: '嗖——嘭!', image: rocket, hit: 'blast', colors: ['#ef6a46', '#f6d365', '#e66487', '#6ea5d8', '#fffdf7'], sfx: 'blast', vibrate: [20, 20, 70], kind: true, spin: 0 },
]
export const propById = (id: string) => PROPS.find((p) => p.id === id)
