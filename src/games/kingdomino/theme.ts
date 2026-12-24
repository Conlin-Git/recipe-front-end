/** 固定的拟物色：地形、国王与皇冠不随明暗主题变化。 */
/** 六种地形的主色，顺序与 TERRAINS 一致 */
export const PALETTE = ['#efc252', '#3d7d59', '#6aa6c6', '#aed388', '#9d8c66', '#675d62'] as const
/** 四个座位的国王与城堡：明度拉开，不只靠色相区分 */
export const ROYALS = [
  { name: '红', main: '#d94a2b', dark: '#9c3018', line: '#fffdf7' },
  { name: '蓝', main: '#2d6699', dark: '#1c4468', line: '#fffdf7' },
  { name: '白', main: '#fffdf7', dark: '#c4b698', line: '#211b16' },
  { name: '黑', main: '#4a4037', dark: '#2c251f', line: '#fffdf7' },
] as const
/** 终局演出总时长的上限，外壳据此决定何时弹出结算 */
export const FINALE = 5200
