/**
 * 手绘图标的图形，画在 32×32 里：1.9px 墨线、圆头、水彩平涂，描边和圆头由 HandIcon 统一给，这里只写不一样的。
 * 这一份进首屏，只放顶栏、底栏和首页用到的；其余的在 handIconsMore.ts，哪个页面要用就在哪里引一下。
 */
import { shallowReactive } from 'vue'
import type { MoreIcon } from './handIconsMore'

const BASE = {
  // 四大空间
  home: '<path d="M5 15 16 5l11 10v11H5Z" fill="#fffdf7"/><path d="M3 16 16 4l13 12" stroke="#a63218" stroke-width="3.4"/><path d="M13 26v-7q0-3 3-3t3 3v7Z" fill="#e2b574"/>',
  cards: '<rect x="6" y="6" width="14" height="19" rx="3" fill="#d94a2b" transform="rotate(-12 13 15)"/><rect x="12" y="7" width="14" height="19" rx="3" fill="#fffdf7" transform="rotate(8 19 16)"/><path d="m19 12 3 4-3 4-3-4Z" fill="#d94a2b" stroke-width="1.3"/>',
  pan: '<path d="m21 21 7 7" stroke-width="4"/><circle cx="13" cy="14" r="10" fill="#4a4037"/><path d="M7 14q0-6 6-6 7 0 6 6-1 5-6 5-6 0-6-5Z" fill="#fffdf7" stroke-width="1.4"/><circle cx="13" cy="13.5" r="2.8" fill="#f6b93b" stroke-width="1.3"/>',
  book: '<path d="M16 9Q10 5 3 7v18q7-2 13 2 6-4 13-2V7q-7-2-13 2Z" fill="#fffdf7"/><path d="M16 9v18M7 12q3-.5 5.5 1M7 17q3-.5 5.5 1M19.5 13q2.5-1.5 5.5-1M19.5 18q2.5-1.5 5.5-1" stroke-width="1.4"/>',
  // 四季，和输入框上的小景是同一批东西；leaf 是四季关掉时的
  sakura: '<path d="M16 15.2C8.5 12.3 9.3 3.7 13.7 2.7L16 5.4 18.3 2.7C22.7 3.7 23.5 12.3 16 15.2ZM17.4 16.2C17.8 8.1 26.2 6.3 28.5 10.1L26.6 13.1 30 14.5C30.3 19 22.5 22.4 17.4 16.2ZM16.9 17.8C24.7 15.7 29 23.1 26.1 26.5L22.6 25.6 22.3 29.2C18.2 31 12.5 24.6 16.9 17.8ZM15.1 17.8C19.5 24.6 13.8 31 9.7 29.2L9.4 25.6 5.9 26.5C3 23.1 7.3 15.7 15.1 17.8ZM14.6 16.2C9.5 22.4 1.7 19 2 14.5L5.4 13.1 3.5 10.1C5.8 6.3 14.2 8.1 14.6 16.2Z" fill="#ffb8ce"/><circle cx="16" cy="16.6" r="3" fill="#f6d365" stroke-width="1.4"/>',
  beach: '<path d="M13 25q1-5 6-4 2-2 5-1 6 0 6 7H13Z" fill="#7ec8f2"/><path d="M2 28q4-6 12-6t13 6Z" fill="#f3d285"/><path d="m14 8 3.5 16" stroke="#8c6239" stroke-width="2.6"/><path d="M3 15Q5 3 15 4t13 8q-3-1-5.5 1-3-2-6 0-3.5-2-6.5 1-3-1-7 1Z" fill="#d94a2b"/><path d="M15 4Q9 8 10 14q3-3 6.5-1Q18 8 15 4Z" fill="#fffdf7" stroke-width="1.5"/>',
  maple: '<path d="M16 22v7.5" stroke-width="2.4"/><path d="m16 3 2.8 5 2.7-1.5-.7 6.5 3.7-3.5 1 2.5 3.5-.5-1.5 4 1.5 1.5-6 4.5.7 2.5L16 23l-7.7 1 .7-2.5-6-4.5 1.5-1.5-1.5-4 3.5.5 1-2.5 3.7 3.5-.7-6.5L13.2 8Z" fill="#e2602c"/><path d="M16 22v-9M16 20l5.5-4M16 20l-5.5-4" stroke="#a63218" stroke-width="1.4"/>',
  snowman: '<path d="m21 21 6.5-4.5M9 21l-5.5-3.5"/><circle cx="15" cy="22" r="7.5" fill="#fffdf7"/><circle cx="15" cy="12" r="5.6" fill="#fffdf7"/><path d="M10 16.5q5 3 10 0" stroke="#d94a2b" stroke-width="3.2"/><path d="M11 6.5 11.7 2h6.6l.7 4.5Z" fill="#2d7353"/><path d="M9 7h12"/><path d="M12.8 11.5h.1M17.2 11.5h.1" stroke-width="2.2"/>',
  leaf: '<path d="M7 25Q3 7 27 5q1 21-14 21-4 0-6-1Z" fill="#7ec99b"/><path d="M4 28Q10 18 20 12" stroke-width="1.7"/>',
  // 过年那几天的，方斗贴一个福字；下拉的箭头也用它，倒着贴
  fu: '<path d="M16 1.200 30.800 16 16 30.800 1.200 16Z" fill="#d43c22"/><path d="M11.400 9.500l1 1.400M9.500 12.800h5.300L10 18.100M12.400 15.200v7.200M13.200 16l1.600 1.400M16.200 10h6.200M17 12.200h4.800v2.600H17ZM16.500 16.900h6.200v5.600h-6.200ZM19.600 16.900v5.600M16.500 19.700h6.200" stroke="#ffe08a" stroke-width="1.7"/>',
  // 顶栏
  bell: '<path d="M6 23q3-3 3-10 0-7 7-7t7 7q0 7 3 10Z" fill="#f6d365"/><path d="M16 6V3.5M13 26q3 3.5 6 0"/><path d="M12 12q.5-3 3-3.5" stroke="#fffdf7"/>',
  firecracker: '<path d="M18 8q1-5 6-4" stroke="#8c6239"/><g transform="rotate(16 14 18)"><rect x="8" y="9" width="12" height="19" rx="2.5" fill="#d94a2b"/><path d="M8 13.5h12M8 23.5h12" stroke="#f6d365" stroke-width="2.2"/><path d="M8 11v15M20 11v15"/></g><path d="m26 1 1 2.5 2.5 1-2.5 1L26 8l-1-2.5-2.5-1 2.5-1Z" fill="#f6d365" stroke-width="1.2"/>',
  hourglass: '<path d="M8 4h16M8 28h16" stroke="#8c6239" stroke-width="3.6"/><path d="M10 5q0 7 5 11-5 4-5 11h12q0-7-5-11 5-4 5-11Z" fill="#d5effb"/><path d="M12 26q0-4 4-5.5 4 1.5 4 5.5ZM13 10h6l-3 4Z" fill="#e6a825" stroke-width="1.2"/>',
  sound: '<path d="M4 12h5l7-6v20l-7-6H4Z" fill="#7ec99b"/><path d="M20 11q3 5 0 10M24 8q5 8 0 16"/>',
  mute: '<path d="M4 12h5l7-6v20l-7-6H4Z" fill="#e7decb"/><path d="m21 12 7 8M28 12l-7 8" stroke="#d94a2b" stroke-width="2.6"/>',
  sun: '<path d="M16 2v3M16 27v3M2 16h3M27 16h3M6 6l2 2M24 24l2 2M26 6l-2 2M8 24l-2 2" stroke="#c4821a"/><circle cx="16" cy="16" r="7" fill="#f6d365"/><path d="M13.5 15.5h.1M18.5 15.5h.1M14.5 18q1.5 1.3 3 0" stroke-width="1.6"/>',
  moon: '<path d="M21 25A11 11 0 1 1 18 5q-5 4-4 10 2 8 7 10Z" fill="#f6d365"/><path d="m24 8 1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1Z" fill="#fffdf7" stroke-width="1.2"/>',
  search: '<path d="m20 20 7.5 7.5" stroke-width="4.6"/><circle cx="13" cy="13" r="9" fill="#d5effb"/><path d="M8 13q0-4.5 4-5.5" stroke="#fffdf7" stroke-width="2.2"/>',
  // 首页
  dango: '<path d="M26 2 5 30" stroke="#8c6239" stroke-width="2.4"/><circle cx="21.5" cy="8" r="5" fill="#ffb8ce"/><circle cx="15.8" cy="15.6" r="5" fill="#fffdf7"/><circle cx="10" cy="23.2" r="5" fill="#7ec99b"/>',
  omikuji: '<path d="M13 12 9.5 2.5l3-1L16 11M17 11l2.5-9 3 .8L20 12" fill="#f3d9a8" stroke-width="1.5"/><path d="m9.5 2.5 3-1 .8 2.3-3 1ZM19.5 2l3 .8-.7 2.4-3-.8Z" fill="#d94a2b" stroke-width="1.3"/><path d="M8 11.5v15q8 4.5 16 0v-15Z" fill="#c4821a"/><ellipse cx="16" cy="11.5" rx="8" ry="2.8" fill="#6b4e38"/><path d="M12.5 17.5h7v8h-7Z" fill="#fffdf7" stroke-width="1.4"/><path d="M16 19.5v4" stroke="#d94a2b" stroke-width="2.2"/>',
}

export type BaseIcon = keyof typeof BASE
export type IconName = BaseIcon | MoreIcon
/** 名字 → 图形。更多图标下载到了会加进来，已经画在页面上的跟着补上 */
export const ICONS = shallowReactive<Partial<Record<IconName, string>>>({ ...BASE })
export const addIcons = (more: Record<MoreIcon, string>) => { Object.assign(ICONS, more) }
/** 深色底上墨线会糊掉：同一张图用暖米色、每条线加粗一圈，垫在正面下面 */
export const underlay = (art: string) => art.replace(/ stroke="[^"]+"/g, '').replace(/fill="[^"]+"/g, 'fill="#e9dfcb"').replace(/(stroke-width=")([\d.]+)/g, (_, head, w) => head + (Number(w) + 2.4))
