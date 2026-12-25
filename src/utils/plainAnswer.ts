/**
 * 回答还在写的时候给人看的样子：去掉图片链接、星号、井号这些排版记号，写完由服务端排好的版本换上。
 * 只管显示，存的内容一个字不动。末尾那半截还不知道是什么的记号（刚打出一半的图片、加粗）也先不露面。
 */
const FENCE = /^\s*(```|~~~)/
/** 圆括号里的地址，自己还能再带一层括号 */
const ADDRESS = String.raw`(?:[^()]|\([^()]*\))*`
const IMAGE = new RegExp(String.raw`!\[[^\]]*\]\(${ADDRESS}\)`, 'g'), LINK = new RegExp(String.raw`\[([^\]]*)\]\(${ADDRESS}\)`, 'g')
const HALF_IMAGE = new RegExp(String.raw`!(?:\[[^\]]*(?:\](?:\(${ADDRESS}(?:\([^()]*)?)?)?)?$`), HALF_LINK = new RegExp(String.raw`\[([^\]]*)\]\(${ADDRESS}(?:\([^()]*)?$`)

/** 这几个星号是算式或通配符，不是加粗：3*4、2**10、a*b、两边都空着的、*.log */
const sum = (stars: string, before: string, after: string) => (stars.length < 3 && /\d/.test(before) && /\d/.test(after))
  || (stars === '*' && ((/[\w$)\]]/.test(before) && /[\w$([]/.test(after)) || (before === ' ' && after === ' ') || (/[\s(]/.test(before) && after === '.')))
/** 一行正文里的记号。行内代码里的原样留着，只去掉外面的反引号 */
function words(line: string): string {
  return line.split(/(`+[^`]+`+)/).map((part, i) => (i % 2
    ? part.replace(/^`+|`+$/g, '')
    : part
      .replace(IMAGE, '')
      .replace(LINK, '$1')
      .replace(/~~|`+/g, '')
      .replace(/\*+/g, (stars, at: number, text: string) => (sum(stars, text[at - 1] ?? ' ', text[at + stars.length] ?? '') ? stars : '')))).join('')
}
/** 最后一行还没写完：收不了尾的图片整个不要，链接只留文字 */
const unfinished = (line: string) => line.replace(HALF_IMAGE, '').replace(HALF_LINK, '$1').replace(/\[([^\]]*)$/, '$1')

export function plainAnswer(markdown: string): string {
  const out: string[] = [], lines = markdown.split('\n')
  let code = false
  lines.forEach((raw, i) => {
    const last = i === lines.length - 1
    // 围栏只打出来一两个反引号时也认
    if (FENCE.test(raw) || (last && /^\s*(`{1,2}|~{1,2})$/.test(raw))) { code = !code; return }
    if (code) { out.push(raw); return }
    // 分隔线、表头下面那一行，以及刚打出来的列表符号和井号
    if (/^\s*([-*_]\s*){3,}$/.test(raw) || /^\s*\|?[\s:|-]*-[\s:|-]*\|[\s:|-]*$/.test(raw) || (last && /^\s*(\|[\s:|-]*|[-*+>]|#{1,6}|\*\*)\s*$/.test(raw))) return
    let line = (last ? unfinished(raw) : raw).replace(/^\s*#{1,6}\s+/, '').replace(/^\s*(>\s?)+/, '').replace(/^(\s*)[-*+]\s+/, '$1• ')
    if (/^\s*\|.*\|?\s*$/.test(line)) line = line.replace(/^\s*\||\|\s*$/g, '').split('|').map((cell) => cell.trim()).filter(Boolean).join(' · ')
    line = words(line)
    // 整行只有一张图的，去掉图就不留空行了
    if (line.trim() || !raw.trim()) out.push(line)
  })
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()
}
