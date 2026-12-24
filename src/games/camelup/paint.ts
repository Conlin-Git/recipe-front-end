/** 骆驼与道具的木作配色，明暗主题共用。描边统一松烟墨，靠身体的色相和明度分清每一只。 */
export interface Coat { body: string; shade: string; light: string; cloth: string; line: string; ink: string }
const LINE = '#211b16'
/** 顺序与骆驼编号一致：红黄绿蓝白，疯狂黑、疯狂白。ink 是压在这个颜色上的字色；疯狂白带一点樱粉，和普通白驼叠在一起也分得开 */
export const COATS: Coat[] = [
  { body: '#d94a2b', shade: '#a63218', light: '#f3a184', cloth: '#f6d365', line: LINE, ink: '#fffdf7' },
  { body: '#efbc4a', shade: '#c4821a', light: '#fce6ae', cloth: '#a63218', line: LINE, ink: '#3a2606' },
  { body: '#3f8f63', shade: '#276347', light: '#94c9a8', cloth: '#f7e3b0', line: LINE, ink: '#fffdf7' },
  { body: '#2d6699', shade: '#1f486e', light: '#86b4d8', cloth: '#fbe6b8', line: LINE, ink: '#fffdf7' },
  { body: '#fffaf0', shade: '#d6c8ab', light: '#fffdf7', cloth: '#d94a2b', line: LINE, ink: '#3a3020' },
  { body: '#594c42', shade: '#3a302a', light: '#a08f7e', cloth: '#ef8a46', line: LINE, ink: '#fffdf7' },
  { body: '#f0d3db', shade: '#cb9fae', light: '#fffdf7', cloth: '#8a5a7c', line: LINE, ink: '#4a2c40' },
]
export const ASSETS = ['camel-red', 'camel-yellow', 'camel-green', 'camel-blue', 'camel-white', 'camel-black', 'camel-crazy-white']
