import type { GameModule } from '../core/registry'
import { engine } from './engine'

export default {
  engine,
  view: () => import('./View.vue'),
  hotseat: true,
  options: [
    { key: 'first', label: '谁先手', type: 'select', choices: [{ value: 'random', label: '随机' }, { value: 'host', label: '房主执黑' }, { value: 'guest', label: '对手执黑' }] },
    { key: 'undo', label: '允许悔棋', type: 'switch' },
  ],
  rules: [
    { title: '目标', items: ['黑白轮流落子，横、竖、斜任意方向先连成五颗的一方获胜。', '采用自由规则：没有禁手，超过五颗也算赢。'] },
    { title: '操作', items: ['鼠标点击直接落子；手机上第一次点出现虚影，再点一次确认。', '对 AI 时悔棋会退回两手，回到你落子之前。'] },
  ],
} satisfies GameModule
