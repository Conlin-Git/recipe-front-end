/** 每块布的布料：名字、纹样和三种颜色。颜色都从朱砂、抹茶、黄铜、晴空、樱粉、灰梅几支水彩里调，铺在一起不打架。 */
export type Weave = 'gingham' | 'stripe' | 'dot' | 'floral' | 'herring' | 'plaid' | 'zigzag' | 'star' | 'leaf' | 'cross' | 'scale' | 'argyle'
export interface Fabric { name: string; weave: Weave; base: string; ink: string; spark: string }

const f = (name: string, weave: Weave, base: string, ink: string, spark: string): Fabric => ({ name, weave, base, ink, spark })
/** 下标就是布的编号，最后一个是皮补丁 */
export const FABRICS: readonly Fabric[] = [
  f('红格小方', 'gingham', '#fbf0dc', '#d4553a', '#d4553a'),
  f('薄荷条纹', 'stripe', '#e2eed9', '#7eb892', '#2d7353'),
  f('奶油波点', 'dot', '#f8e6b4', '#c97a24', '#fffaf0'),
  f('藏青条纹', 'stripe', '#2f5a85', '#efe6d2', '#e6ae47'),
  f('蜜橘锯齿', 'zigzag', '#eda560', '#fff3dc', '#b9521f'),
  f('雾蓝碎花', 'floral', '#c3dbe4', '#fffaf0', '#d94a2b'),
  f('苔绿格纹', 'plaid', '#9bb074', '#5d7a48', '#f8e8ba'),
  f('蔷薇波点', 'dot', '#e0819a', '#fdebe6', '#fdebe6'),
  f('茶褐人字', 'herring', '#cfa477', '#8c6239', '#8c6239'),
  f('彩虹长带', 'stripe', '#f8ecd2', '#e0819a', '#4a9a94'),
  f('松石鱼鳞', 'scale', '#5aa39c', '#e0efe6', '#2f726c'),
  f('麦黄格子', 'gingham', '#fdf4da', '#dfa83a', '#dfa83a'),
  f('丁香小花', 'floral', '#c4a3bb', '#fff8f4', '#f0c455'),
  f('砖红格纹', 'plaid', '#c9553a', '#8c3220', '#f8dfb2'),
  f('天青菱格', 'argyle', '#abd0dd', '#6fa5c4', '#fffaf0'),
  f('墨绿叶纹', 'leaf', '#3c7257', '#b6d3a4', '#b6d3a4'),
  f('暮紫星夜', 'star', '#7a4d6e', '#f7dfa0', '#dcbcd0'),
  f('杏粉十字', 'cross', '#f8d2bd', '#c9553a', '#c9553a'),
  f('灰蓝人字', 'herring', '#94b3c4', '#4f7f9f', '#4f7f9f'),
  f('赤陶叶纹', 'leaf', '#d07a52', '#fbe5c9', '#fbe5c9'),
  f('靛蓝菱格', 'argyle', '#3f78a8', '#285580', '#f3dfa8'),
  f('桃粉格子', 'gingham', '#fdeee7', '#e58aa0', '#e58aa0'),
  f('抹茶波点', 'dot', '#a9c086', '#fbf6e2', '#fbf6e2'),
  f('海军锯齿', 'zigzag', '#f4e9d2', '#2f5a85', '#d4553a'),
  f('姜黄碎花', 'floral', '#e0a636', '#fff6df', '#b0441f'),
  f('雾紫鱼鳞', 'scale', '#ab88a1', '#f4e6ee', '#75506a'),
  f('青柠条纹', 'stripe', '#dee2a6', '#94ab55', '#fffbe9'),
  f('酒红星点', 'star', '#9c3a3f', '#f8dfb2', '#e2a196'),
  f('燕麦格纹', 'plaid', '#e6d3ad', '#b99660', '#4a9a94'),
  f('湖绿十字', 'cross', '#c6e2d1', '#37836a', '#37836a'),
  f('可可锯齿', 'zigzag', '#8c6550', '#f0d8b4', '#e6ae47'),
  f('玫瑰叶纹', 'leaf', '#eab6b6', '#a8485e', '#a8485e'),
  f('石青鱼鳞', 'scale', '#6796b8', '#e9f1ee', '#386a90'),
  f('皮补丁', 'dot', '#a8693d', '#7a4a26', '#7a4a26'),
]
/** 两位玩家的标记色，与布料区分开 */
export const TOKENS = [{ fill: '#d94a2b', deep: '#a63218' }, { fill: '#2d6699', deep: '#1f486e' }] as const
