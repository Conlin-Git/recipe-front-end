import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'
import type { AvalonState } from './rules'

/** 翻牌、任务揭晓要演几秒：下一位 AI 等演完再动。全员同时选的环节只有第一个人需要等 */
function aiDelay(s: AvalonState): number {
  const last = s.log.at(-1)
  if (s.phase === 'vote') return s.votes.done.some(Boolean) ? 120 : 900
  if (s.phase === 'quest') return s.cards.done.some(Boolean) ? 140 : 2500
  if (s.phase === 'stab') return 7000
  // 湖中仙女刚查完，这一轮还没组过队
  if (s.phase === 'team' && s.lady?.looks.at(-1)?.after === s.round && last && last.round < s.round) return 2400
  return !last ? 1600 : last.fails === null ? 2900 : 3000 + last.team.length * 420
}
const roleChoices = [{ value: 'auto', label: '按人数默认' }, { value: 'on', label: '加入' }, { value: 'off', label: '不加入' }]

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [5, 6, 7, 8, 9, 10],
  options: [
    { key: 'percival', label: '派西维尔与莫甘娜', hint: '默认加入', type: 'select', choices: roleChoices },
    { key: 'mordred', label: '莫德雷德', hint: '梅林看不到他，默认 10 人局加入', type: 'select', choices: roleChoices },
    { key: 'oberon', label: '奥伯伦', hint: '坏人互不认识他，默认 7、10 人局加入', type: 'select', choices: roleChoices },
    { key: 'seconds', label: '组队限时', hint: '到时间随机派人', type: 'select', choices: [{ value: 0, label: '不限' }, { value: 90, label: '90 秒' }, { value: 180, label: '180 秒' }] },
    { key: 'lady', label: '湖中仙女', hint: '7 人以上才生效。第 2、3、4 次任务后，拿着它的人悄悄查一个人是好是坏', type: 'switch' },
    ...extensionFields('avalon'),
  ],
  aiDelay,
  // 最后一次任务或刺杀揭晓，再逐个翻开身份
  outro: 6800,
  explain,
  summarize,
  hint: true,
  undo: true,
  secrets: true,
  guide,
  rules: [
    { title: '目标', items: ['好人：完成三次任务，并且不让刺客认出梅林。', '坏人：让三次任务失败，或者同一轮连续否决五次组队，或者最后刺中梅林。', '输赢按阵营算，同阵营一起赢、一起输。'] },
    { title: '人数', items: ['5 人：3 好 2 坏。6 人：4 好 2 坏。7 人：4 好 3 坏。', '8 人：5 好 3 坏。9 人：6 好 3 坏。10 人：6 好 4 坏。'] },
    { title: '好人身份', items: [
      '梅林：开局知道谁是坏人，但看不到莫德雷德。',
      '派西维尔：看到梅林和莫甘娜两个人，分不清谁是谁。',
      '忠臣：没有额外信息。',
    ] },
    { title: '坏人身份', items: [
      '刺客：好人完成三次任务后，由他指认梅林。',
      '莫甘娜：在派西维尔眼里和梅林一样。',
      '莫德雷德：梅林看不到他。',
      '奥伯伦：不认识其他坏人，其他坏人也不认识他，刺杀时也一样；梅林看得到他。',
      '爪牙：没有特别能力。除奥伯伦外，坏人开局就互相认识，但不知道对方的具体身份。',
    ] },
    { title: '默认配置', items: [
      '每局都有梅林和刺客。5、6 人再加派西维尔、莫甘娜，其余是忠臣。',
      '7 人：再加奥伯伦。8、9 人：坏人是莫甘娜、刺客、爪牙。10 人：坏人是莫甘娜、刺客、莫德雷德、奥伯伦。',
      '房规可以单独加入或去掉派西维尔与莫甘娜、莫德雷德、奥伯伦。坏人名额不够时按 刺客、莫甘娜、莫德雷德、奥伯伦 的顺序取，有空位用爪牙补。对局里点「身份」能看到实际用了哪些。',
      '想在 5、6 人局用莫德雷德或奥伯伦，要先去掉派西维尔与莫甘娜。',
    ] },
    { title: '任务人数', items: ['5 人：2、3、2、3、3。6 人：2、3、4、3、4。', '7 人：2、3、3、4、4。8 到 10 人：3、4、4、5、5。', '有一张失败，任务就失败。只有 7 人及以上的第 4 轮例外，要两张失败才算。'] },
    { title: '每一轮', items: [
      '队长选出这一轮要派的人，可以包括自己。第一位队长随机，之后按座位顺序轮换。',
      '所有人同时表决。同意过半才出发，票数相同算否决。',
      '被否决就换下一位队长重新组队；同一轮连续五次被否决，坏人直接获胜。',
      '出发后，队员各自悄悄交一张牌：好人只能出成功，坏人可以出成功或失败。交齐后只公布有几张失败，不公布是谁出的。',
    ] },
    { title: '刺杀', items: ['好人完成三次任务后，刺客亮明身份，可以和认识的同伙商量，再指认一个人。', '奥伯伦这时仍不公开，刺客不会得到提示，有可能误指到他。', '指中梅林，坏人反败为胜；指到别人，包括奥伯伦，都是好人获胜。', '对局结束后公开所有人的身份。'] },
    { title: '湖中仙女（房规）', items: ['默认不用，打开后 7 人及以上才生效，人数不够就当没开。', '一开始由第一位队长的上一座拿着。第 2、3、4 次任务结算后，只要对局还没分出胜负、也没进入刺杀，拿着它的人就要查一个人。', '不能查自己，也不能查拿过它的人。谁查了谁大家都知道，是好是坏只有查的人自己看得到，说不说、说不说真话由他。', '查完，湖中仙女交给被查的人。结果会一直留在身份卡里，按住就能看。'] },
    { title: '房规与掉线', items: ['组队限时可以设成 90 秒或 180 秒，到时间会随机派出一支合法的队伍。', '有人掉线时，轮到他行动会由 AI 暂时接手，不会卡住全场。'] },
    { title: '小技巧', items: ['坏人的投票往往比任务结果更早露馅，多翻翻投票记录。', '梅林别每次都投得那么准，刺客一直在看。', '旁边有人时，别忘了松手盖住身份；任务牌选中后会自动盖上。'] },
  ],
} satisfies GameModule
