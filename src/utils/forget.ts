/** 注销账号后，把这台设备上属于这个人的东西清掉；深浅色、音效、季节这些设备上的偏好留着。 */
const KEEP = new Set(['afu_theme', 'afu_sound', 'fz_season', 'fz_lively'])

export function forgetEverything() {
  for (const store of ['localStorage', 'sessionStorage'] as const) {
    try {
      const box = window[store]
      for (const key of Object.keys(box)) if (/^(afu|fz)[_-]/.test(key) && !KEEP.has(key)) box.removeItem(key)
    } catch { /* 读不了本机存储时，本来也没有存下东西 */ }
  }
}
