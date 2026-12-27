import { extensionFields } from '../core/extensions'
import type { CustomModule } from '../core/registry'
import { guide } from './guide'

export default {
  custom: true,
  options: [...extensionFields('jump')],
  view: () => import('./View.vue'),
  guide,
  rules: [
    { title: '怎么跳', items: ['按住屏幕、鼠标或空格蓄力，松开起跳，按得越久跳得越远。', '落到下一块平台得 1 分，没跳出当前平台不扣分，落空则结束。'] },
    { title: '连击', items: ['落在平台正中心的白点附近算 Perfect，第 1、2、3 次连续命中分别得 2、4、6 分，以此类推。', '分数越高，平台越小、间距越大。'] },
    { title: '小技巧', items: ['先跳几次找手感：平台越远按得越久，时间和距离成正比。', '瞄准平台中心而不是边缘，连击断了分数差很多。', '成绩会记进排行榜，只保留每个人的最好成绩。'] },
  ],
} satisfies CustomModule
