import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '少吃牛头。整场结束时，累计牛头最少的人获胜。',
  flow: [
    { title: '一起扣一张', text: '每人从手里选一张扣下，都选好后同时翻开' },
    { title: '从小到大接', text: '每张牌接到末尾比它小、又最接近的那一行' },
    { title: '别当第 6 张', text: '一行只放 5 张，接上第 6 张就吃掉前面 5 张' },
  ],
  legend: { title: '一张牌几个牛头', items: [
    { color: '#cc4326', label: '55', text: '7 个，全副只有这一张' },
    { color: '#d99a2b', label: '11 的倍数', text: '5 个，如 11、22、33' },
    { color: '#4f9a6e', label: '10 的倍数', text: '3 个，如 10、20、30' },
    { color: '#e88ba5', label: '其余 5 的倍数', text: '2 个，如 5、15、25' },
    { color: '#b89a74', label: '其他', text: '1 个' },
  ] },
  tour: [
    { title: '四行牌阵', text: '每行最多 5 张。最右边的格子写着这行有几个牛头、还差几张满，变红时再接就要吃掉整行。' },
    { title: '你的手牌', text: '点一张抬起来，会预告它现在能接到哪一行；再点一次扣下。大家的牌可能抢在前面，预告只是参考。' },
    { title: '所有玩家', text: '这里能看到谁已经扣好牌，以及每个人累计吃了多少牛头。' },
  ],
}
