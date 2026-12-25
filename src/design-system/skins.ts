/**
 * 皮肤：换季就换一支笔。一季一份，写明用哪支笔、什么颜色、什么箭头、怎么圈选、什么胶带；公共组件只引用 CSS 变量，不写季节判断。
 * 要加一套新的，在 SKINS 里多写一份，再到 season.ts 的 skin 里说明什么时候穿，组件不用动。
 *
 * 不进首屏：页面闲下来才下载，下载好之前各组件显示自己原来的描边。
 */
import { ICONS } from '../components/ui/handIcons'
import { repeatOf, tile, type Nib } from './pen'
import type { SkinName } from './season'

/** 圈在选中的字外面的一笔。d 是路径；late 的等圈画完才出现 */
export interface Stroke { d: string; width: number; color?: string; opacity?: number; dash?: string; late?: boolean; rough?: boolean }
export interface Skin {
  nib: Nib
  /** 边的颜色，浅、深各一 */
  line: [string, string]
  /** 圈选的颜色 */
  ring: [string, string]
  /** 主按钮、打开的开关这类深底上的线 */
  on?: string
  /** 把纸条粘在框上的那截胶带 */
  tape: string
  /** 下拉的箭头，画在 24×24 里。都挑当季天生朝下的东西，打开时整个转半圈 */
  caret: string
  loops: (loop: (n: number, dx?: number, dy?: number) => string, n: number) => Stroke[]
}

const O = 'stroke="#211b16" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"'
export const SKINS: Record<SkinName, Skin> = {
  // 水彩笔、花瓣
  spring: {
    nib: 'wash', line: ['#c04a70', '#f29ab5'], ring: ['#d63f6c', '#f58aa9'],
    tape: 'radial-gradient(circle at 5px 4px, #fffdf7 1.5px, transparent 1.8px) 0 0 / 10px 8px, #f3a5bd',
    caret: `<path d="M12 21.500C5.500 17 2.200 11.200 5.800 4.200L12 7.600 18.200 4.200C21.800 11.200 18.500 17 12 21.500Z" fill="#ffb8ce" ${O}/><path d="M12 18v-5.500M12 15.500l-2.300-3M12 15.500l2.300-3" fill="none" stroke="#c94a72" stroke-width="1.2" stroke-linecap="round"/>`,
    loops: (loop, n) => [{ d: loop(n), width: 7, opacity: 0.24 }, { d: loop(n), width: 1.9 }],
  },
  // 玻璃笔、一牙西瓜
  summer: {
    nib: 'glass', line: ['#23658f', '#86c0e6'], ring: ['#1f73ad', '#7cc0ee'],
    tape: 'repeating-linear-gradient(115deg, #fffdf7 0 3px, #7cbfe0 3px 8px)',
    caret: `<path d="M2.500 7.500Q12 1.800 21.500 7.500L12 22Z" fill="#fffdf7" ${O}/><path d="M5.900 9.300Q12 5.900 18.100 9.300L12 19Z" fill="#e2502f"/><path d="M2.500 7.500Q12 1.800 21.500 7.500L20.200 9.500Q12 4.800 3.800 9.500Z" fill="#2d8a5f" ${O}/><path d="M9.800 10.800v.8M14.200 10.800v.8M12 13.800v.8" ${O}/>`,
    loops: (loop, n) => [{ d: loop(n), width: 1.6 }, { d: loop(n + 1, 1, 1), width: 1, opacity: 0.6 }],
  },
  // 蜡笔、银杏叶
  autumn: {
    nib: 'crayon', line: ['#b35716', '#efa45c'], ring: ['#cf4f1c', '#f08a52'],
    tape: 'repeating-linear-gradient(90deg, rgba(166, 50, 24, .4) 0 3px, transparent 3px 9px), repeating-linear-gradient(0deg, rgba(166, 50, 24, .35) 0 2px, transparent 2px 6px), #ecb35c',
    caret: `<path d="M12 15.500Q12.300 19 14.200 22" fill="none" ${O}/><path d="M12 16.200C9.500 13.800 5 13.300 2 10.600 3.300 5.500 7.600 2.800 11 3.600L12 7.400 13 3.600C16.400 2.800 20.700 5.500 22 10.600 19 13.300 14.500 13.800 12 16.200Z" fill="#f2b632" ${O}/><path d="M11 12.600 7 8.300M13 12.600l4-4.300" fill="none" stroke="#b9750f" stroke-width="1.2" stroke-linecap="round"/>`,
    loops: (loop, n) => [{ d: loop(n), width: 3.6, rough: true }],
  },
  // 毛线针、屋檐下的冰棱；圈选用红毛线，和方糖的围巾是一套
  winter: {
    nib: 'stitch', line: ['#46749a', '#a5c9e5'], ring: ['#cb3f2c', '#ee7a5f'],
    tape: 'linear-gradient(135deg, #fffdf7 25%, transparent 25.5%) 0 3px / 8px 8px, linear-gradient(225deg, #fffdf7 25%, transparent 25.5%) 0 3px / 8px 8px, #cf4a36',
    caret: `<path d="M3.500 6H20.500C20 9.500 19.200 11.500 18 14 17.200 11.500 16.700 10.500 15.800 9.800 15.200 14 13.700 18.500 12 22 10.300 18.500 8.800 14 8.200 9.800 7.300 10.500 6.800 11.500 6 14 4.800 11.500 4 9.500 3.500 6Z" fill="#cdeaf8" ${O}/><path d="M11 10.500q.2 3 1 5" fill="none" stroke="#fffdf7" stroke-width="1.5" stroke-linecap="round"/><path d="M2.300 6.300Q1.800 3.200 5 3.600 6.500 1.400 9.300 2.700 12 .8 14.700 2.700 17.500 1.400 19 3.600 22.200 3.200 21.700 6.300 17 7.800 12 6.900 7 7.800 2.300 6.300Z" fill="#fffdf7" ${O}/>`,
    loops: (loop, n) => [{ d: loop(n), width: 3.4 }, { d: loop(n), width: 1.3, color: '#fff3e2', opacity: 0.75, dash: '1.6 3.4', late: true }],
  },
  // 洒金笔、倒贴的福：平时倒着，打开转半圈就正了
  eve: {
    nib: 'gold', line: ['#a06c12', '#e6b94f'], ring: ['#c8321f', '#f0745a'], on: '#ffdc80',
    tape: 'radial-gradient(circle, #f6d365 1.2px, transparent 1.5px) 0 0 / 8px 7px, #c93a25',
    caret: `<g transform="rotate(180 12 12) scale(.75)" stroke="#211b16" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none">${ICONS.fu}</g>`,
    loops: (loop, n) => [{ d: loop(n), width: 2.6 }, { d: loop(n + 1, 1, 1), width: 1.3, color: '#d9a02a' }],
  },
  // 四季关掉时，以及对局里：一支墨线，不抢棋盘的风头
  plain: {
    nib: 'ink', line: ['#6a5d50', '#b7ab9b'], ring: ['#d94a2b', '#ef6a46'], tape: 'rgba(196, 175, 138, .75)',
    caret: '<path d="M4.500 8.200Q8.500 12 12.200 16.200 15.200 11.800 19.800 7.900" fill="none" stroke="var(--text-h)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    loops: (loop, n) => [{ d: loop(n), width: 2.2 }],
  },
}

