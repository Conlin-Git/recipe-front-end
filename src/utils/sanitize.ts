/** 展示服务端渲染 HTML 前的二次清洗：外链只放行 http(s)，统一新窗口打开。 */
import DOMPurify from 'dompurify'

const purifier = DOMPurify(window)
purifier.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName !== 'A') return
  const href = node.getAttribute('href') ?? ''
  if (/^https?:\/\//i.test(href)) {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer nofollow')
  } else {
    node.removeAttribute('href')
  }
})

export function sanitizeHtml(html: string): string {
  return purifier.sanitize(html, {
    ALLOWED_TAGS: ['p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'b', 'i', 'u', 's', 'del', 'blockquote', 'ul', 'ol', 'li', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'span', 'div', 'img'],
    ALLOWED_ATTR: ['href', 'title', 'class', 'src', 'alt', 'loading', 'target', 'rel'],
    ALLOW_DATA_ATTR: false,
  })
}

export const safeUrl = (url?: string | null) => (url && /^https?:\/\//i.test(url) ? url : undefined)
