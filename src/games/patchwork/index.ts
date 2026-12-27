import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'

export default {
  engine,
  options: extensionFields('patchwork'),
  view: () => import('./View.vue'),
  hotseat: true,
  explain,
  summarize,
  hint: true,
  undo: true,
  // 走格子、领纽扣要演一小会儿，AI 连着走时留出看清的时间
  aiDelay: () => 900,
  outro: 2400,
  guide,
  rules: [
    { title: '可选扩展', items: ['连片缝要求新布与至少两块不同的旧布共边，皮补丁除外。返款不超过布价。','赶工针每人一次，时间至少两格的布可多付两枚纽扣少走一格。必须付足全价和赶工费，再返款。'] },
    { title: '目标', items: ['两个人各拼一床 9×9 的被子。结束时每枚纽扣算 1 分，每个空格扣 2 分，分高者胜。', '开局每人 5 枚纽扣和一床空被子。'] },
    { title: '轮到谁', items: ['时间轨共 53 格，永远由落后的人行动，所以一个人可能连走好几步。', '两人在同一格时，后到的人叠在上面，由他先走。开局由谁先走是随机的。'] },
    { title: '买布', items: ['布围成一圈，只能买指示物前面的三块。付纽扣，指示物移到那块布的位置，跳过的布排到队尾。', '布的形状、价格、时间和收入是本站自己配平的，和实体版不同。', '布可以旋转、翻面，要整块放在被子里，不能盖住别的布，放好就不能再动。', '放好后按这块布的时间代价往前走。'] },
    { title: '前进', items: ['不买布时，走到对手前面一格，走几格得几枚纽扣。', '买不起或放不下时只能前进。'] },
    { title: '收入点', items: ['走过或停在第 5、11、17、23、29、35、41、47、53 格时，被子上有几颗纽扣就领几枚。刚买的布也算。'] },
    { title: '皮补丁', items: ['第一个走过或停在第 26、32、38、44、50 格的人，拿走那里的 1×1 皮补丁，马上补一个空格。', '被子已经没有空格时，皮补丁作废。'] },
    { title: '7×7 奖励', items: ['第一个把任意一块 7×7 区域完全填满的人加 7 分，只有一份。'] },
    { title: '结束与计分', items: ['到终点就停住，超出的步数不走；用前进走到终点时，只按实际走的格数得纽扣。', '两人都到终点后结算：剩余纽扣，减去空格数的两倍，加上 7×7 奖励。', '同分时先到终点的人获胜。'] },
    { title: '操作', items: ['点一块布选中，再点被子上的格子预放。绿色能放，红色不行，确认后才算数。', '电脑上按 R 旋转、F 翻面、方向键微调、回车确认、Esc 重选。', '点对手的小被子可以放大看。'] },
  ],
} satisfies GameModule
