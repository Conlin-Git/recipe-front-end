/** 首屏用不到的手绘图标。引入这个文件就登记好了，页面第一次画出来时图形已经在手上，不会先空一下。 */
import { addIcons } from './handIcons'

const MORE = {
  // 开桌
  dice: '<path d="M16 3.5 27.5 9.5v13L16 28.5 4.5 22.5v-13Z" fill="#fffdf7"/><path d="M27.5 9.5v13L16 28.5v-13Z" fill="#e2b574"/><path d="m4.5 9.5 11.5 6 11.5-6M16 15.5v13"/><ellipse cx="16" cy="9.5" rx="2.8" ry="1.7" fill="#d94a2b" stroke="none"/><path d="M8 15v.1M12.5 22.5v.1M21.8 19v.1" stroke-width="3.2"/>',
  trophy: '<path d="M9 5h14v7q0 8-7 8t-7-8Z" fill="#f6d365"/><path d="M9 8H4q0 6 5.5 6.5M23 8h5q0 6-5.5 6.5M16 20v5M11 27h10"/>',
  crown: '<path d="m4 10 6.5 5L16 5l5.5 10L28 10l-2.5 15h-19Z" fill="#f6d365"/><path d="M8 21h16" stroke="#c4821a" stroke-width="1.5"/><circle cx="16" cy="17" r="2" fill="#d94a2b" stroke-width="1.2"/>',
  flame: '<path d="M16 3q0 6 5.5 10.5Q27 18 25 23.5 22.5 29 16 29T7 23q-2-6 3.5-11 0 3.5 2 4.5Q12 8 16 3Z" fill="#ef6a46"/><path d="M16 27q-4 0-4-3.5 0-3 4-6 4 3.5 4 6T16 27Z" fill="#f6d365" stroke="none"/>',
  camera: '<path d="M4 10h6l2-3.5h8l2 3.5h6v16H4Z" fill="#f3ecde"/><path d="M4 22.5h24" stroke="#d94a2b" stroke-width="2.6"/><path d="M4 10h6l2-3.5h8l2 3.5h6v16H4Z"/><circle cx="16" cy="17.5" r="5.6" fill="#4a4037"/><circle cx="16" cy="17.5" r="2.8" fill="#7ec8f2" stroke="none"/><path d="M25 13.5h.1" stroke="#d94a2b" stroke-width="2.6"/>',
  clink: '<g transform="rotate(12 9 19)"><path d="M4 16q-4 0-4 4t4 4"/><path d="M4 12h9v15H4Z" fill="#f6d365"/><path d="M3 13q-1-4 3-4 3-2.5 5 0 4 0 3 4Z" fill="#fffdf7"/></g><g transform="rotate(-12 23 19)"><path d="M28 16q4 0 4 4t-4 4"/><path d="M19 12h9v15h-9Z" fill="#f6d365"/><path d="M18 13q-1-4 3-4 3-2.5 5 0 4 0 3 4Z" fill="#fffdf7"/></g><path d="M16 1.5v3M11 2.5l1 2.5M21 2.5l-1 2.5" stroke="#d94a2b"/>',
  play: '<path d="M10 6.5q0-2 2-1l14 8.5q2 1.5 0 3L12 26q-2 1-2-1Z" fill="#ef6a46"/>',
  // 厨房
  slot: '<path d="M25 19h3.5v-8"/><circle cx="28.5" cy="8" r="2.6" fill="#f6d365" stroke-width="1.5"/><rect x="3" y="5" width="22" height="22" rx="4.5" fill="#d94a2b"/><path d="M6.5 11h15v9h-15Z" fill="#fffdf7"/><path d="M11.5 11v9M16.5 11v9" stroke-width="1.4"/><path d="M9 15.5h.1M14 15.5h.1M19 15.5h.1" stroke="#c4821a" stroke-width="3"/>',
  noodles: '<path d="M15 11 27 2.5M18.5 11 30 5.5" stroke="#8c6239"/><path d="M6 16q0-6 4.5-5 2.5-3 5.5-.5 3-2.5 5.5.5Q26 10 26 16Z" fill="#f6d365"/><path d="M3 15.5h26q-1 12-13 12T3 15.5Z" fill="#d94a2b"/><path d="M7 21.5q9 3.5 18 0" stroke="#fffdf7" stroke-width="1.7"/>',
  greens: '<path d="M14 17Q5 17 4 10q-.5-5 4.5-5Q10 2 14.5 3 17 1.5 19.5 3.5 24 2 25 6q4 1 3 6-1.5 5-10 5Z" fill="#7ec99b"/><path d="M11 16.5Q6.5 23 9.5 27.5q6.5 3 13 0Q25.5 23 21 16.5 18.5 12 19 8q-3-2-6 0 .5 4-2 8.5Z" fill="#fffdf7"/><path d="M14 27q-1.5-6 1-11M18.5 27q1.5-6-1-11" stroke="#52b386" stroke-width="1.6"/>',
  guess: '<circle cx="16" cy="5.5" r="2.3" fill="#f6d365" stroke-width="1.6"/><path d="M4 24Q4 8 16 8t12 16Z" fill="#f3ecde"/><path d="M13 15q0-3 3-3t3 2.7q0 1.8-3 3.5M16 21.2v.1" stroke="#d94a2b" stroke-width="2.3"/><path d="M2.5 26.5h27" stroke="#8c6239" stroke-width="3.2"/>',
  pot: '<path d="M12 5.5q-2-2 0-4M20 5.5q-2-2 0-4" stroke="#988c7d" stroke-width="1.7"/><path d="M5 18H2.5M29.5 18H27" stroke-width="3.2"/><path d="M5 15h22v7q0 5.5-6 5.5H11q-6 0-6-5.5Z" fill="#c97f5a"/><path d="M4 15q2-6 12-6t12 6Z" fill="#e2b574"/><path d="M14.5 8.5h3" stroke-width="2.8"/>',
  pin: '<g transform="rotate(24 16 16)"><path d="M16 18v11"/><path d="M11 3h10l-1.5 3.5q0 5 4.5 8.5-8 5-16 0 4.5-3.5 4.5-8.5Z" fill="#d94a2b"/><path d="M13.5 7.5q0 3-1.5 5" stroke="#ffc9b5" stroke-width="1.5"/></g>',
  medal: '<path d="m10 17-4 11 4.5-1.5L13 30l3-9 3 9 2.5-3.5L26 28l-4-11Z" fill="#d94a2b"/><circle cx="16" cy="12.5" r="9" fill="#f6d365"/><path d="m16 7.5 1.5 3.2 3.5.5-2.5 2.5.6 3.5-3.1-1.7-3.1 1.7.6-3.5-2.5-2.5 3.5-.5Z" fill="#fffdf7" stroke-width="1.2"/>',
  scissors: '<path d="M18.5 18 9.5 3Q6 7 13 19ZM13.5 18l9-15Q26 7 19 19Z" fill="#fffdf7"/><circle cx="9.5" cy="24" r="4" stroke="#d94a2b" stroke-width="3.2"/><circle cx="22.5" cy="24" r="4" stroke="#d94a2b" stroke-width="3.2"/><path d="M16 15.5v.1" stroke-width="2.6"/>',
  // 书房
  gradcap: '<path d="M8 15v7q8 6 16 0v-7Z" fill="#7ea9d2"/><path d="M16 6 30 13 16 20 2 13Z" fill="#2d6699"/><path d="M16 13q9 1 10.5 3v6" stroke="#e6a825" stroke-width="2.2"/><path d="M26.5 22v3" stroke="#d94a2b" stroke-width="3.6"/>',
  star: '<path d="M13 5q1.5 8 10 10.5Q14.5 18 13 27q-1.5-9-10-11.5Q11.5 13 13 5Z" fill="#f6d365"/><path d="M25 3q.7 3.5 4 4.5-3.3 1-4 4.5-.7-3.5-4-4.5 3.3-1 4-4.5Z" fill="#ffb8ce" stroke-width="1.5"/><path d="M25 21.5q.6 2.7 3 3.5-2.4.8-3 3.5-.6-2.7-3-3.5 2.4-.8 3-3.5Z" fill="#fffdf7" stroke-width="1.4"/>',
  ruler: '<path d="M3.5 21.5 21.5 3.5l7 7-18 18Z" fill="#f6d365"/><path d="m8 17 3 3M12 13l4 4M16 9l3 3M20 5l4 4" stroke-width="1.6"/>',
  school: '<path d="M3 15h26v13H3Z" fill="#fffdf7"/><path d="M16 9V2.5h5.5v3H16" fill="#d94a2b" stroke-width="1.5"/><path d="M9.5 14.5 16 9l6.5 5.5V28h-13Z" fill="#f3d285"/><path d="M8 15.5 16 8.5l8 7" stroke="#a63218" stroke-width="2.8"/><path d="M13.5 28v-6h5v6Z" fill="#8c6239" stroke-width="1.5"/><path d="M6.2 20v2.5M25.8 20v2.5" stroke="#2d6699" stroke-width="2.6"/>',
  scales: '<path d="M16 4.5v22M10 27.5h12M5.5 9 16 7l10.5 2" /><path d="M1.5 18.5 6 9l4.5 9.5q-4.5 5-9 0ZM21.5 18.5 26 9l4.5 9.5q-4.5 5-9 0Z" fill="#f6d365"/>',
  seal: '<path d="M12 3.5h8q2 5-1.5 9V17h-5v-4.5Q10 8.5 12 3.5Z" fill="#e2b574"/><path d="M6 16.5h20V23H6Z" fill="#d94a2b"/><path d="M8 28h16" stroke="#d94a2b" stroke-width="2.6"/>',
  // 手账
  bookmark: '<path d="M8.5 3.5h15v25L16 22.5 8.5 28.5Z" fill="#d94a2b"/><path d="M13 9.5h6" stroke="#fffdf7" stroke-width="2.2"/>',
  pencil: '<path d="M5 27 7.5 18.5 21.5 4.5l6 6L13.5 24.5Z" fill="#f6d365"/><path d="M5 27 7.5 18.5q4 1 6 6Z" fill="#fffdf7" stroke-width="1.5"/><path d="m18.5 7.5 6 6 3-3-6-6Z" fill="#ffb8ce"/>',
  mic: '<path d="M7 14.5q0 9 9 9t9-9M16 23.5v4.5M11 28.5h10"/><rect x="11" y="3" width="10" height="16.5" rx="5" fill="#f6d365"/><path d="M11 9.5h4M11 13.5h4" stroke-width="1.5"/>',
  // 窗外的天气
  window: '<rect x="5" y="3.5" width="22" height="22" rx="2" fill="#d5effb"/><path d="M9 11q1-3 3.5-4" stroke="#fffdf7"/><path d="M16 3.5v22M5 14.5h22" stroke="#8c6239" stroke-width="2.4"/><rect x="5" y="3.5" width="22" height="22" rx="2"/><path d="M3 28h26" stroke="#8c6239" stroke-width="3.2"/>',
  sprig: '<path d="M8 29Q12 17 22 5"/><path d="M12 20Q3 21 3 12q9-1 9 8ZM16 13Q7 11 10 4q8 2 6 9ZM13 19q1-9 11-7-1 9-11 7ZM17.5 12q0-9 10-9 0 9-10 9Z" fill="#7ec99b"/>',
  rain: '<path d="M9 20q-6 0-6-5t6-5q1.5-6 7.5-6t7 6Q29 10 29 15t-6 5Z" fill="#cfe0ee"/><path d="m10 24-1.5 4M16.5 24 15 29M23 24l-1.5 4" stroke="#2d6699" stroke-width="2.4"/>',
  // 桌角摆件
  lamp: '<path d="M16 17Q9.5 12 16 3q6.5 9 0 14Z" fill="#f6d365"/><path d="M16 16q-2-2.5 0-5.5 2 3 0 5.5Z" fill="#ef6a46" stroke="none"/><path d="M3 17.5q13 3.5 26 0-2 10.5-13 10.5T3 17.5Z" fill="#c97f5a"/>',
  incense: '<path d="M17 13q-5-3-1.5-6t-.5-5.5" stroke="#988c7d"/><path d="M4 19q0 10 12 10t12-10Z" fill="#8fb3a4"/><ellipse cx="16" cy="19" rx="12" ry="4.5" fill="#fffdf7"/><path d="M11 19q0-2 5.5-2t5 2-4.5 1.5" stroke="#8c6239" stroke-width="1.7"/><path d="M17 14.5v.1" stroke="#d94a2b" stroke-width="3"/>',
  pinwheel: '<path d="M16 14v15.5" stroke="#8c6239" stroke-width="2.8"/><path d="M16 13V2l7 5Z" fill="#d94a2b"/><path d="M16 13h11l-5 7Z" fill="#f6d365"/><path d="M16 13v11l-7-5Z" fill="#7ec99b"/><path d="M16 13H5l5-7Z" fill="#7ea9d2"/><circle cx="16" cy="13" r="2.2" fill="#fffdf7" stroke-width="1.5"/>',
  woodfish: '<path d="M2.5 21q0-9.5 10.5-9.5T23.5 21 13 29 2.5 21Z" fill="#c98f4c"/><path d="M6.5 23.5q6.5 3 13 0" stroke-width="2.4"/><path d="M6.5 17.5q1.5-2.5 4.5-3" stroke="#f3d9a8" stroke-width="2"/><path d="M17 9 28.5 17" stroke-width="3.2"/><path d="M17 9 28.5 17" stroke="#e2b574" stroke-width="1"/><circle cx="16" cy="7" r="4" fill="#d94a2b"/>',
  weight: '<path d="M12 11q0-6 4-6t4 6" stroke-width="2.6"/><path d="M7 11h18l4 6H3Z" fill="#f6d365"/><path d="M3 17h26v6.5q0 3-3 3H6q-3 0-3-3Z" fill="#c4821a"/><path d="M8 14h7" stroke="#fffdf7"/>',
}
export type MoreIcon = keyof typeof MORE
addIcons(MORE)
