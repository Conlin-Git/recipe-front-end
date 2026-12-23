/** 30 套房产的名字，从最寒酸到最豪华；下标 0 对应 1 号。 */
export const HOUSE_NAMES: readonly string[] = [
  '纸箱小窝', '水泥管之家', '野地帐篷', '铁皮棚屋', '退役大巴', '拖挂小屋',
  '叠层集装箱', '树杈小屋', '冰砖圆屋', '草原毡房', '蘑菇矮屋', '湖畔船屋',
  '林间木屋', '风车磨坊', '红砖排屋', '岬角灯塔', '白墙小院', '谷仓农庄',
  '玻璃花房', '海上吊脚楼', '梧桐洋楼', '悬崖平层', '泳池别墅', '葡萄酒庄',
  '云顶公寓', '环礁岛宅', '护城古堡', '雪峰金顶', '深海穹顶', '环月别墅',
]
export const nameOfHouse = (house: number) => HOUSE_NAMES[house - 1] ?? '房产'
/** 每 6 套一档，决定牌框颜色 */
export const TIERS = ['将就', '安身', '舒适', '豪华', '传奇'] as const
export const tierOf = (house: number) => Math.min(4, Math.floor((house - 1) / 6))
