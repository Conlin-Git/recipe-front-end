/** 每块布的布料：名字、纹样和三种颜色。颜色取自同一组旧布色，铺在一起不打架。 */
export type Weave = 'gingham' | 'stripe' | 'dot' | 'floral' | 'herring' | 'plaid' | 'zigzag' | 'star' | 'leaf' | 'cross' | 'scale' | 'argyle'
export interface Fabric { name: string; weave: Weave; base: string; ink: string; spark: string }

const f = (name: string, weave: Weave, base: string, ink: string, spark: string): Fabric => ({ name, weave, base, ink, spark })
/** 下标就是布的编号，最后一个是皮补丁 */
export const FABRICS: readonly Fabric[] = [
  f('红格小方', 'gingham', '#f6ead6', '#c4574a', '#c4574a'),
  f('薄荷条纹', 'stripe', '#dfeadb', '#7fa98c', '#4f7f68'),
  f('奶油波点', 'dot', '#f3dfae', '#c0762f', '#fff8e6'),
  f('藏青条纹', 'stripe', '#3f5878', '#dfe6ea', '#c98a4b'),
  f('蜜橘锯齿', 'zigzag', '#e8a765', '#fbeed3', '#b5622f'),
  f('雾蓝碎花', 'floral', '#c4d8e2', '#fdfaf0', '#c4574a'),
  f('苔绿格纹', 'plaid', '#8fa06f', '#5a6d48', '#f1e2b0'),
  f('蔷薇波点', 'dot', '#cf7f86', '#f9e8e2', '#f9e8e2'),
  f('茶褐人字', 'herring', '#c39b72', '#8a6347', '#8a6347'),
  f('彩虹长带', 'stripe', '#f2e6cf', '#cf7f86', '#4f8f8c'),
  f('松石鱼鳞', 'scale', '#5f9d99', '#d8ebe4', '#3a7672'),
  f('麦黄格子', 'gingham', '#faf0d4', '#d6a53f', '#d6a53f'),
  f('丁香小花', 'floral', '#b9aed3', '#fbf6fb', '#e2b04c'),
  f('砖红格纹', 'plaid', '#b75c47', '#7f3a30', '#f0d9ae'),
  f('天青菱格', 'argyle', '#a9c9d4', '#6f9fb3', '#fdfaf0'),
  f('墨绿叶纹', 'leaf', '#4f7060', '#b9cfa4', '#b9cfa4'),
  f('暮紫星夜', 'star', '#5f5180', '#f2dfa4', '#c9b9e2'),
  f('杏粉十字', 'cross', '#f2cdb6', '#b75c47', '#b75c47'),
  f('灰蓝人字', 'herring', '#8ea6b8', '#5c7890', '#5c7890'),
  f('赤陶叶纹', 'leaf', '#cf8059', '#f8e3c6', '#f8e3c6'),
  f('靛蓝菱格', 'argyle', '#4b6a93', '#334d72', '#e9d9a8'),
  f('桃粉格子', 'gingham', '#fbeae3', '#d9838a', '#d9838a'),
  f('抹茶波点', 'dot', '#a6b985', '#f6f1dc', '#f6f1dc'),
  f('海军锯齿', 'zigzag', '#eee3cc', '#4b6a93', '#b75c47'),
  f('姜黄碎花', 'floral', '#d9a645', '#fdf5dc', '#a4502f'),
  f('雾紫鱼鳞', 'scale', '#a792b8', '#efe4f1', '#7d6694'),
  f('青柠条纹', 'stripe', '#d5dba2', '#8fa257', '#fbf8e4'),
  f('酒红星点', 'star', '#8f3f4e', '#f3d9b4', '#d99a97'),
  f('燕麦格纹', 'plaid', '#dccaa6', '#b08e60', '#5f8a86'),
  f('湖绿十字', 'cross', '#bfdccf', '#3f7d6e', '#3f7d6e'),
  f('可可锯齿', 'zigzag', '#8a6550', '#e7cfae', '#d6a53f'),
  f('玫瑰叶纹', 'leaf', '#e2b3b0', '#9c4d58', '#9c4d58'),
  f('石青鱼鳞', 'scale', '#6d8fae', '#e5eef2', '#456788'),
  f('皮补丁', 'dot', '#9a6236', '#7a4a26', '#7a4a26'),
]
/** 两位玩家的标记色，与布料区分开 */
export const TOKENS = [{ fill: '#d8344f', deep: '#8f1b31' }, { fill: '#2f6fd6', deep: '#1b4590' }] as const
