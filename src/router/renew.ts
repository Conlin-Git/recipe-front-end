/** 去看一眼有没有新版；有就等新的离线缓存接管了再往下走 */
export async function renewWorker() {
  const registration = await navigator.serviceWorker?.getRegistration()
  if (!registration) return
  const taken = new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }))
  await registration.update()
  if (registration.installing || registration.waiting) await taken
}
