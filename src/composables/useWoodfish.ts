/** 敲木鱼：首页提问条上的那只和桌角的那只敲法一样。 */
import { ref } from 'vue'
import { play, vibrate } from '../design-system/sound'
import { trackAct } from './useAchievements'

const MERITS = ['心静 +1', '手气 +1', '灵感 +1', '不慌 +1', '胃口 +1']
let hits = 0

export function useWoodfish() {
  const floats = ref<Array<{ id: number; text: string; hot: boolean }>>([])
  /** 每敲一下加一，用来重放形变 */
  const bump = ref(0)
  let combo = 0, struck = -Infinity
  function knock() {
    const now = performance.now()
    // 跟得上节奏才算连击：太久没敲从头数
    combo = now - struck < 900 ? combo + 1 : 1
    struck = now
    bump.value++
    play('woodfish')
    vibrate(8)
    const id = ++hits
    floats.value = [...floats.value.slice(-5), { id, text: combo >= 5 ? `${MERITS[id % MERITS.length]!.slice(0, 2)} ×${combo}` : MERITS[id % MERITS.length]!, hot: combo >= 5 }]
    setTimeout(() => { floats.value = floats.value.filter((f) => f.id !== id) }, 950)
    if (hits === 9) trackAct('fidget')
  }
  return { floats, bump, knock }
}
