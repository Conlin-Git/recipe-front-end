/** 固定的拟物色：地形、国王与皇冠不随明暗主题变化。 */
/** 六种地形的主色，顺序与 TERRAINS 一致 */
export const PALETTE = ['#eec04e', '#2f7048', '#4391cf', '#9ccb62', '#84785a', '#5c5868'] as const
/** 四个座位的国王与城堡：明度拉开，不只靠色相区分 */
export const ROYALS = [
  { name: '红', main: '#d8433a', dark: '#8f231d', line: '#fff4e8' },
  { name: '蓝', main: '#3558cf', dark: '#1d3388', line: '#eef3ff' },
  { name: '白', main: '#f5efe0', dark: '#a99c7f', line: '#3b3527' },
  { name: '黑', main: '#3a3e4b', dark: '#1b1d25', line: '#f3f4f8' },
] as const
/** 终局演出总时长的上限，外壳据此决定何时弹出结算 */
export const FINALE = 5200