/** 三种手势，按第几个选项轮着用，免得每个圈都一模一样 */
const LOOPS = [
  [[0.1, 0.2], [0.36, -0.03, 0.8, -0.04, 0.95, 0.26], [1.07, 0.54, 0.9, 0.96, 0.52, 1], [0.18, 1.03, -0.05, 0.8, 0.02, 0.46], [0.08, 0.12, 0.38, 0.01, 0.7, 0.09]],
  [[0.88, 0.14], [0.62, -0.06, 0.16, -0.02, 0.04, 0.34], [-0.06, 0.68, 0.14, 1.02, 0.5, 1.01], [0.86, 1, 1.06, 0.76, 0.98, 0.42], [0.93, 0.16, 0.7, 0.03, 0.4, 0.07]],
  [[0.05, 0.62], [-0.04, 0.22, 0.24, 0, 0.54, -0.01], [0.88, -0.02, 1.05, 0.24, 0.99, 0.54], [0.93, 0.9, 0.62, 1.02, 0.36, 0.99], [0.14, 0.96, 0, 0.78, 0.07, 0.44]],
]
/** 按字的大小现算一圈 */
export function ringOf(skin: SkinName, w: number, h: number, n = 0): Stroke[] {
  const loop = (k: number, dx = 0, dy = 0) => LOOPS[k % LOOPS.length]!.map((p, i) => (i ? 'C' : 'M') + p.map((v, j) => (j % 2 ? v * h + dy : v * w + dx).toFixed(1)).join(' ')).join('')
  return SKINS[skin].loops(loop, n)
}

/** 画好的都留着，换来换去不用再画 */
const drawn = new Map<string, Record<string, string>>()
function dye(name: SkinName, dark: boolean): Record<string, string> {
  const key = `${name}-${dark}`, kept = drawn.get(key)
  if (kept) return kept
  const { nib, on = 'rgba(255, 248, 232, .78)', ...skin } = SKINS[name], hue = skin.line[dark ? 1 : 0], paper = dark ? '#231f1b' : '#fffdf7', mix = (keep: number) => `color-mix(in srgb, ${hue} ${keep}%, ${paper})`
  // 重笔只留给能点的大件；弹窗和小图标键用淡一档的，不然一层套一层太吵
  const line = dark ? mix(82) : hue, soft = mix(dark ? 48 : 44)
  const vars: Record<string, string> = {
    '--pen-line': hue, '--pen-ring': skin.ring[dark ? 1 : 0], '--pen-tape': skin.tape, '--pen-tile': repeatOf(nib),
    '--pen-ctl': tile(nib, 13, line), '--pen-ctl-soft': tile(nib, 13, soft), '--pen-ctl-on': tile(nib, 13, on), '--pen-ctl-bad': tile(nib, 13, dark ? '#c4655c' : '#cf6a62'),
    '--pen-pill': tile(nib, 18, line), '--pen-pill-on': tile(nib, 18, on), '--pen-sheet': tile(nib, 22, soft),
  }
  // 选中的小签在深色下是浅底，线要反过来用深的
  vars['--pen-chip-on'] = dark ? tile(nib, 18, '#6b5f52') : vars['--pen-pill-on']!
  drawn.set(key, vars)
  return vars
}
/** 给整站换上这支笔 */
export function wear(name: SkinName, dark: boolean) {
  const root = document.documentElement
  root.dataset.skin = name
  for (const [key, value] of Object.entries(dye(name, dark))) root.style.setProperty(key, value)
}
