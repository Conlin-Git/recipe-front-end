/** 牛头剪影，画在以 0 0 为中心、约 ±44 的范围里：两只角、耳朵、脸，鼻孔和眼睛镂空。小图标和计数用它，牌面上的大牛头见 BullHead.vue。 */
export const BULL = [
  // 角
  'M-13-15C-31-13-45-24-41-44C-35-33-26-29-13-29H13C26-29 35-33 41-44C45-24 31-13 13-15Z',
  // 耳朵
  'M-17-4C-24 1-34 0-40-7C-35-14-25-16-17-11ZM17-11C25-16 35-14 40-7C34 0 24 1 17-4Z',
  // 脸，逆时针挖出眼睛和鼻孔
  'M-18-27H18C24-10 20 8 15 22C13 34 7 40 0 40C-7 40-13 34-15 22C-20 8-24-10-18-27Z',
  'M-9-7a3 3 0 1 0 0 6a3 3 0 1 0 0-6ZM9-7a3 3 0 1 0 0 6a3 3 0 1 0 0-6ZM-5.5 26a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2ZM5.5 26a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2Z',
].join('')

/** 牌面配色：象牙、樱粉、抹茶、黄铜、朱砂，牛头越多底色越重、越醒目。line 是牛头的棕色墨线，light 是角和口鼻 */
export const TONE: Record<number, { paper: string; ink: string; bull: string; pip: string; line: string; light: string }> = {
  1: { paper: '#fffdf7', ink: '#4a3423', bull: '#eddcbf', pip: '#a5835b', line: '#a5835b', light: '#fbf3e2' },
  2: { paper: '#fbd0dc', ink: '#8f2f4b', bull: '#f2a9bf', pip: '#b9415f', line: '#9a5a5c', light: '#fdeaf0' },
  3: { paper: '#b4dabd', ink: '#1c4f38', bull: '#86bc97', pip: '#2d7353', line: '#55684a', light: '#dff0e2' },
  5: { paper: '#efbc4c', ink: '#4f3204', bull: '#d4932a', pip: '#7a4c08', line: '#7a4c08', light: '#fbe3a6' },
  7: { paper: '#cc4326', ink: '#fff3d6', bull: '#a63218', pip: '#ffe3a0', line: '#5a1a0c', light: '#e58a6c' },
}
