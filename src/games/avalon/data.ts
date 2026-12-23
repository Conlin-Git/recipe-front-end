/** 阿瓦隆的身份与人数表。纯数据，引擎、AI、界面共用。 */
export type Camp = 'good' | 'evil'
export type Role = 'merlin' | 'percival' | 'loyal' | 'assassin' | 'morgana' | 'mordred' | 'oberon' | 'minion'

export interface RoleInfo {
  name: string
  camp: Camp
  /** 写给拿到这张牌的人看，翻开身份卡时显示 */
  skill: string
  /** 写给所有人看，列在「这一局的身份」里 */
  about: string
  /** 牌面主色 */
  tone: string
}
export const ROLES: Record<Role, RoleInfo> = {
  merlin: { name: '梅林', camp: 'good', skill: '开局就知道谁是坏人，但看不到莫德雷德。别太准：好人完成三次任务后，被刺客认出来就输了。', about: '知道谁是坏人，但看不到莫德雷德。好人完成三次任务后，被刺客认出来就输了。', tone: '#2f6fd0' },
  percival: { name: '派西维尔', camp: 'good', skill: '开局看到两个人，一个是梅林，一个是莫甘娜，但分不清谁是谁。想办法保护真的那个。', about: '看到梅林和莫甘娜两个人，分不清谁是谁。', tone: '#1f8a8c' },
  loyal: { name: '忠臣', camp: 'good', skill: '没有额外信息。看队伍、看投票、看任务结果，把坏人找出来。', about: '没有额外信息，靠队伍、投票和任务结果推理。', tone: '#4a74a8' },
  assassin: { name: '刺客', camp: 'evil', skill: '认识其他坏人（奥伯伦除外）。好人完成三次任务后，由你指认梅林，认对就反败为胜。', about: '好人完成三次任务后，由他指认谁是梅林。', tone: '#b3263a' },
  morgana: { name: '莫甘娜', camp: 'evil', skill: '认识其他坏人（奥伯伦除外）。在派西维尔眼里，你和梅林一模一样。', about: '在派西维尔眼里，她和梅林一模一样。', tone: '#8b2f8f' },
  mordred: { name: '莫德雷德', camp: 'evil', skill: '认识其他坏人（奥伯伦除外）。梅林看不到你，你最适合混进队伍。', about: '梅林看不到他。', tone: '#7a1f2b' },
  oberon: { name: '奥伯伦', camp: 'evil', skill: '你不认识同伙，同伙也不认识你，梅林却看得到你。靠自己捣乱。', about: '和其他坏人互不认识，但梅林看得到他。', tone: '#5d7030' },
  minion: { name: '爪牙', camp: 'evil', skill: '认识其他坏人（奥伯伦除外）。混进队伍，挑合适的时候让任务失败。', about: '没有特别能力，认识除奥伯伦外的其他坏人。', tone: '#a0522d' },
}
export const ROLE_ORDER = Object.keys(ROLES) as Role[]
export const campOf = (role: Role): Camp => ROLES[role].camp
export const CAMP_NAME: Record<Camp, string> = { good: '好人', evil: '坏人' }

export const ROUNDS = 5
/** 先拿到这么多次成功或失败就分出胜负 */
export const GOAL = 3
/** 同一轮连续否决这么多次，坏人直接获胜 */
export const MAX_REJECTS = 5

const EVIL: Record<number, number> = { 5: 2, 6: 2, 7: 3, 8: 3, 9: 3, 10: 4 }
export const evilOf = (players: number) => EVIL[players] ?? 2
const SIZES: Record<number, number[]> = { 5: [2, 3, 2, 3, 3], 6: [2, 3, 4, 3, 4], 7: [2, 3, 3, 4, 4], 8: [3, 4, 4, 5, 5], 9: [3, 4, 4, 5, 5], 10: [3, 4, 4, 5, 5] }
/** 第 round 轮（从 0 数）要派几个人 */
export const sizeOf = (players: number, round: number) => (SIZES[players] ?? SIZES[5]!)[round] ?? 0
/** 几张失败才算任务失败：7 人及以上的第 4 轮要 2 张 */
export const needOf = (players: number, round: number) => (players >= 7 && round === 3 ? 2 : 1)

/** auto：按人数的默认配置决定 */
export type Choice = 'auto' | 'on' | 'off'
export interface CastOptions { percival: Choice; mordred: Choice; oberon: Choice }
export interface Cast { good: Role[]; evil: Role[]; /** 坏人名额不够、没能加入的身份 */ cut: Role[] }

/** 这一局实际用哪些身份。坏人名额不够时按 刺客、莫甘娜、莫德雷德、奥伯伦 的顺序取，有空位用爪牙补 */
export function castOf(players: number, options: CastOptions): Cast {
  const spots = evilOf(players), pick = (choice: Choice, auto: boolean) => (choice === 'auto' ? auto : choice === 'on')
  const pair = pick(options.percival, true)
  const wanted: Role[] = []
  if (pair) wanted.push('morgana')
  if (pick(options.mordred, players === 10)) wanted.push('mordred')
  if (pick(options.oberon, players === 7 || players === 10)) wanted.push('oberon')
  const fill = (list: Role[], size: number, role: Role): Role[] => [...list, ...Array.from({ length: size - list.length }, () => role)]
  return {
    good: fill(pair ? ['merlin', 'percival'] : ['merlin'], players - spots, 'loyal'),
    evil: fill(['assassin', ...wanted.slice(0, spots - 1)], spots, 'minion'),
    cut: wanted.slice(spots - 1),
  }
}
