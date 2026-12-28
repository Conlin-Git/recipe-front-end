/**
 * 人在不在桌上：暂时离开、切到后台都告诉同桌一声；轮到我又没回来，等满一分钟先请 AI 替打，回来马上收回。
 *
 * 客户端会主动请求托管，权威房间的服务端也独立计时，以免后台页面的定时器被冻结。真断了线就不归这里管，
 * 那是 session.ts 的 watchOffline。旧后端不认识「暂时离开」，就只留着座位、照样会请 AI。
 */
import { effectScope, shallowReactive, watch, type EffectScope } from 'vue'
import type { AwayWhy } from './away'
import type { RoomConnection } from './connection'
import type { OnlineSession } from './session'

/** 轮到我以后等这么久 */
export const COVER_MS = 60_000
/** AI 替打这么久还没回来，先问一声；再过这么久没应，就当真的离开了 */
export const ASK_MS = 10 * 60_000
export const GIVE_UP_MS = 60_000
/** 电脑上切一下标签页很平常，过几秒还没回来才算切出去；手机切走以后页面马上就停，只能当场说 */
const BLUR_MS = 8000

export class Presence {
  /** why：自己点了暂时离开，null 是在桌上。due：到这个时刻还没回来就请 AI（本机时间，0 是没在倒计时）。asking：正在问还回不回来 */
  readonly state = shallowReactive({ why: null as AwayWhy | null, hidden: false, covered: false, due: 0, asking: false })
  /** 问了也没人应：由保管处来收桌 */
  onGiveUp: () => void = () => {}
  private readonly conn: RoomConnection
  private readonly session: OnlineSession | null
  private readonly offs: Array<() => void>
  private readonly scope: EffectScope
  private told: string | null = null
  /** 我请过 AI 了；seen：房间里已经看到它生效，之后再变回去就是别人收回的，或者开了新的一局 */
  private asked = false
  private seen = false
  /** 上一次看到的托管开关 */
  private auto: boolean | null = null
  private blur: ReturnType<typeof setTimeout> | undefined
  private cover: ReturnType<typeof setTimeout> | undefined
  private patience: ReturnType<typeof setTimeout> | undefined

  constructor(conn: RoomConnection, session: OnlineSession | null) {
    this.conn = conn
    this.session = session
    this.offs = [
      conn.on('welcome', () => {
        this.told = null
        // 重连时服务端会把座位还给本人：人还没回来就接着请 AI。先说这个再报离开，中间那条房间消息才不会被当成「已经收回」
        if (this.asked) { this.seen = false; if (this.absent) this.autopilot(true); else this.uncover() }
        this.report()
      }),
      conn.on('room', () => {
        // 两边都数一分钟，服务端先到：AI 是它请的，也当成已经接手，十分钟后照样要问一声。离开前自己开着的不算
        const auto = !!this.mine?.autopilot
        if (auto && this.auto === false && this.absent && !this.asked) {
          clearTimeout(this.cover)
          this.cover = undefined
          this.state.due = 0
          this.asked = this.seen = this.state.covered = true
          this.wait()
        }
        this.auto = auto
        if (this.asked && this.mine?.autopilot) this.seen = true; else if (this.asked && this.seen) this.uncover()
        this.report()
        this.arm()
      }),
    ]
    this.scope = effectScope(true)
    this.scope.run(() => watch(() => !!session?.isMyTurn && !session.result, () => this.arm(), { flush: 'sync' }))
    document.addEventListener('visibilitychange', this.onVisible)
    if (document.hidden) this.onVisible()
  }
  /** 不在桌上：点了暂时离开，或者页面切到后台有一阵了 */
  get absent() { return this.state.why !== null || this.state.hidden }
  private get mine() { const info = this.conn.room.info; return info?.seats.find((s) => s.id === this.conn.room.you) }
  /** 桌上还有别的真人在等：只剩 AI 时不催，想多久都行 */
  private get company() {
    const info = this.conn.room.info
    return !!info && (info.seats.some((s) => s.kind === 'human' && s.connected && s.id !== this.conn.room.you) || info.spectators.some((s) => s.id !== this.conn.room.you))
  }

  leave(why: AwayWhy) { this.state.why = why; this.report(); this.arm() }
  back() {
    this.state.why = null
    this.report()
    if (!this.state.hidden) this.settle()
  }
  /** 「再等我一会儿」 */
  stay() { this.state.asking = false; if (this.asked) this.wait() }

  private readonly onVisible = () => {
    clearTimeout(this.blur)
    if (document.hidden) {
      const gone = () => { this.state.hidden = true; this.report(); this.arm() }
      if (matchMedia('(pointer: coarse)').matches) gone(); else this.blur = setTimeout(gone, BLUR_MS)
    } else if (this.state.hidden) {
      this.state.hidden = false
      this.report()
      if (this.state.why === null) this.settle()
    }
  }
  /** 告诉同桌。只有对局中切到后台才说，等待室里切去发邀请链接不算 */
  private report() {
    if (!this.conn.features.has('away') || this.conn.status.phase !== 'open') return
    const { why, hidden } = this.state, now = hidden && this.conn.room.info?.status === 'playing' ? 'bg' : why
    if (now === this.told) return
    if (this.conn.send(now === null ? { t: 'away', on: false } : { t: 'away', on: true, why: now })) this.told = now
  }
  /** 该不该倒计时：人不在、轮到我、有人在等、还没请过 AI */
  private arm() {
    // AI 替得上的游戏才请：方块的 AI 只会认输，打字的字在界面里
    const wanted = this.absent && !this.asked && !!this.session?.replaceable && this.session.isMyTurn && !this.session.result && !this.mine?.autopilot && this.company
    if (!wanted) { clearTimeout(this.cover); this.cover = undefined; this.state.due = 0; return }
    if (this.cover) return
    this.state.due = Date.now() + COVER_MS
    this.cover = setTimeout(() => {
      this.cover = undefined
      this.state.due = 0
      if (!this.autopilot(true)) return // 正好断着线：重连后的 room 消息会再来一遍
      this.asked = this.state.covered = true
      this.seen = false
      this.wait()
    }, COVER_MS)
  }
  private autopilot(on: boolean) {
    const seat = this.conn.mySeat
    return seat !== null && this.conn.send({ t: 'seat', op: 'autopilot', seat, on })
  }
  private wait() {
    clearTimeout(this.patience)
    this.patience = setTimeout(() => {
      // 只是切到后台的不替他做主：回来就能看到，网页关了也会按掉线处理
      if (this.state.why === null) return
      this.state.asking = true
      this.patience = setTimeout(() => this.onGiveUp(), GIVE_UP_MS)
    }, ASK_MS)
  }
  private uncover() { clearTimeout(this.patience); this.asked = this.seen = this.state.covered = this.state.asking = false }
  /** 人回来了：AI 替着的收回来 */
  private settle() {
    if (this.asked) this.autopilot(false)
    this.uncover()
    this.arm()
  }
  dispose() {
    this.offs.forEach((off) => off())
    this.scope.stop()
    document.removeEventListener('visibilitychange', this.onVisible)
    clearTimeout(this.blur); clearTimeout(this.cover); clearTimeout(this.patience)
  }
}
