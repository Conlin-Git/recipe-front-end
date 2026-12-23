import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '和朋友同步看、同步听，进度始终一致。',
  flow: [
    { title: '选片源', text: '贴直链、开本地文件，或共享标签页' },
    { title: '一起控制', text: '播放、暂停、拖进度都会同步' },
    { title: '发弹幕', text: '聊天会从画面上飘过' },
  ],
  legend: { title: '三种看法', items: [
    { color: '#6366f1', label: '链接', text: '各自从源站加载，适合有直链的影片' },
    { color: '#0891b2', label: '本地文件', text: '每人打开同一个文件，只同步进度' },
    { color: '#059669', label: '共享标签页', text: '把网页画面直接传给朋友，建议 2–4 人' },
  ] },
  tour: [
    { title: '在这里选片源', text: '贴 mp4、m3u8 或 mp3 直链，或者打开本地文件，直接拖进来也行。' },
    { title: '房间与规则', text: '联机时点房间码复制邀请链接，右边能看到谁在房间里。' },
  ],
}
