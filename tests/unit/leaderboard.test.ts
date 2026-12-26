// @vitest-environment jsdom
/** 排行榜：榜单弹窗的切换与名次说明、终局后交不交成绩、按哪个榜问名次。接口用假件。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, effectScope, h, nextTick, shallowReactive, type EffectScope } from 'vue'
import type { Champion, Leaderboard } from '../../src/api/rooms'
import { championText } from '../../src/games/boards'
import { GAMES, gameById } from '../../src/games/catalog'

const api = vi.hoisted(() => ({ get: vi.fn(), submit: vi.fn() }))
vi.mock('../../src/api/rooms', () => ({ getLeaderboard: api.get, submitScore: api.submit }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {} }))
vi.mock('../../src/stores/auth', () => ({ useAuthStore: () => ({ isLoggedIn: true, user: { id: 1 }, token: `h.${btoa('{"sub":"1"}')}.s` }) }))
vi.mock('../../src/games/core/session', () => ({ LocalSession: class { constructor(o: object) { return Object.assign(shallowReactive(Object.create(new.target.prototype)), o) } } }))
vi.stubGlobal('matchMedia', () => ({ matches: false }))
vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })

const { default: GameLeaderboard } = await import('../../src/components/games/GameLeaderboard.vue')
const { useStanding } = await import('../../src/composables/useStanding')
const { LocalSession } = await import('../../src/games/core/session')
const row = (rank: number, score: number, wins = 1) => ({ rank, user_id: rank, name: `玩家${rank}`, avatar: null, score, wins, plays: 4, rate: wins * 25, best_at: '2026-12-24T10:00:00' })
const board = (over: Partial<Leaderboard> = {}): Leaderboard => ({ game: 'lasvegas', metric: 'high_score', unit: '万', mode: 'online', modes: ['online', 'solo'], period: 'all', total_players: 2, items: [row(1, 82), row(2, 60)], me: null, ...over })
const me = (over: object = {}) => ({ rank: 2, score: 60, wins: 1, plays: 4, rate: 25, fresh: false, gap_to_top: 22, gap_to_prev: 22, ...over })
const settle = async () => { for (let i = 0; i < 6; i++) { await vi.advanceTimersByTimeAsync(0); await nextTick() } }
let app: ReturnType<typeof createApp> | null = null, scope: EffectScope
beforeEach(() => { vi.useFakeTimers(); setActivePinia(createPinia()); api.get.mockReset().mockResolvedValue(board()); api.submit.mockReset().mockResolvedValue({}); scope = effectScope() })
afterEach(() => { app?.unmount(); app = null; scope.stop(); document.body.replaceChildren(); vi.useRealTimers() })

it('目录里比胜场、不设榜的游戏和方案一致', () => {
  expect(GAMES.filter((g) => g.board === 'none').map((g) => g.id).sort()).toEqual(['nes', 'watch', 'wheel'])
  expect(GAMES.filter((g) => g.board === 'wins').map((g) => g.id).sort()).toEqual(['avalon', 'burrow', 'codenames', 'davinci', 'gomoku', 'guandan', 'holdem', 'kittens', 'lanterns', 'loveletter', 'machikoro', 'mahjong', 'nightfair', 'relay', 'ridge', 'soup', 'tidebag', 'tinfort', 'undercover', 'valley', 'werewolf', 'xiangqi'])
})
it('大厅角标按排法换说法', () => {
  const c = (metric: Champion['metric'], unit: string, score: number) => championText({ metric, unit, score, name: '阿福', avatar: null })
  expect([c('high_score', '万', 82), c('low_score', '个牛头', 3), c('wins', '胜', 12)]).toEqual(['最高 82 万 · 阿福', '最少 3 个牛头 · 阿福', '最多 12 胜 · 阿福'])
})

describe('榜单弹窗', () => {
  async function mount(props: object) {
    app = createApp({ render: () => h(GameLeaderboard, { meta: gameById('lasvegas')!, ...props }) })
    app.mount(document.body.appendChild(document.createElement('div')))
    await settle()
  }
  it('小卡显示前三名，点开看完整榜单，切换榜单和时间会重新取', async () => {
    await mount({ card: true })
    expect(api.get).toHaveBeenCalledWith('lasvegas', { limit: 3 })
    const card = document.querySelector<HTMLButtonElement>('.top')!
    expect(card.textContent).toContain('82 万')
    card.click(); await settle()
    expect(document.querySelectorAll('[role="dialog"] li')).toHaveLength(2)
    const tab = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent!.includes(label))!
    api.get.mockResolvedValue(board({ mode: 'solo', items: [] }))
    tab('单人榜').click(); await settle()
    expect(api.get.mock.lastCall).toEqual(['lasvegas', { mode: 'solo', period: 'all', limit: 50 }])
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain('还没有人上榜')
    tab('本月').click(); await settle()
    expect(api.get.mock.lastCall).toEqual(['lasvegas', { mode: 'solo', period: 'month', limit: 50 }])
  })
  it.each([[me(), '你排第 2，60 万，距上一名差 22 万'], [me({ gap_to_prev: 0 }), '和上一名成绩相同'], [me({ rank: 1 }), '你是第一名'], [null, '你还没有上榜']])('说明自己的名次 %#', async (mine, text) => {
    api.get.mockResolvedValue(board({ me: mine }))
    await mount({ open: true })
    expect(document.querySelector('.mine')!.textContent).toContain(text)
  })
})

describe('终局名次', () => {
  const people = (...kinds: string[]) => kinds.map((kind, seat) => ({ seat, kind, difficulty: 'hard' }))
  function play(id: string, session: Record<string, unknown>, realtime = false) {
    const live = shallowReactive({ result: null, mySeat: 0, ...session })
    const s = session.local ? new LocalSession(live as never) : live
    const standing = scope.run(() => useStanding(() => ({ meta: gameById(id)!, session: s as never, realtime })))!
    return { standing, end: async (result: object) => { (s as { result: object }).result = result; await vi.advanceTimersByTimeAsync(1000); await settle() } }
  }
  const replay = () => ({ startedAt: Date.now() - 200_000 })

  it('单机对 AI：交成绩（带时长和难度），再问单人榜', async () => {
    api.get.mockResolvedValue(board({ mode: 'solo', me: me({ rank: 1, fresh: true }) }))
    const { standing, end } = play('lasvegas', { local: true, players: people('human', 'ai'), replay: replay() })
    await end({ winners: [0], scores: [60, 40] })
    expect(api.submit).toHaveBeenCalledWith('lasvegas', 60, { duration_sec: 200, players: 2, difficulty: 'hard' }, true, expect.stringMatching(/^[A-Za-z0-9_-]{8,40}$/))
    expect(localStorage.getItem('fz_scores')).toBeNull() // 交成了就从本机拿掉
    expect(api.get).toHaveBeenCalledWith('lasvegas', { mode: 'solo', limit: 1 })
    expect(standing.value).toEqual({ fresh: true, text: '新纪录，全站单人榜第 1 名' })
  })
  it('联机：不交成绩，两位真人以上问联机榜；胜场榜不说新纪录', async () => {
    api.get.mockResolvedValue(board({ metric: 'wins', unit: '胜', modes: ['online'], me: me({ wins: 12, fresh: true }) }))
    const { standing, end } = play('gomoku', { players: people('human', 'human') })
    await end({ winners: [0] })
    expect(api.submit).not.toHaveBeenCalled()
    expect(api.get).toHaveBeenCalledWith('gomoku', { mode: 'online', limit: 1 })
    expect(standing.value).toEqual({ fresh: false, text: '全站第 2 名，累计 12 胜' })
  })
  it('同屏多人、实时游戏、对 AI 的胜场游戏、观战、不设榜的都不交也不问', async () => {
    for (const [id, session, realtime] of [
      ['lasvegas', { local: true, players: people('human', 'human'), replay: replay() }, false],
      ['tetris', { local: true, players: people('human'), replay: replay() }, true],
      ['gomoku', { local: true, players: people('human', 'ai'), replay: replay() }, false],
      ['lasvegas', { mySeat: null, players: people('human', 'human') }, false],
      ['wheel', { players: people('human', 'human') }, false],
    ] as const) { const { standing, end } = play(id, session, realtime); await end({ winners: [0], scores: [1, 2] }); expect(standing.value).toBeNull() }
    expect(api.submit).not.toHaveBeenCalled()
    expect(api.get).not.toHaveBeenCalled()
  })
  it('最好成绩虽然是刚打的，但不是这一局：不说新纪录；吃牛头按负分报也认得出', async () => {
    api.get.mockResolvedValue(board({ mode: 'solo', me: me({ score: 60, fresh: true }) }))
    const worse = play('lasvegas', { local: true, players: people('human', 'ai'), replay: replay() })
    await worse.end({ winners: [1], scores: [41, 50] })
    expect(worse.standing.value).toEqual({ fresh: false, text: '全站单人榜第 2 名，最好成绩 60 万' })
    api.get.mockResolvedValue(board({ metric: 'low_score', unit: '个牛头', mode: 'solo', me: me({ score: 12, fresh: true }) }))
    const bulls = play('nimmt', { local: true, players: people('human', 'ai'), replay: replay() })
    await bulls.end({ winners: [0], scores: [-12, -30] })
    expect(bulls.standing.value!.fresh).toBe(true)
  })
  it('提交失败：不显示名次、不报错，说明成绩留在本机；内容不合格的说明原因，不再留着', async () => {
    api.submit.mockRejectedValue(new Error('断网'))
    const { standing, end } = play('lasvegas', { local: true, players: people('human', 'ai'), replay: replay() })
    await end({ winners: [1], scores: [1, 2] })
    expect(standing.value).toEqual({ fresh: false, text: '成绩先存在这台设备上了，网络好了自动补交' })
    expect(JSON.parse(localStorage.getItem('fz_scores')!)).toMatchObject([{ uid: 1, game: 'lasvegas', score: 1 }])
    expect(api.get).not.toHaveBeenCalled()
    localStorage.clear()
    const { ApiError } = await import('../../src/api/request')
    api.submit.mockRejectedValue(new ApiError(400, '这一局太短，不计入排行榜'))
    const short = play('lasvegas', { local: true, players: people('human', 'ai'), replay: replay() })
    await short.end({ winners: [1], scores: [1, 2] })
    expect([short.standing.value?.text, localStorage.getItem('fz_scores')]).toEqual(['这一局太短，不计入排行榜', null])
  })
})
