import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '好人要完成三次任务，还不能让刺客认出梅林；坏人让三次任务失败，或者最后一刀刺中梅林。',
  flow: [
    { title: '组队', text: '队长挑人去做任务，大家开着语音讨论' },
    { title: '表决', text: '所有人同时亮出同意或反对，过半才出发' },
    { title: '出任务', text: '队员悄悄交牌，只公布有几张失败' },
  ],
  legend: { title: '身份一览', items: [
    { color: '#2f6fd0', label: '梅林', text: '好人，知道谁是坏人，但看不到莫德雷德' },
    { color: '#1f8a8c', label: '派西维尔', text: '好人，看到梅林和莫甘娜，分不清谁是谁' },
    { color: '#4a74a8', label: '忠臣', text: '好人，没有额外信息' },
    { color: '#b3263a', label: '刺客', text: '坏人，最后由他指认梅林' },
    { color: '#8b2f8f', label: '莫甘娜', text: '坏人，在派西维尔眼里像梅林' },
    { color: '#7a1f2b', label: '莫德雷德', text: '坏人，梅林看不到他' },
    { color: '#5d7030', label: '奥伯伦', text: '坏人，和其他坏人互不认识' },
    { color: '#a0522d', label: '爪牙', text: '坏人，认识其他坏人' },
  ] },
  tour: [
    { title: '按住看身份', text: '手指按住这张牌才会翻开，松手马上盖回。电脑上选中它按住空格也行。' },
    { title: '五次任务', text: '圆盘里是要派几个人。下面记着连续否决了几次，满五次坏人直接获胜。' },
    { title: '随时查投票记录', text: '每次谁当队长、谁在队里、谁同意谁反对都记着，找坏人主要靠它。' },
  ],
}
