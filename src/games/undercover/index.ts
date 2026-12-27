import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine, type UndercoverAction, type UndercoverState } from './engine'
import { guide } from './guide'
import { THEMES } from './words'

export default {
  engine,
  view: () => import('./View.vue'),
  options: [
    { key: 'theme', label: '词语主题', type: 'select', choices: ['', ...THEMES].map((value) => ({ value, label: value || '不限' })) },
    { key: 'seconds', label: '每人发言时间', type: 'select', choices: [30, 60, 90, 120].map((value) => ({ value, label: `${value} 秒` })) },
    { key: 'blank', label: '加入白板', hint: '5 人以上生效，白板没有词，要靠听混过去', type: 'switch' },
    { key: 'blankGuess', label: '白板猜词', hint: '要加入白板才有用。白板被投出后有 25 秒猜平民词，猜中就独赢', type: 'switch' },
    { key: 'holdout', label: '坚持到底', hint: '卧底要撑到平民只剩 1 人才赢，5 人和 7 人局不会一轮就结束', type: 'switch' },
    { key: 'llm', label: 'AI 现编词语', hint: '仅限本地发词，联机始终由裁判抽取内置词', type: 'switch' },
    ...extensionFields('undercover'),
  ],
  explain: (s: UndercoverState, _seat, a: UndercoverAction) => ({ text: a.type === 'words' || a.type === 'deal' ? '主持人发词' : a.type === 'say' ? (s.options.xRevealTogether ? '已提交描述' : `描述「${a.text}」`) : a.type === 'vote' ? (a.target === -3 ? '同意和局' : a.target < 0 ? '弃票' : `投给 @${a.target}`) : a.type === 'guess' ? `猜平民词是「${a.text}」` : a.type === 'pass' ? '不猜平民词了' : '时间到，进入下一步' }),
  guide,
  rules: [
    { title: '身份', items: ['大多数人拿到同一个词，卧底拿到一个很像的词。卧底并不知道自己是卧底。', '3–6 人一名卧底，7–8 人两名。联机直接由裁判从内置词库发词。'] },
    { title: '流程', items: ['轮流用一句话描述自己的词，不能直接说出来。', '全部说完后同时投票，得票最多的人出局并公开身份。平票加投一轮，仍平票则无人出局。连续三轮无人出局后，投票时可选和局，存活玩家过半同意即结束。描述只保留最近 80 条。'] },
    { title: '胜负', items: ['卧底和白板全部出局，平民获胜。', '白板和卧底算一边：两种人加起来不少于平民时，他们一起获胜，已经出局的也算赢。', '卧底都出局了、白板还在，对局要接着打。'] },
    { title: '房规', items: ['白板猜词：白板被投出后，有 25 秒猜一次平民词，1–8 个字。和平民词一样就独自获胜；猜错、超时或不猜，照原来的规则算胜负。被托管时不猜。', '坚持到底：卧底和白板要撑到平民只剩 1 人才赢，人数追平不算。'] },
    { title: '小技巧', items: ['第一轮说得宽一点：太具体会让卧底猜到平民的词。', '听到和自己的词对不上的描述，先想想会不会自己才是卧底。', '超时没说话会自动跳过；投票可以弃票。'] },
  ],
} satisfies GameModule
