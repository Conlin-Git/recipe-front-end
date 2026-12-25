import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '把选项都写上转盘，转一次就定下来。',
  flow: [
    { title: '写选项', text: '每个人投上想去的店、想看的电影' },
    { title: '转一次', text: '谁都可以转，落点由服务器随机决定' },
    { title: '愿赌服输', text: '不服？再转一次' },
  ],
  legend: { title: '小技巧', items: [
    { label: '排顺序', text: '开局前打开「抽中就拿掉」，连续转就能排出先后，剩一个就结束' },
    { label: '加权重', text: '同一家店换个写法再写一次，中签机会更大' },
    { label: '拿掉选项', text: '点选项旁边的叉；房主可以拿掉任何人的' },
  ] },
  tour: [
    { title: '这是大转盘', text: '至少有两个选项才能转。所有人看到的是同一次转动。' },
    { title: '在这里写选项', text: '写好回车就上转盘。自己玩最多 12 个，多人时按开局设置。' },
  ],
}
