import type { Band, GroupLine, SchoolRow, SchoolTagsInfo, Tier, VolunteerItem, VolunteerProfile } from '../api/gaokao'

export const fmt = (n?: number | null) => (typeof n === 'number' ? n.toLocaleString('zh-CN') : '—')

export function tagsOf(s: SchoolTagsInfo): string[] {
  const tags: string[] = []
  if (s.is_985) tags.push('985')
  if (s.is_211) tags.push('211')
  if (s.is_double_first && !s.is_211) tags.push('双一流')
  if (s.ownership && s.ownership !== '公办') tags.push(s.ownership)
  return tags
}

/** 与服务端 app/gaokao/tiers.py 同一张表：用于输入位次时即时画出区间。 */
const BANDS: Array<[limit: number, rush: number, steady: number, safe: number]> = [
  [1_000, 0.45, 1.35, 3.0], [5_000, 0.3, 1.25, 2.2], [20_000, 0.22, 1.18, 1.8], [60_000, 0.16, 1.14, 1.6], [Infinity, 0.12, 1.1, 1.45],
]
export function tierRange(rank: number) {
  const [, rush, steady, safe] = BANDS.find(([limit]) => rank <= limit)!
  return { from: Math.round(rank * (1 - rush)), steady: Math.round(rank * steady), safe: Math.round(rank * safe) }
}

/** 一分一段表按分数从高到低排列。分数落在空档时取更低一档，等价于「该分及以上」的累计人数。 */
export function rankAt(bands: Band[], score: number): { start: number; end: number } | null {
  if (!bands.length) return null
  const top = bands[0]!
  if (score >= top[0]) return { start: 1, end: top[2] }
  const index = bands.findIndex((b) => b[0] <= score)
  if (index < 0) return null
  const band = bands[index]!
  if (band[0] < score) return { start: bands[index - 1]![2], end: bands[index - 1]![2] }
  return { start: (bands[index - 1]?.[2] ?? 0) + 1, end: band[2] }
}
export function scoreAt(bands: Band[], rank: number): number | null {
  return bands.find((b) => b[2] >= rank)?.[0] ?? null
}

export function toVolunteer(school: SchoolRow, group: GroupLine | undefined): VolunteerItem {
  const g = group ?? school.match_group
  return {
    id: [school.school_code ?? school.university_name, g?.group_code ?? '', g?.major_name ?? ''].join('|').slice(0, 64),
    school_code: school.school_code ?? null,
    university_name: school.university_name,
    school_province: school.school_province ?? null,
    group_code: g?.group_code ?? '',
    group_name: g?.group_name ?? '',
    major_name: g?.major_name ?? '',
    tier: g?.tier ?? school.tier,
    min_score: g?.min_score ?? school.min_score ?? null,
    min_rank: g?.min_rank ?? null,
    plan_count: g?.plan_count ?? null,
    subject_requirements: g?.subject_requirements ?? null,
    tags: tagsOf(school),
    flags: g?.flags ?? [],
    adjust: true,
    note: '',
  }
}

export interface Checkup { score: number; counts: Record<'冲' | '稳' | '保', number>; issues: Array<{ level: 'high' | 'medium' | 'low'; title: string; detail: string }> }

/** 志愿表体检，规则与服务端 gaokao_workbench.checkup 一致；拖拽时本地即时重算。 */
export function checkup(profile: VolunteerProfile, items: VolunteerItem[]): Checkup {
  const count = (t: Tier) => items.filter((i) => i.tier === t).length
  const counts = { 冲: count('冲'), 稳: count('稳'), 保: count('保') }
  const issues: Checkup['issues'] = []
  const n = items.length
  if (!n) return { score: 0, counts, issues }
  const ranked = items.filter((i) => i.min_rank)
  if (!counts.保) issues.push({ level: 'high', title: '没有保底志愿', detail: '一旦前面全部落空会直接滑档，至少加入 2–3 个「保」。' })
  else if (counts.保 < Math.max(2, Math.round(n * 0.2))) issues.push({ level: 'medium', title: '保底偏少', detail: `目前只有 ${counts.保} 个保底，建议占到两成以上。` })
  if (counts.稳 < Math.max(1, Math.round(n * 0.3))) issues.push({ level: 'medium', title: '稳妥志愿偏少', detail: '「稳」是最可能被录取的区间，建议占三成以上。' })
  if (counts.冲 > n * 0.5) issues.push({ level: 'medium', title: '冲刺过多', detail: '超过一半是「冲」，容易整段落空。' })
  const inversions = ranked.slice(1).map((b, i) => [ranked[i]!, b] as const).filter(([a, b]) => a.min_rank! > b.min_rank! * 1.05)
  if (inversions[0]) {
    const [a, b] = inversions[0]
    issues.push({ level: inversions.length > 2 ? 'high' : 'medium', title: `有 ${inversions.length} 处顺序倒挂`, detail: `平行志愿按顺序检索：「${a.university_name}」门槛低于后面的「${b.university_name}」，后者将没有机会被检索。` })
  }
  const unreachable = items.filter((i) => i.tier === '不可达')
  if (unreachable.length) issues.push({ level: 'medium', title: '含有几乎不可能录取的志愿', detail: `${unreachable.slice(0, 3).map((i) => i.university_name).join('、')}明显高于当前位次，会白白占用名额。` })
  const refuse = items.filter((i) => !i.adjust)
  if (refuse.length) issues.push({ level: refuse.length < n / 2 ? 'medium' : 'high', title: `${refuse.length} 个志愿不服从调剂`, detail: '进档后所选专业满额会被退档，且本批次不再检索后面的志愿。' })
  const special = items.filter((i) => i.flags.length)
  if (special.length) issues.push({ level: 'low', title: `${special.length} 个特殊类型专业组`, detail: '中外合作学费较高，预科与专项计划需要相应资格，请核对招生章程。' })
  if (n > ranked.length) issues.push({ level: 'low', title: `${n - ranked.length} 个志愿缺少位次`, detail: '只有最低分、没有可比位次，档位判断不可靠。' })
  void profile
  const penalty = issues.reduce((sum, i) => sum + { high: 28, medium: 12, low: 4 }[i.level], 0)
  return { score: Math.max(5, 100 - penalty), counts, issues }
}
