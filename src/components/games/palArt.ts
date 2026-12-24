/** 十个 AI 牌友的画法：墨线加水彩平涂，画布 64 × 64。五官另画一层，思考、高兴、懊恼只换五官。都是写死的图形，不含外来内容。 */
import type { PalMood } from '../../games/pals'

const INK = '#211b16', S = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`

function face(mood: PalMood, x: number, y: number, ink = INK) {
  const line = `stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"`
  const blush = `<g fill="#e66487" opacity=".5"><ellipse cx="${x - 13}" cy="${y + 5}" rx="3" ry="1.700"/><ellipse cx="${x + 13}" cy="${y + 5}" rx="3" ry="1.700"/></g>`
  if (mood === 'win') return `${blush}<path d="M${x - 11} ${y + 1}q3-5 6 0M${x + 5} ${y + 1}q3-5 6 0" ${line}/><path d="M${x - 4.5} ${y + 4}q4.500 8 9 0Z" fill="#d94a2b" stroke="${ink}" stroke-width="1.800" stroke-linejoin="round"/>`
  if (mood === 'lose') return `${blush}<path d="m${x - 11} ${y - 3} 5 3-5 3M${x + 11} ${y - 3}l-5 3 5 3" ${line}/><path d="M${x - 4} ${y + 8}q2-3 4 0t4 0" ${line}/><path d="M${x + 17} ${y - 9}q4 6 0 7t0-7Z" fill="#7ec8f2" stroke="${INK}" stroke-width="1.300"/>`
  if (mood === 'think') return `${blush}<g fill="${ink}"><circle cx="${x - 6}" cy="${y - 1.5}" r="2.100"/><circle cx="${x + 9}" cy="${y - 1.5}" r="2.100"/></g><path d="M${x - 1} ${y + 6}h5" ${line}/><path d="M${x - 10} ${y - 7}q3-2 6-.500M${x + 5} ${y - 8}q3-1.500 6 1" ${line}/>`
  return `${blush}<g fill="${ink}"><circle cx="${x - 8}" cy="${y - 1}" r="2.200"/><circle cx="${x + 8}" cy="${y - 1}" r="2.200"/></g><path d="M${x - 4} ${y + 4.5}q4 4 8 0" ${line}/>`
}

const BODY: Record<string, (mood: PalMood) => string> = {
  小麦: (m) => `<g fill="#e2b574" ${S}><ellipse cx="32" cy="9" rx="4" ry="7"/><ellipse cx="22" cy="13" rx="4" ry="7" transform="rotate(-32 22 13)"/><ellipse cx="42" cy="13" rx="4" ry="7" transform="rotate(32 42 13)"/></g><circle cx="32" cy="38" r="21" fill="#f6d365" ${S}/>${face(m, 32, 37)}`,
  阿橘: (m) => `<circle cx="32" cy="38" r="22" fill="#ef8f4a" ${S}/><path d="M32 16q2-9 13-8-2 9-13 8Z" fill="#52b386" ${S}/><g fill="#c96a1c"><circle cx="16" cy="31" r="1"/><circle cx="20" cy="49" r="1"/><circle cx="46" cy="51" r="1"/></g>${face(m, 32, 37)}`,
  团子: (m) => `<path d="M32 3v59" stroke="#8c6239" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="54" r="8" fill="#7ec99b" ${S}/><circle cx="32" cy="12" r="8" fill="#ffb8ce" ${S}/><circle cx="32" cy="33" r="18" fill="#fffdf7" ${S}/>${face(m, 32, 32)}`,
  豆包: (m) => `<path d="M8 50Q8 18 32 13q24 5 24 37 0 6-24 6T8 50Z" fill="#fffdf7" ${S}/><path d="M32 13q-7 5-9 12M32 13v11M32 13q7 5 9 12" fill="none" stroke="${INK}" stroke-width="1.400" stroke-linecap="round"/><circle cx="32" cy="12" r="3" fill="#a63218" ${S}/>${face(m, 32, 41)}`,
  芝麻: (m) => `<circle cx="32" cy="36" r="23" fill="#4a4037" ${S}/><g fill="#f3ecde"><ellipse cx="20" cy="20" rx="1" ry="2"/><ellipse cx="34" cy="17" rx="1" ry="2"/><ellipse cx="46" cy="24" rx="1" ry="2"/><ellipse cx="15" cy="50" rx="1" ry="2"/><ellipse cx="48" cy="49" rx="1" ry="2"/></g>${face(m, 32, 36, '#fffdf7')}`,
  年糕: (m) => `<rect x="11" y="11" width="42" height="46" rx="10" fill="#fffdf7" ${S}/><rect x="26" y="15" width="12" height="9" rx="2" fill="#d94a2b" stroke="${INK}" stroke-width="1.300"/>${face(m, 32, 39)}`,
  布丁: (m) => `<path d="M14 55q-3 0-2-4l6-30h28l6 30q1 4-2 4Z" fill="#f6d365" ${S}/><path d="M16 28l2-10q14-5 28 0l2 10q-4 4-8 0-4 4-8 0-4 4-8 0-4 4-8 0Z" fill="#8c4a1f" ${S}/><circle cx="32" cy="12" r="3.600" fill="#d94a2b" ${S}/>${face(m, 32, 42)}`,
  可乐: (m) => `<path d="m36 16 6-13 7 2" fill="none" ${S}/><path d="M13 17h38l-5 42H18Z" fill="#d94a2b" ${S}/><path d="M12 17q0-4 4-4h32q4 0 4 4Z" fill="#fffdf7" ${S}/><path d="M15 30q17 7 34 0l-1.700 14q-15 5-30.600 0Z" fill="#fffdf7"/>${face(m, 32, 37)}`,
  汤圆: (m) => `<circle cx="32" cy="29" r="18" fill="#fffdf7" ${S}/>${face(m, 32, 27)}<path d="M7 41h50q-2 18-25 18T7 41Z" fill="#6ea5d8" ${S}/><path d="M15 48q17 5 34 0" stroke="#fffdf7" stroke-width="2.200" fill="none" stroke-linecap="round"/>`,
  麻薯: (m) => `<path d="M6 47Q8 20 32 19t26 28q0 9-26 9T6 47Z" fill="#a8cfa0" ${S}/><path d="M14 32q4-7 12-8" stroke="#fffdf7" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>${face(m, 32, 41)}`,
}
export const palSvg = (name: string, mood: PalMood = 'calm') => BODY[name]?.(mood) ?? ''
