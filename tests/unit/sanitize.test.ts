// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { sanitizeHtml } from '../../src/utils/sanitize'
import { safeUrl } from '../../src/utils/url'

describe('sanitizeHtml', () => {
  it('移除脚本与事件属性', () => {
    const html = sanitizeHtml('<p onclick="x()">好<script>alert(1)</script><img src="/a.jpg" onerror="x()"></p><iframe src="//e"></iframe>')
    expect(html).not.toMatch(/script|onclick|onerror|iframe/i)
    expect(html).toContain('src="/a.jpg"')
  })
  it('外链只放行 http(s) 并新窗口打开', () => {
    expect(sanitizeHtml('<a href="https://a.com">a</a>')).toMatch(/target="_blank".*rel="noopener|rel="noopener.*target="_blank"/)
    for (const href of ['javascript:alert(1)', 'data:text/html,x', '//evil.com', '/api/v1/auth/logout']) {
      expect(sanitizeHtml(`<a href="${href}">a</a>`)).not.toContain('href')
    }
  })
  it('safeUrl 拒绝非 http 协议', () => {
    expect(safeUrl('javascript:1')).toBeUndefined()
    expect(safeUrl('https://a.com')).toBe('https://a.com')
  })
})
