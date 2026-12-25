// @vitest-environment jsdom
/** 手机一屏放完：内容分进标签和抽屉之后，每样东西还够得着，发出去的请求也不变。接口用假件，版面高度在真浏览器里量。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, KeepAlive, nextTick, type Component } from 'vue'
import { createRouter, createWebHistory, RouterView, type Router } from 'vue-router'

const gaokao = vi.hoisted(() => ({ getOptions: vi.fn(), getBands: vi.fn(), getGuide: vi.fn(), getCatalog: vi.fn(), listVolunteers: vi.fn() }))
const rooms = vi.hoisted(() => ({ getStats: vi.fn(), getAchievements: vi.fn(), getFriendBoard: vi.fn() }))
const tickets = vi.hoisted(() => vi.fn())
vi.mock('../../src/api/gaokao', () => gaokao)
vi.mock('../../src/api/rooms', () => rooms)
vi.mock('../../src/api/games', () => ({ getTickets: tickets }))
vi.mock('../../src/api/user', () => ({ getMe: async () => ({ id: 1, username: 'conlin', nickname: 'Conlin', avatar_url: null, created_at: '2026-11-02T10:00:00' }), updateMe: vi.fn(), uploadAvatar: vi.fn() }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {} }))
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })

const { useAuthStore } = await import('../../src/stores/auth')
const { default: MePage } = await import('../../src/views/me/MePage.vue')
const { default: GaokaoGuidePage } = await import('../../src/views/gaokao/GaokaoGuidePage.vue')
const { default: GaokaoConvertPage } = await import('../../src/views/gaokao/GaokaoConvertPage.vue')
const { default: GaokaoCatalogPage } = await import('../../src/views/gaokao/GaokaoCatalogPage.vue')

/** 弹窗的离场动画、路由跳转都要过几帧才算完 */
const settle = async () => { await new Promise((r) => setTimeout(r, 50)); await nextTick() }
const all = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)]
const one = <T extends Element = HTMLElement>(s: string, text = '') => { const el = all<T>(s).find((e) => e.textContent!.includes(text)); if (!el) throw new Error(`没有找到 ${s} ${text}`); return el }
const click = async (s: string, text = '') => { one(s, text).click(); await settle() }
async function fill(el: HTMLInputElement, value: string) { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); await settle() }
/** 下拉：点开纸条，挑一项 */
async function choose(within: string, label: string, name = '') { one(`${within} [role="combobox"]${name && `[aria-label="${name}"]`}`).click(); await settle(); one('.slip li', label).click(); await settle(); one('.slip-layer').click(); await settle() }
let app: ReturnType<typeof createApp> | null = null, router: Router
async function open(page: Component, path: string) {
  const blank = { render: () => h('i', { class: 'elsewhere' }) }
  router = createRouter({ history: createWebHistory(), routes: [{ path, component: page }, { path: '/:all(.*)*', component: blank }] })
  await router.push(path)
  app = createApp({ render: () => h(RouterView, null, { default: ({ Component: C }: { Component: Component }) => h(KeepAlive, { include: ['GaokaoGuidePage', 'GaokaoCatalogPage'] }, [h(C)]) }) })
  app.use(router).mount(document.body.appendChild(document.createElement('div')))
  await settle()
}
const back = async () => { const moved = new Promise<void>((r) => { const off = router.afterEach(() => { off(); r() }) }); router.back(); await moved; await settle() }

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().token = 't'
  history.replaceState(null, '', '/')
  gaokao.getOptions.mockReset().mockResolvedValue({
    provinces: ['四川', '河南', '西藏'], reference_years: [2026, 2025], province_score_band_years: { 四川: [2026], 河南: [2026] }, province_tracks: { 四川: ['物理类', '历史类'], 河南: ['物理类'], 西藏: ['理科'] },
    province_reference_batches: { 四川: { 2026: ['本科批A段', '本科批B段'], 2025: ['本科一批', '本科普通批'] }, 河南: { 2026: ['本科普通批'] }, 西藏: { 2026: ['本科普通批'] } }, school_provinces: ['四川', '北京'],
  })
  gaokao.getBands.mockReset().mockImplementation(async (province: string, track: string) => ({ province, track, years: [2026, 2025].map((year) => ({ year, track, bands: [[600, 10, 10], [599, 5, 15], [560, 20, 100], [500, 40, 400]], cutoffs: [{ label: '特殊类型控制线', score: 520, type: 'special', batch: '' }] })) }))
  gaokao.getGuide.mockReset().mockResolvedValue({})
  gaokao.getCatalog.mockReset().mockImplementation(async ({ page }: { page: number }) => ({ items: [{ university_code: `u${page}`, school_code: `s${page}`, university_name: `第 ${page} 页的大学`, years: [2026], tracks: [], record_count: 1, latest_year: 2026 }], total: 45, page, page_size: 20 }))
  gaokao.listVolunteers.mockReset().mockResolvedValue([])
  rooms.getStats.mockReset().mockResolvedValue([{ game: 'azul', mode: 'online', plays: 5, wins: 2, best: 0 }])
  rooms.getAchievements.mockReset().mockResolvedValue([{ code: 'first_win', name: '首胜', desc: '赢下第一局联机游戏', icon: 'trophy', client: false, unlocked_at: null }])
  rooms.getFriendBoard.mockReset().mockResolvedValue({ period: 'month', label: '2026 年 12 月', players: [], records: [] })
  tickets.mockReset().mockResolvedValue({ items: [], more: false })
})
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren() })

