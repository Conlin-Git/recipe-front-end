import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain } from './explain'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  hotseat: true,
  // 最后一座地标盖好以后，全城的灯一栋一栋亮起来
  outro: 1400,
  options: [{ key: 'harbor', label: '港口扩展', hint: '多 10 种建筑，港口和机场也要建成；市场改为 10 摞随机供应', type: 'switch' }],
  explain,
  hint: true,
  undo: true,
  guide,
  rules: [
    { title: '目标', items: ['掷骰子收租、买建筑，最先建成全部地标的人立刻获胜。基础版 4 个地标，港口扩展 6 个。'] },
    { title: '一个回合', items: ['掷骰子，按点数结算收入，然后买一张建筑或建一座地标，也可以不买。', '建成火车站后可以选择掷 1 颗或 2 颗。'] },
    { title: '四种颜色', items: ['按红、蓝、绿、紫的顺序结算。', '红色：别人掷出时，向掷骰的人收钱。从掷骰者开始逆时针依次收，付不起就能付多少付多少。', '蓝色：任何人掷出都有收入。', '绿色：只有自己掷出才有收入。', '紫色：只有自己掷出才生效，每种限一张。'] },
    { title: '地标', items: ['火车站：可以掷两颗。购物中心：餐饮和商店每张收入多 1 块。', '游乐场：掷出两颗相同再来一回合。广播塔：每回合可以重掷一次，颗数不变。'] },
    { title: '港口扩展', items: ['港口：两骰合计 10 点以上可以加 2。机场：这回合什么都不买就拿 10 块。', '市政厅开局就有：买之前一块钱都没有时补 1 块。', '寿司吧、鲭鱼船、金枪鱼船要先建成港口才有收入。金枪鱼船触发时再掷两颗，所有人按同一个点数拿钱。', '市场始终有 10 摞不同的建筑，买空一摞就从牌堆补上。'] },
    { title: '操作', items: ['点市场里的卡看效果，再点「买下」。灰掉的卡会写明还差几块。', '点对手的城可以放大查看。'] },
  ],
} satisfies GameModule
