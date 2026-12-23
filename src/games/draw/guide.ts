import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '画得像、猜得快，几轮下来总分最高的人获胜。',
  flow: [
    { title: '画手选词', text: '从三个词里挑一个' },
    { title: '边画边猜', text: '其他人在下面抢答，越早猜中分越高' },
    { title: '公布答案', text: '有人猜中，画手也得分' },
  ],
  legend: { title: '计分', items: [
    { color: '#e11d48', label: '猜中', text: '4–10 分，越早越高' },
    { color: '#d97706', label: '第一个猜中', text: '再加 2 分' },
    { color: '#059669', label: '画手', text: '每有一人猜中得 4 分，最多 12 分' },
  ] },
  tour: [
    { title: '这里看进度', text: '猜的人能看到字数，时间过三成公布类别，过七成翻开一个字。' },
    { title: '画布在这里', text: '轮到你时直接在上面画，别写字；其他人看着画猜。' },
    { title: '在这里抢答', text: '输入答案回车就行，差一点会提示「很接近」。画手的颜色和橡皮也在这里。' },
  ],
}
