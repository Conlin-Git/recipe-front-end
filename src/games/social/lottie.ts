/** Lottie 播放器：第一次用到时才下载，WASM 放在自己的站点上，不走默认的外部 CDN。 */
import wasmUrl from '@lottiefiles/dotlottie-web/dotlottie-player.wasm?url'

type Player = typeof import('@lottiefiles/dotlottie-web').DotLottie
let loading: Promise<Player> | null = null
export function loadPlayer(): Promise<Player> {
  loading ??= import('@lottiefiles/dotlottie-web').then(({ DotLottie }) => { DotLottie.setWasmUrl(wasmUrl); return DotLottie })
  // 失败了下次还能再试
  loading.catch(() => { loading = null })
  return loading
}
