// 仅作为访客加入网页房主的五子棋桌。凭证只保存在当前连接的闭包内。
export function joinRoom(wx, origin, code, update, finish) {
  let socket, heartbeat, deadline, you, round, pending, serial = 0, ended = false
  const base = origin + '/api/v1/rooms/' + code
  function stop(reason) {
    if (ended) return
    ended = true
    clearInterval(heartbeat)
    clearTimeout(deadline)
    if (socket) {
      if (you) socket.send({ data: JSON.stringify({ t: 'leave' }) })
      socket.close({})
    }
    finish(reason)
  }
  function request(path, data, done) {
    wx.request({
      url: base + path, method: data ? 'POST' : 'GET', data, timeout: 10000,
      success(res) {
        if (ended) return
        if (res.statusCode !== 200 || res.data?.code !== 0 || !res.data.data) {
          return stop('进房失败，请核对房间码')
        }
        done(res.data.data)
      },
      fail: () => stop('房间服务不可用，请检查网络与域名'),
    })
  }
  function send(message) {
    if (!ended) socket.send({ data: JSON.stringify(message), fail: () => stop('发送失败，请重新加入') })
  }
  function receive({ data }) {
    if (ended) return
    let msg
    try { msg = JSON.parse(data) } catch { return stop('房间消息异常') }
    if (!msg) return
    if (msg.t === 'probe') send({ t: 'ping' })
    if (['closed', 'replaced', 'kicked', 'error', 'host'].includes(msg.t)) {
      return stop(msg.t === 'host' ? '请保持网页房主在线' : '连接已结束，请重新加入')
    }
    if (msg.t === 'welcome' || msg.t === 'room') {
      if (msg.t === 'welcome') {
        you = msg.you
        clearTimeout(deadline)
      }
      const room = msg.room
      const seat = room?.seats?.find(s => s.id === you)
      if (!you || room?.kind !== 'gomoku' || room.host === you || !seat) {
        return stop('请让网页房主开好空位再加入')
      }
      if (room.round !== round || room.status === 'waiting') {
        pending = null
        update({ state: null, busy: false })
      }
      round = room.round
      update({ seat: seat.seat, status: room.status })
    }
    if (msg.t === 'reject' && pending && msg.cid === pending) {
      pending = null
      update({ busy: false, notice: '这步未生效，请重新落子' })
    }
    if ((msg.t === 'state' && msg.round === round) || msg.t === 'welcome') {
      const state = msg.view?.state
      if (!state) return
      if (!Array.isArray(state.board) || state.board.length !== 225 ||
          !Array.isArray(state.moves) || !Array.isArray(state.line)) return stop('棋局数据异常')
      if (msg.ack === pending) pending = null
      update({ state, busy: !!pending })
    }
  }
  function connect({ token }) {
    if (!token) return stop('未能加入房间')
    socket = wx.connectSocket({
      url: origin.replace(/^https:/, 'wss:') + '/api/v1/ws/rooms/' + code,
      complete() {},
    })
    socket.onError(() => stop('房间连接失败，请检查网络与域名'))
    socket.onClose(() => stop('房间已断开'))
    socket.onMessage(receive)
    deadline = setTimeout(() => stop('进房超时'), 12000)
    socket.onOpen(() => {
      if (ended) return
      send({ t: 'hello', token, features: ['probe'] })
      heartbeat = setInterval(() => send({ t: 'ping' }), 25000)
    })
  }
  request('', null, room => {
    if (room.kind !== 'gomoku' || room.hasPassword || room.status !== 'waiting' || room.seated >= room.capacity) {
      return stop('请选择有空位、无密码的五子棋新房')
    }
    request('/guest', { nickname: '方糖棋友' }, connect)
  })
  return {
    leave: () => stop(),
    place(seat, at) {
      if (ended || pending || !you) return
      pending = 'wx-' + Date.now() + '-' + (++serial)
      update({ busy: true })
      send({ t: 'action', seat, cid: pending, action: { type: 'place', at } })
    },
  }
}
