/**
 * 把一块已经排好版的界面照成一张图，不引入截图库。
 *
 * 做法：连同全站样式一起塞进 SVG 的 foreignObject，当成图片画到画布上。盘面有 SVG、有 CSS、有的带 canvas，只有这条路能原样照下来。
 * 几处容易出岔子的地方：
 * - 样式用原文，不用 cssRules 拼：简写里带变量时，浏览器拼出来的文字会丢掉一部分；
 * - 媒体查询按当前窗口先算好，照片和屏幕上排出来的才是同一种版式；
 * - 图片里取不到外面的东西：贴图先换成 data: 地址，画布先拍平；
 * - 地址只能用 data:，用 blob: 会弄脏画布，导不出来。
 */

const XHTML = 'http://www.w3.org/1999/xhtml', SVG = 'http://www.w3.org/2000/svg'
/** 照片里一切停住，动画都当没有 */
const STILL = '*,*::before,*::after{animation:none!important;transition:none!important}'
const LATE = 8000

/** 媒体查询换成恒真或恒假 */
export function flattenMedia(css: string, matches: (query: string) => boolean = (q) => matchMedia(q).matches) {
  return css.replace(/@media\s*([^{};]+)\{/g, (_, query: string) => (matches(query.trim()) ? '@media all{' : '@media not all{'))
}

const sources = new Map<string, string>()
/** 页面上现有的全部样式，按先后顺序 */
async function pageStyles(): Promise<string> {
  const parts = await Promise.all([...document.styleSheets].map(async (sheet) => {
    const { href, disabled, ownerNode } = sheet
    if (disabled) return ''
    if (!href) return ownerNode?.textContent ?? ''
    if (new URL(href, location.href).origin !== location.origin) return ''
    // 页面正在用的文件，多半直接读缓存
    const text = sources.get(href) ?? await fetch(href).then((r) => (r.ok ? r.text() : ''), () => '')
    if (text) { sources.set(href, text); return text }
    // 断网又没有缓存：退回浏览器拼的，个别背景可能不全，比没有样式强
    return [...sheet.cssRules].map((rule) => rule.cssText).join('\n')
  }))
  return flattenMedia(parts.join('\n'))
}

const pictures = new Map<string, Promise<string>>()
/** 贴图换成 data: 地址，取不到给空的，下次再取 */
function inlined(url: string): Promise<string> {
  if (url.startsWith('data:')) return Promise.resolve(url)
  let found = pictures.get(url)
  if (!found) {
    found = fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(url)))).then((blob) => new Promise<string>((ok, bad) => {
      const reader = new FileReader()
      reader.onload = () => ok(reader.result as string)
      reader.onerror = bad
      reader.readAsDataURL(blob)
    })).catch(() => { pictures.delete(url); return '' })
    pictures.set(url, found)
  }
  return found
}

/** 照原样抄一份，把抄不走的东西（画布、贴图、输入框里的字）补上 */
async function copyOf(el: HTMLElement): Promise<HTMLElement> {
  const copy = el.cloneNode(true) as HTMLElement, twins = [...copy.querySelectorAll('*')]
  await Promise.all([...el.querySelectorAll('*')].map(async (from, i) => {
    const to = twins[i]!
    if (from instanceof HTMLCanvasElement) {
      const flat = document.createElement('img')
      for (const { name, value } of [...from.attributes]) if (name !== 'width' && name !== 'height') flat.setAttribute(name, value)
      if (from.width && from.height) flat.src = from.toDataURL()
      flat.setAttribute('decoding', 'sync')
      flat.style.width = `${from.offsetWidth}px`
      flat.style.height = `${from.offsetHeight}px`
      to.replaceWith(flat)
    } else if (from instanceof HTMLImageElement) {
      const url = await inlined(from.currentSrc || from.src)
      for (const name of ['srcset', 'loading']) to.removeAttribute(name)
      // 苹果的浏览器默认把大图放到后台解码，第一次画会跳过它们
      to.setAttribute('decoding', 'sync')
      if (url) to.setAttribute('src', url); else to.remove()
    } else if (from instanceof SVGImageElement) {
      const url = await inlined(from.href.baseVal)
      if (url) to.setAttribute('href', url); else to.remove()
    } else if (from instanceof HTMLInputElement) to.setAttribute('value', from.value)
    else if (from instanceof HTMLTextAreaElement) to.textContent = from.value
    else if (from.matches('iframe, video, audio, script')) to.remove()
  }))
  return copy
}

