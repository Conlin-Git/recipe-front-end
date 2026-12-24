/** 四大空间：顶栏胶囊、手机底栏、快捷面板共用。match 决定子页面归到哪个空间下高亮。 */
export interface Space { to: string; label: string; icon: string; match: (path: string) => boolean }
/** 从原来「生活」里收编到开桌的桌面小玩具，地址保持不变 */
const TOYS = /^\/life\/(ambience|beat|pixel|typing)(\/|$)/

export const SPACES: Space[] = [
  { to: '/', label: '客厅', icon: '🏠', match: (p) => p === '/' },
  { to: '/games', label: '开桌', icon: '🃏', match: (p) => p.startsWith('/games') || TOYS.test(p) },
  { to: '/kitchen', label: '厨房', icon: '🍳', match: (p) => p.startsWith('/kitchen') || p.startsWith('/recipe/') || (p.startsWith('/life') && !TOYS.test(p)) },
  { to: '/study', label: '书房', icon: '📖', match: (p) => /^\/(study|chat|gaokao)(\/|$)/.test(p) },
]
export const spaceOf = (path: string) => SPACES.find((s) => s.match(path))
