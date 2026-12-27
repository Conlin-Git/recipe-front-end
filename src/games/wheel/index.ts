import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [1],
  options: [
    { key: 'per', label: '每人能投几个', hint: '自己玩时最多 12 个', type: 'select', choices: [1, 2, 3, 5].map((value) => ({ value, label: `${value} 个` })) },
    { key: 'drop', label: '抽中就拿掉', hint: '适合连续抽签、排顺序', type: 'switch' },
    ...extensionFields('wheel'),
  ],
  guide,
  rules: [
    { title: '怎么用', items: ['每个人把想去的餐厅、想看的电影写上转盘。', '谁都可以转，落点由服务器随机决定，所有人看到的是同一次转动。', '不服？再转一次。'] },
    { title: '写选项', items: ['每个选项 1–14 个字，不能和转盘上已有的重复，最多放 24 个。', '只能拿掉自己写的选项，房主可以拿掉任何人的。', '至少有两个选项才能转。'] },
    { title: '还能这样用', items: ['打开「抽中就拿掉」，连续转就能排座位、分顺序、抽惩罚。抽中的在下一次转之前拿掉，只剩一个时就不用再转了。', '转盘下面会留着最近 8 次的结果，方便回看。'] },
  ],
} satisfies GameModule
