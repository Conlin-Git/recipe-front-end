import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain } from './explain'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  hotseat: true,
  options: [
    { key: 'first', label: '谁先手', type: 'select', choices: [{ value: 'random', label: '随机' }, { value: 'host', label: '房主执黑' }, { value: 'guest', label: '对手执黑' }] },
    { key: 'undo', label: '允许悔棋', type: 'switch' },
  ],
  explain,
  hint: true,
  foresee: (action) => action?.type === 'place',
  guide,
  rules: [
    { title: '目标', items: ['黑白轮流落子，横、竖、斜任意方向先连成五颗的一方获胜。', '采用自由规则：没有禁手，超过五颗也算赢。'] },
    { title: '操作', items: ['鼠标点击直接落子；手机上第一次点出现虚影，再点一次确认。', '对 AI 时悔棋会退回两手，回到你落子之前。', '联机时只能收回自己刚下的一手，对方应了就不能悔。'] },
    { title: '小技巧', items: ['开局抢中心，四个方向都能发展。', '每一手先看对方有没有活三或冲四，有就必须先挡。', '一手棋同时形成两个威胁（双三、四三），对方只能挡住一个。'] },
  ],
} satisfies GameModule
