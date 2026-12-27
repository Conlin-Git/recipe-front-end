import { extensionFields } from '../core/extensions'
import type { CustomModule } from '../core/registry'
import { guide } from './guide'

export default {
  custom: true,
  options: [...extensionFields('watch')],
  view: () => import('./View.vue'),
  guide,
  rules: [
    { title: '三种看法', items: ['链接：贴一个 mp4、m3u8 或 mp3 直链，大家各自从源站加载。', '本地文件：每个人打开自己电脑里的同一个文件，只同步进度，不上传、不占带宽。', '共享标签页：房主把正在看的网页画面直接传给朋友，适合无法直接嵌入的网站，建议 2–4 人。'] },
    { title: '同步', items: ['播放、暂停、拖进度、换倍速都会同步给所有人。', '默认大家都能控制，房主可以关掉。'] },
    { title: '弹幕', items: ['聊天会飘过屏幕，也可以关闭弹幕只看聊天。'] },
    { title: '版权', items: ['服务器只转发进度，不存放任何影音文件。请使用你有权观看的内容。'] },
  ],
} satisfies CustomModule