// ---------- 我的 ----------
/** 手机上露出来的是哪一块 */
const shown = () => all('.part:not(.off)').map((e) => e.textContent!)
it('我的：三个标签加二级切换，每块都够得着，请求一次也不多发', async () => {
  await open(MePage, '/me')
  expect(one('.profile-page').dataset.tab).toBe('record')
  expect(shown()).toHaveLength(1)
  expect(shown()[0]).toContain('5 局，赢 2 局')
  await click('.shelves button', '亲友榜')
  expect(shown()[0]).toContain('生成海报')
  await click('.tabs button', '收藏')
  expect(shown()[0]).toContain('首胜')
  await click('.shelves button', '票根册')
  expect(shown()).toHaveLength(1)
  expect(shown()[0]).toContain('还没有翻到票根')
  await click('.tabs button', '设置')
  expect(shown()).toHaveLength(0)
  expect(all('.acts button').map((b) => b.textContent)).toEqual(['画个像素头像', '修改密码', '拉开抽屉', '设置与关于', '退出登录', '注销账号'])
  await click('.tabs button', '战绩')
  expect(shown()[0]).toContain('生成海报') // 二级切换记得刚才看的是哪块
  for (const f of [rooms.getStats, rooms.getAchievements, rooms.getFriendBoard, tickets]) expect(f).toHaveBeenCalledTimes(1)
})
it('我的：票根接口出错时说没取到、能再翻一次，不说成一张都没有', async () => {
  tickets.mockRejectedValueOnce(new Error('断网'))
  await open(MePage, '/me')
  await click('.tabs button', '收藏')
  await click('.shelves button', '票根册')
  expect(shown()[0]).toContain('票根没有取到')
  expect(shown()[0]).not.toContain('还没有翻到票根')
  await click('.no-ticket button', '再翻一次')
  expect(shown()[0]).toContain('还没有翻到票根')
})
it('我的：后退回来还在原来的标签，重新点进来从战绩开始', async () => {
  await open(MePage, '/me')
  await click('.tabs button', '设置')
  await click('.acts button', '画个像素头像')
  expect(router.currentRoute.value.path).toBe('/life/pixel')
  await back()
  expect(one('.profile-page').dataset.tab).toBe('setup')
  await router.push('/elsewhere'); await router.push('/me'); await settle()
  expect(one('.profile-page').dataset.tab).toBe('record')
})