async function negative(content: HTMLElement, css: string, w: number, h: number): Promise<HTMLImageElement> {
  const svg = document.createElementNS(SVG, 'svg'), hole = document.createElementNS(SVG, 'foreignObject'), style = document.createElementNS(XHTML, 'style')
  for (const node of [svg, hole]) { node.setAttribute('width', String(w)); node.setAttribute('height', String(h)) }
  // 要发出去的图一律用浅色：和纸面一个调子，也不随看的人的主题变
  svg.setAttribute('data-theme', 'light')
  svg.setAttribute('style', 'background:none')
  style.textContent = css + STILL
  hole.append(style, content)
  svg.append(hole)
  // XML 里不许有控制字符，昵称里真有人带
  // eslint-disable-next-line no-control-regex
  const xml = new XMLSerializer().serializeToString(svg).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`
  let late: ReturnType<typeof setTimeout> | undefined
  await Promise.race([image.decode(), new Promise((_, bad) => { late = setTimeout(() => bad(new Error('照片洗得太久')), LATE) })]).finally(() => clearTimeout(late))
  return image
}

/**
 * 底片落到画布上有两条路，各有各的毛病，用之前先拿一小块试一次：
 * - 先转成位图：苹果的浏览器只有这条路阴影是对的；Chrome 会把画布弄脏，导不出图；
 * - 直接画：Chrome 没问题；苹果的浏览器放大时阴影会错开一截。
 */
type Way = 'bitmap' | 'direct'
async function print(way: Way, image: HTMLImageElement, w: number, h: number): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')
  canvas.width = w
  canvas.height = h
  if (!c) throw new Error('没有画布可用')
  if (way === 'direct') { c.drawImage(image, 0, 0, w, h); return canvas }
  const bitmap = await createImageBitmap(image, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
  c.drawImage(bitmap, 0, 0)
  bitmap.close()
  return canvas
}
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** 苹果的浏览器说底片好了，里面套着的贴图可能还没解开，画出来会少几块：隔一会儿再画一张，直到前后两张一样。换个尺寸又要重新解，所以每次都按原尺寸画 */
async function printed(image: HTMLImageElement, w: number, h: number) {
  let photo = await print('bitmap', image, w, h), last = photo.toDataURL('image/jpeg', 0.3)
  for (let i = 0; i < 6; i++) {
    await pause(50)
    photo.width = 0 // 旧 iPhone 的画布总内存有上限，用完当场放掉
    photo = await print('bitmap', image, w, h)
    const now = photo.toDataURL('image/jpeg', 0.3)
    if (now === last) break
    last = now
  }
  return photo
}
let known: Promise<Way | null> | undefined
async function probe(): Promise<Way | null> {
  const patch = document.createElement('div')
  patch.style.cssText = 'width:8px;height:8px;background:#0a0'
  try {
    const image = await negative(patch, '', 8, 8)
    for (const way of ['bitmap', 'direct'] as const) {
      try { const [r, g, , a] = (await print(way, image, 16, 16)).getContext('2d')!.getImageData(8, 8, 1, 1).data; if (r! < 60 && g! > 120 && a === 255) return way } catch { /* 换另一条路 */ }
    }
  } catch { /* 连底片都做不出来 */ }
  return null
}
/** 这台设备能不能照。不能就整本用文字版 */
export const canShoot = async () => (await (known ??= probe())) !== null

/** 什么都没照上：全透明，或者从头到尾一个颜色 */
function blank(canvas: HTMLCanvasElement) {
  const small = document.createElement('canvas'), n = (small.width = small.height = 32), c = small.getContext('2d', { willReadFrequently: true })!
  c.drawImage(canvas, 0, 0, n, n)
  const { data } = c.getImageData(0, 0, n, n)
  let low = 255, high = 0
  for (let i = 0; i < data.length; i += 4) { const v = ((data[i]! * 2 + data[i + 1]! * 3 + data[i + 2]!) / 6) * (data[i + 3]! / 255); low = Math.min(low, v); high = Math.max(high, v) }
  return high - low < 6
}

/** 照下 el 现在的样子，放大到 width 宽；没画东西的地方是透明的。照不出来就抛错，由调用方换成文字版 */
export async function photograph(el: HTMLElement, width: number): Promise<HTMLCanvasElement> {
  const way = await (known ??= probe()), w = el.offsetWidth, h = el.offsetHeight
  if (!way || !w || !h) throw new Error('这台设备照不了')
  const [css, copy] = await Promise.all([pageStyles(), copyOf(el)])
  copy.style.cssText = `position:relative;width:${w}px;height:${h}px;overflow:hidden`
  const image = await negative(copy, css, w, h), high = Math.round((h * width) / w)
  const photo = way === 'bitmap' && copy.querySelector('img, image') ? await printed(image, width, high) : await print(way, image, width, high)
  if (blank(photo)) throw new Error('照出来是空的')
  return photo
}
