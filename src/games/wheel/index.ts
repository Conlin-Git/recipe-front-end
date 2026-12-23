import type { GameModule } from '../core/registry'
import { engine } from './engine'

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [1],
  options: [
    { key: 'per', label: '每人能投几个', hint: '自己玩时最多 12 个', type: 'select', choices: [1, 2, 3, 5].map((value) => ({ value, label: `${value} 个` })) },
    { key: 'drop', label: '抽中就拿掉', hint: '适合连续抽签、排顺序', type: 'switch' },
  ],
  rules: [
    { title: '怎么用', items: ['每个人把想去的餐厅、想看的电影写上转盘。', '谁都可以转，落点由服务器随机决定，所有人看到的是同一次转动。', '不服？再转一次。'] },
  ],
} satisfies GameModule
