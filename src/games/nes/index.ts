import type { CustomModule } from '../core/registry'

export default {
  custom: true,
  view: () => import('./View.vue'),
  rules: [
    { title: '一个人玩', items: ['选内置的开源卡带，或者把自己的 .nes 文件拖进屏幕。文件只保存在你的浏览器里，不会上传。', '键盘 WASD 移动、K 为 A、J 为 B、回车开始；支持蓝牙和有线手柄。', '「存档」有三个档位，随时存取。'] },
    { title: '和朋友联机', items: ['创建房间，把链接发给朋友。朋友不需要任何卡带，打开就是 2P。', '画面从房主直接传给朋友，按键从朋友直接传回房主，不经过服务器。双方网络越好，延迟越低。', '有的游戏要在标题画面选「2 PLAYERS」。'] },
    { title: '版权说明', items: ['本站不提供任何商业游戏文件，请只使用你有权使用的卡带。'] },
  ],
} satisfies CustomModule
