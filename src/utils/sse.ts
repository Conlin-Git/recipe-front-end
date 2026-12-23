/**
 * 标准 SSE 解析器：按行增量解析，支持多行 data、注释心跳、CRLF 与跨分块截断。
 * 只关心 data 字段，本项目的事件类型与断点 id 都放在 JSON 里。
 */
export class SseParser {
  private buffer = ''
  private data: string[] = []
  private readonly onData: (data: string) => void

  constructor(onData: (data: string) => void) {
    this.onData = onData
  }

  feed(chunk: string) {
    this.buffer += chunk
    let start = 0
    for (let i = 0; i < this.buffer.length; i++) {
      const char = this.buffer[i]
      if (char !== '\n' && char !== '\r') continue
      // 分块正好断在 \r 与 \n 之间：等下一块再判断，避免多算一个空行
      if (char === '\r' && i === this.buffer.length - 1) break
      this.line(this.buffer.slice(start, i))
      if (char === '\r' && this.buffer[i + 1] === '\n') i++
      start = i + 1
    }
    this.buffer = this.buffer.slice(start)
  }

  /** 流结束：处理没有以空行收尾的最后一帧。 */
  flush() {
    const rest = this.buffer.replace(/\r$/, '')
    this.buffer = ''
    if (rest) this.line(rest)
    this.dispatch()
  }

  private line(line: string) {
    if (line === '') return this.dispatch()
    if (line.startsWith(':')) return
    const colon = line.indexOf(':')
    const field = colon < 0 ? line : line.slice(0, colon)
    if (field !== 'data') return
    const value = colon < 0 ? '' : line.slice(colon + 1)
    this.data.push(value.startsWith(' ') ? value.slice(1) : value)
  }

  private dispatch() {
    if (!this.data.length) return
    const data = this.data.join('\n')
    this.data = []
    this.onData(data)
  }
}
