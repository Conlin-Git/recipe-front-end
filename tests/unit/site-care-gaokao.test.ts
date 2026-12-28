// @vitest-environment jsdom
/** 高考各页的小毛病：删表连点、换省份后的科类、没收录的学校、筛选残留、没取到时怎么说、键盘够得着。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App, type Component } from 'vue'
import { createMemoryHistory, createRouter, RouterView, type RouteRecordRaw } from 'vue-router'

/** 走势图最后一次画的内容 */
const chart = vi.hoisted(() => ({ option: null as { series: Array<{ name: string }> } | null }))
vi.mock('../../src/components/gaokao/chart', () => ({ init: () => ({ setOption: (o: never) => { chart.option = o }, resize() {}, dispose() {} }) }))
vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
  Element.prototype.scrollTo = (() => {}) as never
  Element.prototype.scrollIntoView = (() => {}) as never
  HTMLCanvasElement.prototype.getContext = (() => null) as never
})
const settle = async (n = 10) => { for (let i = 0; i < n; i++) { await new Promise((r) => setTimeout(r, 4)); await nextTick() } }
const $ = <T extends HTMLElement>(css: string) => document.querySelector<T>(css)
const all = <T extends HTMLElement>(css: string) => [...document.querySelectorAll<T>(css)]
const button = (text: string) => all<HTMLButtonElement>('button').find((b) => b.textContent!.includes(text) || (b.getAttribute('aria-label') ?? '').includes(text))!
const jwt = (id: number) => `h.${btoa(JSON.stringify({ sub: String(id), exp: 4e9 }))}.s`
const reply = (data: unknown, status = 200, msg = '') => new Response(JSON.stringify({ code: status === 200 ? 0 : status, data, msg }), { status })
/** 接口按地址给数据；没写的回空 */
function serve(routes: Array<[RegExp, (url: string, init: RequestInit) => unknown]>) {
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => { const hit = routes.find(([at]) => at.test(url)), out = hit ? await hit[1](url, init) : null; return out instanceof Response ? out : reply(out) })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
let app: App | null = null
/** 只装这一页，其余地址都是空白页 */
async function open(path: string, name: string, at: string, load: () => Promise<unknown>) {
  const pinia = createPinia(); setActivePinia(pinia)
  const routes = [{ path: at, name, component: load }, { path: '/:p(.*)*', component: { render: () => null } }] as RouteRecordRaw[]
  const router = createRouter({ history: createMemoryHistory(), routes })
  app = createApp({ render: () => h(RouterView as Component) }).use(pinia).use(router)
  await router.push(path)
  app.mount(document.body.appendChild(document.createElement('div')))
  await settle()
  return router
}
/** 下拉：点开，挑一项 */
async function choose(label: string, text: string) { $(`[role=combobox][aria-label="${label}"]`)!.click(); await settle(3); all('[role=option]').find((o) => o.textContent!.trim() === text)!.click(); await settle(25) }
const picked = (label: string) => $(`[role=combobox][aria-label="${label}"] b`)?.textContent
async function choices(label: string) { $(`[role=combobox][aria-label="${label}"]`)!.click(); await settle(3); const list = all(`[role=listbox][aria-label="${label}"] [role=option] .word`).map((o) => o.textContent!.trim()); $(`[role=combobox][aria-label="${label}"]`)!.click(); await settle(3); return list }
const toasts = async () => (await import('../../src/composables/useToast')).toastState.list.map((t) => t.text)
/** jsdom 不认样式里的过渡：补上弹窗收起的 0.18 秒，这段时间里按钮还在、还点得到 */
function slowly() { const real = window.getComputedStyle; vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => new Proxy(real(el, p), { get: (t, k) => (k === 'transitionDelay' ? '0s' : k === 'transitionDuration' ? '0.18s' : (t as never)[k]) })) }
beforeEach(() => { vi.resetModules(); chart.option = null; localStorage.clear(); localStorage.setItem('recipe_token', jwt(7)) })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const item = (n: number) => ({ id: `s${n}`, university_name: `${n}号大学`, group_code: '', group_name: '', major_name: '', tier: '稳', tags: [], flags: [], adjust: true, note: '', min_rank: n * 1000 })
const lists = () => [{ id: 1, title: '表一', profile: {}, items: [item(1)], revision: 1, updated_at: '' }, { id: 2, title: '表二', profile: {}, items: [item(2), item(3)], revision: 1, updated_at: '' }]

