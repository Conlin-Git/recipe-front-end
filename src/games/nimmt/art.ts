/** 牛头剪影，画在以 0 0 为中心、约 ±44 的范围里：两只角、耳朵、脸，鼻孔和眼睛镂空。 */
export const BULL = [
  // 角
  'M-13-15C-31-13-45-24-41-44C-35-33-26-29-13-29H13C26-29 35-33 41-44C45-24 31-13 13-15Z',
  // 耳朵
  'M-17-4C-24 1-34 0-40-7C-35-14-25-16-17-11ZM17-11C25-16 35-14 40-7C34 0 24 1 17-4Z',
  // 脸，逆时针挖出眼睛和鼻孔
  'M-18-27H18C24-10 20 8 15 22C13 34 7 40 0 40C-7 40-13 34-15 22C-20 8-24-10-18-27Z',
  'M-9-7a3 3 0 1 0 0 6a3 3 0 1 0 0-6ZM9-7a3 3 0 1 0 0 6a3 3 0 1 0 0-6ZM-5.5 26a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2ZM5.5 26a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2Z',
].join('')

/** 牌面配色：牛头越多底色越重、越醒目 */
export const TONE: Record<number, { paper: string; ink: string; bull: string; pip: string }> = {
  1: { paper: '#fbfaf6', ink: '#2f3a4d', bull: '#dfe3ea', pip: '#8a94a6' },
  2: { paper: '#dcedfb', ink: '#0f4577', bull: '#a8cfee', pip: '#1d6fb8' },
  3: { paper: '#ffdc9e', ink: '#7a3a00', bull: '#f6b04c', pip: '#b45309' },
  5: { paper: '#d0213f', ink: '#ffffff', bull: '#ef6378', pip: '#ffd3da' },
  7: { paper: '#5423a8', ink: '#ffe071', bull: '#8d5fe0', pip: '#ffe071' },
}
