import { shallowRef } from 'vue'

/** 别处要用麦克风（录语音便条）时先让房间语音闭上，返回的函数负责恢复 */
export const lendMic = shallowRef<(() => () => void) | null>(null)