describe('删除志愿表时连点', () => {
  async function table() {
    const gone: string[] = [], wait = { on: null as Promise<void> | null }
    serve([[/volunteers\/(\d)/, async (url, init) => {
      const id = /volunteers\/(\d)/.exec(url)![1]!
      if (init.method !== 'DELETE') return { revision: 2, updated_at: '' }
      await wait.on
      if (gone.includes(id)) return reply(null, 404, '志愿表不存在')
      gone.push(id)
      return new Response(null, { status: 204 })
    }], [/volunteers/, lists]])
    slowly()
    await open('/gaokao/volunteer', 'gaokao-volunteer', '/gaokao/volunteer', () => import('../../src/views/gaokao/GaokaoVolunteerPage.vue'))
    button('删除这张表').click(); await settle(3)
    return { gone, wait, sure: button('删除志愿表'), words: () => $('[role=dialog] p')?.textContent, left: () => all('.lists .chip').map((b) => b.textContent!.trim()) }
  }
  it('弹窗收起的工夫里又点了一下：下一张表不受牵连，弹窗里说的也一直是要删的那张', async () => {
    const t = await table()
    t.sure.click(); await settle(3)
    expect([t.gone, t.sure.isConnected]).toEqual([['1'], true])
    expect(t.words()).toContain('「表一」里的 1 个志愿')
    t.sure.click(); await settle(4)
    expect([t.gone, t.left(), await toasts()]).toEqual([['1'], ['表二', '新建'], []])
  })
  it('请求途中又点了一下：只删一次，不冒出「志愿表不存在」', async () => {
    const t = await table()
    let go!: () => void
    t.wait.on = new Promise((r) => { go = r })
    t.sure.click(); t.sure.click(); await nextTick(); t.sure.click()
    go(); await settle(6)
    expect([t.gone, await toasts()]).toEqual([['1'], []])
  })
})

