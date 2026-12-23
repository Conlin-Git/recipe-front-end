import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '用「是」或「不是」的问题，还原故事背后的真相。',
  flow: [
    { title: '看汤面', text: '一段听上去不合常理的故事' },
    { title: '提问', text: '只能问能用是或不是回答的问题' },
    { title: '说出真相', text: '想通了就切换过去，把经过讲完整' },
  ],
  legend: { title: '主持人的回答', items: [
    { color: '#059669', label: '是', text: '方向对了，继续往下问' },
    { color: '#dc2626', label: '不是', text: '排除一种可能' },
    { color: '#d97706', label: '是也不是', text: '问题里有一部分对，拆开再问' },
    { color: '#94a3b8', label: '与此无关', text: '这条线不用再追' },
  ] },
  tour: [
    { title: '先选一碗汤', text: '挑一个故事，或者写个主题让 AI 现编一个。' },
    { title: '提问和回答在这里', text: '先确认人物关系、时间和地点，再慢慢缩小范围。' },
    { title: '在这里提问', text: '想通了就切到「说出真相」。实在猜不出，也可以大家同意后看汤底。' },
  ],
}
