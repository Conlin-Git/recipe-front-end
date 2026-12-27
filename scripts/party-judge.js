import soups from 'virtual:referee-soups'
import { judgeSoup, facts } from './soup-judge.js'

const catalog = new Map(soups.map(p => [p.id, p]))
const menu = soups.map(({ id, title, surface, level }) => ({ id, title, surface, level }))
for (const p of soups) {
  if (!p.answer || !p.keys?.length || p.keys.length !== facts[p.id]?.length) throw Error('题库版本不符')
}
export const soupTable = () => ({ judge: 1, menu })

// 旧版也可能附带答案、判定或自制题面，这些字段一律不进状态和重放记录。
export function soupAction(state, action) {
  if (state.judge !== undefined && state.judge !== 1) return null
  if (action?.type === 'pick') {
    const puzzle = menu.find(p => p.id === (action.id ?? action.puzzle?.id))
    return puzzle ? { type: 'pick', puzzle } : null
  }
  if (action?.type !== 'line' && action?.type !== 'reveal') return action
  const puzzle = catalog.get(state.puzzle?.id)
  if (!puzzle || state.phase !== 'ask' || (action.id !== undefined && action.id !== puzzle.id)) return null
  if (action.type === 'reveal') return { type: 'reveal', answer: puzzle.answer }
  const { question, guess } = action.line ?? {}
  if (typeof question !== 'string' || question.trim().length < 2 || question.length > 300 || typeof guess !== 'boolean') return null
  const reply = judgeSoup(puzzle, question, guess)
  return { type: 'line', line: { question, guess, ...reply }, ...(reply.verdict === 'solved' ? { answer: puzzle.answer } : {}) }
}
