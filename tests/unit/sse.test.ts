import { describe, expect, it } from 'vitest'
import { SseParser } from '../../src/utils/sse'

function run(chunks: string[], flush = true) {
  const out: string[] = []
  const parser = new SseParser((d) => out.push(d))
  chunks.forEach((c) => parser.feed(c))
  if (flush) parser.flush()
  return out
}

describe('SseParser', () => {
  it('任意位置切块结果一致', () => {
    const raw = ': ping\n\ndata: {"a":1}\n\ndata: {"b":"中文"}\r\n\r\ndata:[DONE]\n\n'
    const expected = ['{"a":1}', '{"b":"中文"}', '[DONE]']
    for (let size = 1; size <= raw.length; size++) {
      const chunks = raw.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g'))!
      expect(run(chunks)).toEqual(expected)
    }
  })
  it('多行 data 用换行拼接，忽略 event / id / 注释', () => {
    expect(run(['event: x\nid: 3\ndata: 第一行\n: 注释\ndata: 第二行\n\n'])).toEqual(['第一行\n第二行'])
  })
  it('结尾没有空行时由 flush 补发', () => {
    expect(run(['data: tail'], false)).toEqual([])
    expect(run(['data: tail'])).toEqual(['tail'])
    expect(run(['data: tail\r'])).toEqual(['tail'])
  })
})
