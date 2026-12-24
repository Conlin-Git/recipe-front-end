/** 手机歪没歪：抽屉里的东西滚、箔光流转共用一份方向权限。iPhone 要在点按里申请，这次打开页面期间只问一次，不同意就不再提。 */
let state: 'ask' | 'granted' | 'denied' = 'ask'
type Asker = (() => Promise<string>) | undefined
const asker = (): Asker => (typeof DeviceOrientationEvent === 'undefined' ? undefined : (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission)
/** 要先问才有数据，而且还没问过 */
export const mustAsk = () => !!asker() && state === 'ask'
export async function askTilt(): Promise<boolean> {
  try { state = (await asker()!.call(DeviceOrientationEvent)) === 'granted' ? 'granted' : 'denied' } catch { state = 'denied' }
  return state === 'granted'
}
/** 现在挂监听收得到数据：安卓直接就有，iPhone 要同意过 */
export const canSense = () => typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(pointer: coarse)').matches && (!asker() || state === 'granted')
