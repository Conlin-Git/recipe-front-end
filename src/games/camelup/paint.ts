/** 骆驼与道具的拟物配色，明暗主题共用。 */
export interface Coat { body: string; shade: string; light: string; cloth: string; line: string; ink: string }
/** 顺序与骆驼编号一致：红黄绿蓝白，疯狂黑、疯狂白。ink 是压在这个颜色上的字色 */
export const COATS: Coat[] = [
  { body: '#d8402e', shade: '#a62a1c', light: '#f0705e', cloth: '#f6d58b', line: '#4a120b', ink: '#ffffff' },
  { body: '#f2b81f', shade: '#c58a0c', light: '#ffd968', cloth: '#a8452b', line: '#573a03', ink: '#3d2900' },
  { body: '#3c9a4c', shade: '#256e34', light: '#6cc27a', cloth: '#f3dfa0', line: '#0e3317', ink: '#ffffff' },
  { body: '#2f7bd0', shade: '#1c559b', light: '#69a8ec', cloth: '#f7e3b0', line: '#0c2748', ink: '#ffffff' },
  { body: '#f5f1e6', shade: '#cfc5ae', light: '#ffffff', cloth: '#c2503a', line: '#5b4f3a', ink: '#3a3020' },
  { body: '#35323d', shade: '#1b1922', light: '#5e596b', cloth: '#ff8a3d', line: '#08070b', ink: '#ffffff' },
  { body: '#d5cdea', shade: '#a79bc8', light: '#efeaff', cloth: '#6b3fb0', line: '#3b2b60', ink: '#33245a' },
]
export const ASSETS = ['camel-red', 'camel-yellow', 'camel-green', 'camel-blue', 'camel-white', 'camel-black', 'camel-crazy-white']
