import type { GameModule } from '../core/registry'
import { engine, type UndercoverAction } from './engine'
import { guide } from './guide'
import { THEMES } from './words'

export default {
  engine,
  view: () => import('./View.vue'),
  options: [
    { key: 'theme', label: '词语主题', type: 'select', choices: ['', ...THEMES].map((value) => ({ value, label: value || '不限' })) },
    { key: 'seconds', label: '每人发言时间', type: 'select', choices: [30, 60, 90, 120].map((value) => ({ value, label: `${value} 秒` })) },
    { key: 'blank', label: '加入白板', hint: '5 人以上生效，白板没有词，要靠听混过去', type: 'switch' },
    { key: 'llm', label: 'AI 现编词语', hint: '实验功能，出词要等几秒；没编出来就用内置词库', type: 'switch' },
  ],
  explain: (_s, _seat, a: UndercoverAction) => ({ text: a.type === 'words' ? '主持人发词' : a.type === 'say' ? `描述「${a.text}」` : a.type === 'vote' ? (a.target < 0 ? '弃票' : `投给 @${a.target}`) : '时间到，进入下一步' }),
  guide,
  rules: [
    { title: '身份', items: ['大多数人拿到同一个词，卧底拿到一个很像的词。卧底并不知道自己是卧底。', '3–6 人一名卧底，7–8 人两名。'] },
    { title: '流程', items: ['轮流用一句话描述自己的词，不能直接说出来。', '全部说完后同时投票，得票最多的人出局并公开身份。平票加投一轮，仍平票则无人出局。'] },
    { title: '胜负', items: ['所有卧底（和白板）出局，平民获胜。', '卧底人数不少于平民时，卧底获胜。'] },
    { title: '小技巧', items: ['第一轮说得宽一点：太具体会让卧底猜到平民的词。', '听到和自己的词对不上的描述，先想想会不会自己才是卧底。', '超时没说话会自动跳过；投票可以弃票。'] },
  ],
} satisfies GameModule
