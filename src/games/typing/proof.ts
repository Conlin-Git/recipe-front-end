/** 每次上屏只保留正确的题面片段，错误字符一律替成 □，不留输入法草稿。 */
export type Edit = [ms: number, keep: number, added: string]
export interface Receipt { n: number; at: number; text: string; keys: number; wrong: number; correct: number }
export const blankReceipt = (): Receipt => ({ n: 0, at: 0, text: '', keys: 0, wrong: 0, correct: 0 })

export function replayEdits(target: string, base: Receipt, edits: Edit[], until: number): Receipt | null {
  if (!Array.isArray(edits) || base.n + edits.length > 6000) return null
  const r = { ...base }
  for (const edit of edits) {
    if (!Array.isArray(edit) || edit.length !== 3) return null
    const [at, keep, added] = edit
    if (!Number.isSafeInteger(at) || at < r.at || at > until || !Number.isSafeInteger(keep) || keep < 0 || keep > r.text.length ||
        typeof added !== 'string' || (!added && keep === r.text.length) || keep + added.length > target.length ||
        r.keys + added.length > 3000) return null
    for (let i = 0; i < added.length; i++) {
      if (added[i] === '□') r.wrong++
      else if (added[i] !== target[keep + i]) return null
    }
    r.text = r.text.slice(0, keep) + added
    r.keys += added.length
    if (added.endsWith('\n')) while (target[r.text.length] === ' ') r.text += ' '
    r.n++
    r.at = at
  }
  r.correct = r.text.length - r.text.split('□').length + 1
  return r
}
