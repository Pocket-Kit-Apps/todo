export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return
  if (!('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    const base = import.meta.env.BASE_URL
    const hadController = navigator.serviceWorker.controller !== null
    if (hadController) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload()
      })
    }
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
      // The list still works online when the worker cannot be installed.
    })
  })
}
