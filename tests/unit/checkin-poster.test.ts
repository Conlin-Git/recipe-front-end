/** 打卡照片尺寸换算与战绩海报内容。 */
import { describe, expect, it } from 'vitest'
import type { FriendBoard, FriendStats } from '../../src/api/rooms'
import { posterFacts } from '../../src/utils/gamePoster'
import { fitSize } from '../../src/utils/photo'

const person = (id: number, extra: Partial<FriendStats>): FriendStats => ({ user_id: id, name: `P${id}`, avatar: null, plays: 1, wins: 0, rate: 0, mvp: 0, streak: 0, kinds: 1, night: 0, games: [], title: null, ...extra })

describe('照片缩放', () => {
  it('最长边不超过上限、保持比例、不放大、至少 1 像素', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1200, height: 900 })
    expect(fitSize(3000, 4000)).toEqual({ width: 900, height: 1200 })
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 })
    expect(fitSize(12000, 3)).toEqual({ width: 1200, height: 1 })
  })
})
describe('战绩海报内容', () => {
  it('冠军、连胜、MVP、胜率各归各人，最高分取前六', () => {
    const board: FriendBoard = { period: 'month', label: '2026 年 12 月', players: [person(1, { wins: 9, plays: 20, rate: 45, streak: 2 }), person(2, { wins: 5, plays: 6, rate: 83, streak: 5, mvp: 1 }), person(3, { plays: 30 })], records: Array.from({ length: 9 }, (_, i) => ({ game: `g${i}`, score: i * 10, user_id: 1, name: 'P1', avatar: null })) }
    const f = posterFacts(board)
    expect(f.champion!.user_id).toBe(1)
    expect(f.tiles.map((t) => [t.value, t.who])).toEqual([['3', '最多一位打了 30 局'], ['5', 'P2'], ['1', 'P2'], ['83', 'P2']])
    expect(f.records.map((r) => r.score)).toEqual([80, 70, 60, 50, 40, 30])
  })
  it('一局都没有时也能画', () => {
    const f = posterFacts({ period: 'all', label: '全部时间', players: [], records: [] })
    expect([f.champion, f.ranking.length, f.tiles[1]!.who, f.tiles[3]!.value]).toEqual([null, 0, '虚位以待', '0'])
  })
})