// ---------- 高考筛选 ----------
const badge = (name: string) => one('.gate', name).querySelector('i')?.textContent ?? ''
it('高考筛选：抽屉里的条件有数字提示，请求内容和原来一样', async () => {
  await open(GaokaoGuidePage, '/gaokao')
  expect([badge('想去哪里读'), badge('更多条件')]).toEqual(['', '']) // 系统替考生选的批次和年份不算
  expect(one('.gate', '更多条件').textContent).toContain('本科批B段 · 2026 年')
  await click('.gate', '想去哪里读')
  await click('.dialog .group', '西南'); await click('.dialog .chip', '北京'); await click('.dialog .chip', '西藏')
  expect(one('.dialog h2').textContent).toContain('已选 5 个')
  await click('.dialog button', '选好了')
  await click('.gate', '更多条件')
  await choose('.dialog', '本科批A段')
  await fill(one<HTMLInputElement>('.dialog input'), ' 师范 ')
  await click('.dialog [role=switch]')
  expect([badge('想去哪里读'), badge('更多条件')]).toEqual(['5', '3'])
  await click('.dialog button', '选好了')
  await fill(one<HTMLInputElement>('.big'), '38000')
  await click('.submit button')
  expect(gaokao.getGuide.mock.calls[0]![0]).toEqual({
    candidate_province: '四川', school_provinces: ['重庆', '四川', '贵州', '云南', '北京'], candidate_year: expect.any(Number), reference_year: 2026, track: '物理类', rank: 38000, score: undefined,
    batch: '本科批A段', keywords: '师范', exclude_special: false, limit: 100, history_years: 5, sort_by: 'smart',
  })
  expect(router.currentRoute.value.path).toBe('/gaokao/result')
})
it('高考筛选：换省份、换年份后系统重新挑的批次不算自己选的', async () => {
  await open(GaokaoGuidePage, '/gaokao')
  await choose('.base', '河南')
  expect(one('.gate', '更多条件').textContent).toContain('本科普通批 · 2026 年')
  expect(badge('更多条件')).toBe('')
})
it('高考筛选：在抽屉里提交但成绩没填，收起抽屉并停在成绩那一格', async () => {
  await open(GaokaoGuidePage, '/gaokao')
  await click('.gate', '更多条件')
  await click('.dialog button', '看看能上哪些学校')
  expect(all('.dialog')).toHaveLength(0)
  expect(document.activeElement).toBe(one('.big'))
  // 填了但超出范围，由浏览器自带的校验拦下，也要能看见
  await fill(one<HTMLInputElement>('.big'), '9999999')
  await click('.gate', '想去哪里读')
  await click('.dialog button', '看看能上哪些学校')
  expect(all('.dialog')).toHaveLength(0)
  expect(document.activeElement).toBe(one('.big'))
  expect(gaokao.getGuide).not.toHaveBeenCalled()
})
it('高考筛选：抽屉开着就离开页面，不会留在下一页上；回来时填过的还在', async () => {
  await open(GaokaoGuidePage, '/gaokao')
  await fill(one<HTMLInputElement>('.big'), '38000')
  await click('.gate', '想去哪里读')
  await router.push('/elsewhere'); await settle()
  expect(all('.dialog')).toHaveLength(0)
  await back()
  expect(one<HTMLInputElement>('.big').value).toBe('38000')
  expect(all('.dialog')).toHaveLength(0)
})

// ---------- 分数换算 ----------
it('分数换算：控制线和其他年份用标签切换', async () => {
  await open(GaokaoConvertPage, '/gaokao/convert')
  const now = () => all('.more > .card:not(.off)').map((e) => e.querySelector('h2')!.textContent)
  expect(now()).toEqual(['距各条控制线'])
  expect(one('.more > .card:not(.off)').textContent).toContain('超 40')
  await click('.switcher button', '其他年份')
  expect(now()).toEqual(['换到其他年份'])
  expect(one('.more > .card:not(.off)').textContent).toContain('2025 年')
  expect(gaokao.getBands).toHaveBeenCalledTimes(1)
})

// ---------- 院校库 ----------
it('院校库：抽屉里选条件，发出的请求和原来的下拉一样', async () => {
  await open(GaokaoCatalogPage, '/gaokao/catalog')
  const first = { admission_province: '四川', school_provinces: [], year: undefined, track: '物理类', batch: undefined, keywords: '', page: 1, page_size: 20 }
  expect(gaokao.getCatalog.mock.lastCall![0]).toEqual(first)
  await click('.sift')
  await choose('.dialog', '2025 年', '年份')
  await choose('.dialog', '北京', '院校所在地')
  expect(gaokao.getCatalog.mock.lastCall![0]).toEqual({ ...first, year: 2025, school_provinces: ['北京'] })
  expect(one('.sift b').textContent).toBe('2')
  await click('.dialog button', '看这 45 所')
  expect(all('.dialog')).toHaveLength(0)
  await click('[aria-label="下一页"]')
  expect(gaokao.getCatalog.mock.lastCall![0]).toEqual({ ...first, year: 2025, school_provinces: ['北京'], page: 2 })
  expect(gaokao.getCatalog).toHaveBeenCalledTimes(4)
})
it('院校库：翻页从头看；后退回来停在原处，重新点进来从头看', async () => {
  await open(GaokaoCatalogPage, '/gaokao/catalog')
  const roll = one('.roll')
  roll.scrollTop = 300
  await click('[aria-label="下一页"]')
  expect(roll.scrollTop).toBe(0)
  roll.scrollTop = 420
  await router.push('/gaokao/school/1'); await settle()
  roll.scrollTop = 0 // 真浏览器里元素离开页面就丢了滚动位置
  await back()
  expect(roll.scrollTop).toBe(420)
  await router.push('/elsewhere'); await router.push('/gaokao/catalog'); await settle()
  expect(roll.scrollTop).toBe(0)
  expect(gaokao.getCatalog).toHaveBeenCalledTimes(2) // 页面留在内存里，回来不重新请求
})