const NAMES: Record<string, string> = { 1000000001: '甲大学', 1000000002: '乙大学' }
const two = 'codes=1000000001,1000000002'
/** 院校详情按服务端的规矩给：没有要的那个科类，就给排在第一个的 */
function detail(has: Record<string, Record<string, string[]>>) {
  return (url: string) => {
    const code = /schools\/(\d+)/.exec(url)![1]!, q = new URLSearchParams(url.split('?')[1]), tracks = has[code]![q.get('province')!] ?? [], asked = q.get('track')!
    const track = tracks.includes(asked) ? asked : [...tracks].sort()[0] ?? asked, n = code === '1000000001' ? 1 : 2
    const year = { year: 2026, min_score: 600 + n, max_score: 620 + n, min_rank: 9000 - n * 1000, best_rank: 1000, plan: n * 10, groups: 1 }
    return {
      profile: { code, name: NAMES[code], province: '四川', city: '成都', level: '本科', department: '', category: '综合', ownership: '公办' }, province: q.get('province'), track, tracks,
      groups: tracks.length ? [{ year: 2026, batch: '本科批', group_code: '1', group_name: '一组', min_rank: 1, min_score: 1, plan_count: 1, data_quality: '' }] : [], trend: tracks.length ? [year] : [], official_url: '', disclaimer: '',
    }
  }
}
describe('院校对比', () => {
  const options = { provinces: ['四川', '浙江'], province_tracks: { 四川: ['历史类', '文科', '物理类', '理科'], 浙江: ['综合'] }, province_admission_tracks: { 四川: ['历史类', '物理类'], 浙江: ['综合'] } }
  const both = { 1000000001: { 四川: ['历史类', '物理类'], 浙江: ['综合'] }, 1000000002: { 四川: ['物理类'], 浙江: ['综合'] } }
  const compare = async (query: string, routes: Parameters<typeof serve>[0]) => { const fetch = serve(routes); return { fetch, router: await open(`/gaokao/compare?${query}`, 'gaokao-compare', '/gaokao/compare', () => import('../../src/views/gaokao/GaokaoComparePage.vue')) } }
  const row = (label: string) => { const tr = all('tbody tr').find((t) => t.querySelector('th')!.textContent === label)!; return [...tr.querySelectorAll('td.num')].map((td) => `${td.textContent}${td.classList.contains('best') ? '★' : ''}`) }
  const asked = (fetch: ReturnType<typeof serve>) => fetch.mock.calls.map(([url]) => String(url)).filter((u) => /schools\//.test(u)).map((u) => { const q = new URLSearchParams(u.split('?')[1]); return `${q.get('province')}${q.get('track')}` })

  it('换省份时科类一起换到那个省有的，不拿旧科类去问', async () => {
    const { fetch, router } = await compare(`${two}&province=浙江&track=综合`, [[/options/, () => options], [/schools\/\d/, detail(both)]])
    await choose('考生省份', '四川')
    expect([picked('考生省份'), picked('科类'), router.currentRoute.value.query]).toEqual(['四川', '物理类', expect.objectContaining({ province: '四川', track: '物理类', codes: '1000000001,1000000002' })])
    expect([...new Set(asked(fetch))]).toEqual(['浙江综合', '四川物理类'])
    expect(row('最低投档分')).toEqual(['601', '602★'])
  })
  it('旧链接里的科类这个省没有：选项到了就校正；两省都有的科类换省份时不动', async () => {
    const same = { ...options, provinces: ['四川', '广东'], province_tracks: { 四川: ['历史类', '物理类'], 广东: ['历史类', '物理类'] }, province_admission_tracks: undefined }
    const school = detail({ 1000000001: { 四川: ['历史类', '物理类'], 广东: ['历史类', '物理类'] }, 1000000002: { 四川: ['物理类'], 广东: ['物理类'] } })
    const { router } = await compare(`${two}&province=四川&track=综合`, [[/options/, () => same], [/schools\/\d/, school]])
    expect([router.currentRoute.value.query.track, picked('科类')]).toEqual(['物理类', '物理类'])
    await choose('科类', '历史类'); await choose('考生省份', '广东')
    expect(router.currentRoute.value.query).toMatchObject({ province: '广东', track: '历史类' })
  })
  it('学校没有所选科类的投档：那一列写未收录，不参加最好，也不进走势图', async () => {
    await compare(`${two}&province=四川&track=历史类`, [[/options/, () => options], [/schools\/\d/, detail(both)]])
    expect([row('数据年份'), row('最低投档分'), row('最低位次'), row('普通专业组数'), row('计划人数')]).toEqual([['2026', '未收录'], ['601', '—'], ['8,000', '—'], ['1', '—'], ['10', '—']])
    expect([...new Set(chart.option!.series.map((s) => s.name))]).toEqual(['甲大学'])
    expect(all('thead .school a').map((a) => a.textContent)).toEqual(['甲大学', '乙大学'])
  })
  it('第一次就没取到：说没取到、能重试，不留一张没有学校的空表', async () => {
    let down = true
    await compare(`${two}&province=四川&track=物理类`, [[/options/, () => options], [/schools\/\d/, (url) => (down ? reply(null, 503, '服务暂时不可用') : detail(both)(url))]])
    expect([$('table'), $('.empty')?.textContent]).toEqual([null, expect.stringContaining('服务暂时不可用')])
    down = false
    button('重试').click(); await settle()
    expect([row('最低投档分'), $('.empty')]).toEqual([['601', '602★'], null])
  })
})

describe('科类只列有投档记录的', () => {
  const options = {
    provinces: ['四川', '河南'], reference_years: [2026], province_score_band_years: { 四川: [2026, 2023], 河南: [2026] }, school_provinces: [],
    province_tracks: { 四川: ['历史类', '文科', '物理类', '理科'], 河南: ['历史类', '物理类'] }, province_admission_tracks: { 四川: ['历史类', '物理类'], 河南: [] },
    province_reference_batches: { 四川: { 2026: ['本科批'] }, 河南: { 2026: ['本科批'] } },
  }
  const PAGES = [
    ['查志愿', '/gaokao', () => import('../../src/views/gaokao/GaokaoGuidePage.vue'), '高考所在省份'], ['院校库', '/gaokao/catalog', () => import('../../src/views/gaokao/GaokaoCatalogPage.vue'), '考生省份'], ['院校对比', '/gaokao/compare', () => import('../../src/views/gaokao/GaokaoComparePage.vue'), '考生省份'],
  ] as const
  it.each(PAGES)('%s：没有投档的旧科类不出现；那个省一条投档都没有时照旧全列', async (_, path, load, province) => {
    serve([[/options/, () => options], [/catalog/, () => ({ items: [], total: 0, page: 1, page_size: 20 })], [/volunteers/, () => []], [/bands/, () => ({ years: [] })]])
    await open(path, path === '/gaokao/compare' ? 'gaokao-compare' : 'page', path, load)
    expect(await choices('科类')).toEqual(['历史类', '物理类'])
    await choose(province, '河南')
    expect(await choices('科类')).toEqual(['历史类', '物理类'])
  })
  it('分数换算要用到旧年份的一分一段表，科类照旧全列', async () => {
    serve([[/options/, () => options], [/bands/, () => ({ years: [] })]])
    await open('/gaokao/convert', 'gaokao-convert', '/gaokao/convert', () => import('../../src/views/gaokao/GaokaoConvertPage.vue'))
    expect(await choices('科类')).toEqual(['历史类', '文科', '物理类', '理科'])
  })
})

describe('院校详情', () => {
  const options = { provinces: ['广东'], province_tracks: { 广东: ['物理类'] } }
  const school = detail({ 1000000001: { 广东: ['物理类'] } })
  const load = () => import('../../src/views/gaokao/GaokaoSchoolPage.vue')
  it('详情还没回来就走了：不改别的页面的标题', async () => {
    let go!: () => void
    const gate = new Promise<void>((r) => { go = r })
    serve([[/options/, () => options], [/schools\/\d/, async (url) => { await gate; return school(url) }]])
    const router = await open('/gaokao/school/1000000001?province=广东&track=物理类', 'gaokao-school', '/gaokao/school/:code', load)
    await router.push('/gaokao/catalog'); document.title = '院校总表 · 方桌'
    go(); await settle()
    expect(document.title).toBe('院校总表 · 方桌')
  })
  it('问方糖：校名带省名时，也不会被当成考生所在的省', async () => {
    serve([[/options/, () => options], [/schools\/\d/, school]])
    await open('/gaokao/school/1000000001?province=广东&track=物理类', 'gaokao-school', '/gaokao/school/:code', load)
    const ui = (await import('../../src/stores/ui')).useUiStore()
    button('问方糖').click()
    expect(ui.draft).toBe('我是广东2026年物理类考生，想报考甲大学，介绍一下它在本省的投档情况和报考风险。')
  })
})

it('查询结果换冲、稳、保：新的一档里没有的类型和地区松开，两档都有的留着', async () => {
  serve([[/volunteers/, () => []]])
  const school = (n: number, tier: string, category: string, school_province: string) => ({ tier, school_code: String(n), university_name: `${n}号大学`, school_province, category, group_tiers: { 冲: 0, 稳: 0, 保: 0 }, major_count: 0, historical_years: [], reason: '', majors: [], comparison_rank: 1000 * n })
  await open('/gaokao/result', 'gaokao-result', '/gaokao/result', () => import('../../src/views/gaokao/GaokaoResultPage.vue'))
  const reports = (await import('../../src/stores/featureResults')).useFeatureResults()
  reports.gaokao = { profile: { candidate_province: '四川', track: '物理类', batch: '本科', rank: 10000, reference_year: 2026, candidate_year: 2027 }, sources: [], warnings: [], disclaimer: '', rule_note: '', summary: { tier_counts: { 冲: 2, 稳: 2, 保: 0 } }, school_recommendations: [school(1, '稳', '师范', '四川'), school(2, '稳', '综合', '四川'), school(3, '冲', '综合', '四川'), school(4, '冲', '理工', '四川')] } as never
  await settle(3)
  const tier = async (name: string) => { all('[aria-label="冲稳保档位"] [role=radio]').find((b) => b.textContent!.startsWith(name))!.click(); await settle(25) }
  const names = () => all('.school .title strong').map((s) => s.textContent)
  await choose('院校类型', '师范'); await choose('所在地', '四川')
  expect(names()).toEqual(['1号大学'])
  await tier('冲')
  expect([picked('院校类型'), picked('所在地'), names()]).toEqual(['全部类型', '四川', ['3号大学', '4号大学']])
  await choose('院校类型', '综合'); await tier('稳')
  expect([picked('院校类型'), names()]).toEqual(['综合', ['2号大学']])
})

it('分数换算：位次超出一分一段表，说清楚填到多少，输入框回到原来的数', async () => {
  serve([[/options/, () => ({ provinces: ['四川'], province_tracks: { 四川: ['物理类'] }, province_score_band_years: { 四川: [2026] } })], [/bands/, () => ({ province: '四川', track: '物理类', years: [{ year: 2026, track: '物理类', bands: [[700, 10, 10], [600, 100, 5000], [500, 200, 90000]], cutoffs: [] }] })]])
  await open('/gaokao/convert', 'gaokao-convert', '/gaokao/convert', () => import('../../src/views/gaokao/GaokaoConvertPage.vue'))
  const [score, rank] = all<HTMLInputElement>('.pair input'), fill = async (v: string) => { rank!.value = v; rank!.dispatchEvent(new Event('change')); await settle(2); return [score!.value, rank!.value] }
  const before = [score!.value, rank!.value]
  expect([await fill('250000'), await toasts()]).toEqual([before, ['2026 年的一分一段表只到第 90,000 名，填小一点的位次']])
  expect(await fill('90000')).toEqual(['500', '90000'])
})

it('书房：志愿表没取到时不说「还是空的」，能再取一次', async () => {
  let down = true
  serve([[/volunteers/, () => (down ? reply(null, 503, '忙不过来') : lists())], [/conversations/, () => []]])
  await open('/study?tab=gaokao', 'study', '/study', () => import('../../src/views/study/StudyHub.vue'))
  expect([$('.intro')!.textContent, $('.intro')!.textContent]).toEqual([expect.stringContaining('没有取到'), expect.not.stringContaining('还是空的')])
  down = false
  button('再取一次').click(); await settle()
  expect([$('.intro')!.textContent, button('再取一次')]).toEqual([expect.stringContaining('已收录 1 个志愿'), undefined])
})

it('导出志愿表：登录失效就转成登录过期，别的原因照服务端说的讲', async () => {
  let answer = reply(null, 401, '登录已失效')
  serve([[/export/, () => answer]])
  setActivePinia(createPinia())
  const auth = (await import('../../src/stores/auth')).useAuthStore(), { downloadVolunteer } = await import('../../src/api/gaokao')
  answer = reply(null, 404, '志愿表不存在')
  await expect(downloadVolunteer(1, '表')).rejects.toMatchObject({ status: 404, message: '志愿表不存在' })
  expect(auth.expired).toBe(false)
  answer = new Response('<html>', { status: 502 })
  await expect(downloadVolunteer(1, '表')).rejects.toMatchObject({ message: '导出失败，请稍后重试' })
  answer = reply(null, 401, '登录已失效')
  await expect(downloadVolunteer(1, '表')).rejects.toMatchObject({ status: 401 })
  expect([auth.expired, auth.isLoggedIn]).toEqual([true, false])
})

it('志愿表用键盘也能展开一行，改备注和是否服从调剂', async () => {
  serve([[/volunteers/, lists]])
  await open('/panel', 'panel', '/panel', () => import('../../src/components/gaokao/VolunteerPanel.vue'))
  await (await import('../../src/stores/volunteer')).useVolunteerStore().load(); await settle(5)
  const head = $('.info [role=button]')!, press = async (key: string) => { head.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); await settle(2); return [$('.info [role=button]')!.getAttribute('aria-expanded'), !!$('.edit')] }
  expect([head.tabIndex, head.getAttribute('aria-expanded')]).toEqual([0, 'false'])
  expect(await press('Enter')).toEqual(['true', true])
  expect(await press(' ')).toEqual(['false', false])
})
