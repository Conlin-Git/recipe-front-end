import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  hotseat: true,
  options: [
    { key: 'rounds', label: '回合上限', hint: '打满后按总资产排名', type: 'select', choices: [{ value: 15, label: '15 回合' }, { value: 20, label: '20 回合' }, { value: 30, label: '30 回合' }, { value: 50, label: '50 回合' }, { value: 0, label: '不限' }] },
    { key: 'auctions', label: '不买就拍卖', hint: '关闭后没人买的地留在原处', type: 'switch' },
  ],
  explain,
  summarize,
  hint: true,
  undo: true,
  guide,
  rules: [
    { title: '目标', items: ['让其他人破产，自己留到最后。到了回合上限，总资产（现金 + 地价 + 房屋造价，抵押的地按一半算）最高的人获胜。'] },
    { title: '移动', items: ['每人开局 1500 元，掷两颗骰子前进，经过或停在起点领 200 元。', '掷出双数可以再走一次；连续三次双数直接进监狱。'] },
    { title: '买地与拍卖', items: ['停在没有主人的地上可以按标价买下；不买就拍卖，所有人轮流加价，每次至少加 10 元。', '停在别人的地上自动付租金。集齐一种颜色，空地租金翻倍。', '车站持有越多越贵：25、50、100、200。公用事业按骰子点数的 4 倍或 10 倍收。'] },
    { title: '盖房', items: ['集齐同色且都没抵押才能盖房，要一栋一栋均衡地盖，第五级是酒店。', '银行只有 32 栋房、12 家酒店，用完就盖不了。拆房退一半造价，也要均衡拆。', '银行房子不够换酒店时，拆酒店会直接拆到够用为止。'] },
    { title: '抵押与破产', items: ['抵押得到地价的一半，期间不收租；赎回时多付 10% 利息。', '付不起时先抵押、拆房或交易，凑够自动付清。全部变卖也不够就破产，资产归债主；欠银行的话地回到市场。'] },
    { title: '监狱', items: ['出狱有三种办法：掷出双数、付 50 元、用出狱卡。第三回合还没掷出双数，就必须付 50 元离开。', '蹲监狱时照样收租。走到探监格不算坐牢。'] },
    { title: '交易', items: ['自己回合里可以向任何人提出交换：地、现金、出狱卡都行，每回合最多三次。', '同色地块上有房子时，整组都不能交易。抵押中的地原样转手，由新主人赎回。'] },
    { title: '操作', items: ['点棋盘上的地可以看地契。手机上双指缩放棋盘，在下方资产列表里盖房和抵押。'] },
  ],
} satisfies GameModule
