/** 上传前在浏览器里压照片：最长边 1200px、250KB 以内。省流量，也不让服务器的小硬盘被原图塞满。 */
export const MAX_SIDE = 1200
export const MAX_BYTES = 250 * 1024

/** 缩到最长边不超过 side，不放大 */
export function fitSize(w: number, h: number, side = MAX_SIDE) {
  const k = Math.min(1, side / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }
}
const encode = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

export async function compressPhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap
  // 手机竖拍的方向信息在解码时就转正
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { throw new Error('这张图片打不开，换一张 jpg、png 或 webp 试试') }
  try {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d')
    if (!c) throw new Error('浏览器内存不足，换小一点的图片试试')
    let best: Blob | null = null
    for (const [side, quality] of [[MAX_SIDE, 0.82], [MAX_SIDE, 0.7], [MAX_SIDE, 0.55], [900, 0.6], [640, 0.6]] as const) {
      const { width, height } = fitSize(bitmap.width, bitmap.height, side)
      canvas.width = width; canvas.height = height
      // 透明底铺白，和服务端一致
      c.fillStyle = '#fff'; c.fillRect(0, 0, width, height)
      c.drawImage(bitmap, 0, 0, width, height)
      best = await encode(canvas, 'image/webp', quality)
      // Safari 不会编码 WebP，会悄悄给出很大的 PNG：改用 JPEG，服务端再转
      if (best?.type !== 'image/webp') best = await encode(canvas, 'image/jpeg', quality)
      if (best && best.size <= MAX_BYTES) break
    }
    if (!best) throw new Error('图片处理失败，请重试')
    return best
  } finally { bitmap.close() }
}
