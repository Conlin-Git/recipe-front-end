import { describe, expect, it } from 'vitest'
import type { Band, SchoolRow, VolunteerItem } from '../../src/api/gaokao'
import { checkup, rankAt, scoreAt, tierRange, toVolunteer } from '../../src/utils/gaokao'

const bands: Band[] = [[690, 12, 12], [689, 5, 17], [688, 8, 25], [686, 10, 35]]

describe('一分一段换算', () => {
  it('分数 → 位次区间', () => {
    expect(rankAt(bands, 700)).toEqual({ start: 1, end: 12 })
    expect(rankAt(bands, 689)).toEqual({ start: 13, end: 17 })
    expect(rankAt(bands, 687)).toEqual({ start: 25, end: 25 }) // 空档分：无人得此分
    expect(rankAt(bands, 100)).toBeNull()
    expect(rankAt([], 600)).toBeNull()
  })
  it('位次 → 分数，往返一致', () => {
    for (const [score, , rank] of bands) expect(scoreAt(bands, rank)).toBe(score)
    expect(scoreAt(bands, 13)).toBe(689)
    expect(scoreAt(bands, 9999)).toBeNull()
  })
})

describe('冲稳保区间', () => {
  it('位次越靠后容差越窄', () => {
    expect(tierRange(38000)).toEqual({ from: 31920, steady: 43320, safe: 60800 })
    expect(tierRange(800).from / 800).toBeLessThan(tierRange(80000).from / 80000)
  })
})

const item = (name: string, tier: VolunteerItem['tier'], rank: number, adjust = true): VolunteerItem => ({
  id: name, university_name: name, tier, min_rank: rank, adjust, group_code: '', group_name: '', major_name: '', tags: [], flags: [], note: '',
})

describe('志愿表体检（与服务端规则一致）', () => {
  it('梯度合理时满分', () => {
    const good = [item('甲', '冲', 36000), item('乙', '稳', 39000), item('丙', '稳', 41000), item('丁', '保', 46000), item('戊', '保', 50000)]
    expect(checkup({ rank: 38000 }, good)).toMatchObject({ score: 100, issues: [] })
  })
  it('指出无保底、倒挂与拒绝调剂', () => {
    const titles = checkup({ rank: 38000 }, [item('乙', '冲', 37000), item('甲', '冲', 33000, false)]).issues.map((i) => i.title).join()
    expect(titles).toMatch(/保底.*倒挂.*不服从调剂/)
  })
})

it('加入志愿表时默认取最贴近的专业组，id 稳定', () => {
  const school = { school_code: '4151010610', university_name: '四川大学', tier: '稳', is_985: true, is_211: true, is_double_first: true, ownership: '公办',
    match_group: { tier: '稳', group_code: '101', group_name: '专业组101', min_rank: 38500, flags: ['中外合作'] } } as unknown as SchoolRow
  const v = toVolunteer(school, undefined)
  expect(v).toMatchObject({ id: '4151010610|101|', tier: '稳', tags: ['985', '211'], flags: ['中外合作'], adjust: true })
  expect(toVolunteer(school, school.match_group).id).toBe(v.id)
})
