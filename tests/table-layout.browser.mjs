/** 在本机 Vite 页面调用 (await import('/tests/table-layout.browser.mjs')).checkTables()
 * 只挂载棋盘组件，使用真实引擎和当前页面的样式，不发房间请求。
 */
import { createApp, h, nextTick } from 'vue'
import { gameById } from '../src/games/catalog'

const games = import.meta.glob(
  '../src/games/{tidebag,relay,lanterns,werewolf,guandan,ridge,tinfort,valley,burrow,nightfair}/index.ts',
  { eager: true, import: 'default' },
)
const sizes = [
  [1040, 720],
  [1300, 812],
  [790, 520],
  [680, 320],
  [600, 280],
  [375, 580],
  [320, 480],
]

function scenario(engine, n, mid) {
  const players = Array.from({ length: n }, (_, seat) => ({
    seat,
    name: seat ? (mid ? '薄荷小圆子朋友' : '朋友') + seat : '方糖',
    kind: 'human',
  }))
  let full = engine.init(players, 4881, engine.defaultOptions, 0)
  for (let step = 0; mid && step < Math.ceil(n * 2.5) && !engine.result(full); step++) {
    let seed = 3547 * (step + 1)
    const p = engine.active(full)[0]
    const action = engine.ai(
      engine.view ? engine.view(full, p) : full,
      p,
      'normal',
      () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    )
    const ctx = { rand: step * 900 + 3, now: step * 200 }
    const reason = engine.validate(full, p, action, ctx)
    if (reason) throw Error(reason)
    full = engine.reduce(full, p, action, ctx).state
  }
  const active = engine.active(full)
  return {
    players,
    mode: 'local',
    state: engine.view ? engine.view(full, 0) : full,
    isMyTurn: active.includes(0),
    active,
    busy: false,
    mySeat: 0,
    result: engine.result(full),
    onEvents() {
      return () => {}
    },
  }
}
export async function checkTables() {
  if (Object.keys(games).length !== 10) throw Error('棋盘测试清单不完整')
  const root = document.createElement('div')
  root.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none'
  document.body.append(root)
  const errors = []
  let tested = 0
  try {
    for (const [path, game] of Object.entries(games)) {
      const id = path.split('/').at(-2)
      const { default: View } = await game.view()
      for (const n of gameById(id).players)
        for (const mid of [false, true]) {
          const session = scenario(game.engine, n, mid)
          const app = createApp({ render: () => h(View, { session, conn: null }) })
          app.mount(root)
          try {
            for (const [width, height] of sizes) {
              root.style.width = width + 'px'
              root.style.height = height + 'px'
              await nextTick()
              if (id === 'guandan') {
                // 等待牌扇和桌面按最新尺寸排好，再检查每个叠放的牌角。
                await new Promise((resolve) => {
                  const observer = new ResizeObserver(() => {
                    observer.disconnect()
                    resolve()
                  })
                  observer.observe(root)
                })
                await nextTick()
                // 只量静止后的牌角，发牌和换行时手牌从原位置滑入。
                await Promise.allSettled(
                  root
                    .getAnimations({ subtree: true })
                    .filter((a) => a.effect.getTiming().iterations !== Infinity)
                    .map((a) => a.finished),
                )
              }
              const box = root.querySelector('.round-table')
              const bounds = box.getBoundingClientRect()
              const buttons = [...box.querySelectorAll('button')].filter((el) => el.offsetWidth > 0)
              const bad = buttons.filter((el) => {
                const r = el.getBoundingClientRect()
                return (
                  r.left < bounds.left - 1 ||
                  r.right > bounds.right + 1 ||
                  r.top < bounds.top - 1 ||
                  r.bottom > bounds.bottom + 1
                )
              })
              const board = root.querySelector('.round-board').getBoundingClientRect()
              const bar = root.querySelector('.round-actions')?.getBoundingClientRect()
              let overlap
              if (id === 'guandan') {
                if (Boolean(bar) !== session.isMyTurn) errors.push('掼蛋操作浮层时机错误')
                const laid = [...root.querySelectorAll('.mini .playing-card')].map((el) => el.getBoundingClientRect())
                overlap = [...root.querySelectorAll('.round-actions button,.status,.seat')].some((el) => {
                  const b = el.getBoundingClientRect()
                  return laid.some((r) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top)
                })
              } else overlap = width >= 600 ? bar.left < board.right - 1 : bar.top < board.bottom - 1
              if (overlap || bad.length || box.scrollWidth > width + 2 || box.scrollHeight > height + 2)
                errors.push(
                  [
                    id,
                    n + '人',
                    mid ? '局中' : '开局',
                    width + '×' + height,
                    overlap ? '操作区重叠' : '越界',
                    ...bad.map((el) => el.textContent.trim()),
                  ].join(' '),
                )
              tested++
            }
          } finally {
            app.unmount()
          }
        }
    }
  } finally {
    root.remove()
  }
  if (errors.length) throw Error(errors.join('\n'))
  return { tested }
}
