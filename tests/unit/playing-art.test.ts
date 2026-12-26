// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { createApp, h, type VNode } from 'vue'
import Face from '../../src/games/holdem/Face.vue'
import PlayingCard from '../../src/games/shared/PlayingCard.vue'
import { cardName, deck, faceOf, isJoker, isRed } from '../../src/games/shared/cards'
import { rankInk, suitInk } from '../../src/games/shared/pokerArt'

function render(node: VNode) {
  const root = document.createElement('div')
  const app = createApp({ render: () => node })
  app.mount(root)
  const copy = root.cloneNode(true) as HTMLElement
  app.unmount()
  return copy
}

describe('手绘扑克', () => {
  it('54 张牌的角标与牌名、花色一致，数字牌的花数与点数一致', () => {
    const codes = deck(true)
    const nodes = render(h('div', codes.map(card => h(PlayingCard, { card })))).querySelectorAll('.playing-card')
    expect(nodes.length).toBe(54)
    codes.forEach((code, index) => {
      const node = nodes[index]!
      expect(node.getAttribute('aria-label')).toBe(cardName(code))
      expect(node.classList.contains('red')).toBe(isRed(code))
      expect(node.querySelector('.corner svg g path')?.getAttribute('d')).toBe(rankInk[isJoker(code) ? code : code[1]!])
      for (const path of node.querySelectorAll('path')) expect(path.getAttribute('d')).toBeTruthy()
      if (isJoker(code)) {
        expect(node.querySelector('.joker')).toBeTruthy()
      } else {
        expect(node.querySelector('.turned path:last-child')?.getAttribute('d')).toBe(suitInk[code[0]!])
      }
      const count = Number(faceOf(code))
      if (count) {
        const spots = node.querySelectorAll('.center path')
        expect(spots.length).toBe(count)
        expect(new Set([...spots].map(p => p.getAttribute('transform'))).size).toBe(count)
        for (const mark of spots) expect(mark.getAttribute('d')).toBe(suitInk[code[0]!])
      } else if (faceOf(code) !== 'A') expect(node.querySelector('.court')).toBeTruthy()
    })
  })

  it('未知牌只渲染牌背，保留掼蛋的自定义牌名、选牌样式以及替换插槽', () => {
    const back = render(h(PlayingCard))
    expect(back.querySelector('.card-back')).toBeTruthy()
    expect(back.querySelector('.corner')).toBeNull()
    const wild = render(h(PlayingCard, { card: 'H2', label: '红桃2 配牌', class: 'wild covered', dim: true }))
    expect(wild.querySelector('.playing-card.wild.covered.dim')?.getAttribute('aria-label')).toBe('红桃2 配牌')
    const custom = render(h(PlayingCard, { label: '自定义' }, () => h('b', '自定义')))
    expect(custom.textContent).toBe('自定义')
    expect(custom.querySelector('svg')).toBeNull()
  })

  it('德州保留大角标和最佳手牌、弃牌视觉状态', () => {
    const board = render(h('div', [h(Face, { card: 'DT', best: true }), h(Face, { card: 'CQ', faded: true }), h(Face)]))
    expect(board.querySelector('.poker-face.best .corner svg g path')?.getAttribute('d')).toBe(rankInk.T)
    expect(board.querySelector('.poker-face.faded .court')).toBeTruthy()
    expect(board.querySelector('.turned')).toBeNull()
    expect(board.querySelector('.card-back')).toBeTruthy()
  })
})
