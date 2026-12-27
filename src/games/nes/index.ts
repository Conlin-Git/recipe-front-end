import { extensionFields } from '../core/extensions'
import type { CustomModule } from '../core/registry'

export default {
  custom: true,
  options: [...extensionFields('nes')],
  view: () => import('./View.vue'),
  rules: [
    { title: '一个人玩', items: ['选内置的开源卡带，或者把自己的 .nes（FC）、.gba（GBA）、.sfc / .smc（SFC）文件拖进屏幕，会自动换成对应的主机。文件只保存在你的浏览器里，不会上传。', '键盘 WASD 移动，动作键写在屏幕下方；支持蓝牙和有线手柄，手机上有触屏按键。', '「存档」有三个档位，随时存取。GBA 可以开 2 倍速。'] },
    { title: '和朋友联机', items: ['创建房间，把链接发给朋友。朋友不需要任何卡带，打开就是 2P。', '画面从房主直接传给朋友，按键从朋友直接传回房主，不经过服务器。双方网络越好，延迟越低。', '有的游戏要在标题画面选「2 PLAYERS」。', 'FC 和 SFC 支持两个人玩；GBA 是单人掌机，进来的朋友可以看你玩。'] },
    { title: '版权说明', items: ['本站不提供任何商业游戏文件，请只使用你有权使用的卡带。'] },
  ],
} satisfies CustomModule
