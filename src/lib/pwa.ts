export function isStandaloneApp() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
}

// iOS suspends web apps while hidden; refresh data on return, never replay writes.
export function onPwaResume(refresh: () => void) {
  if (!isStandaloneApp()) return () => {}
  let hidden = document.hidden
  const onVisibility = () => {
    if (document.hidden) { hidden = true; return }
    if (hidden) {
      hidden = false
      if (navigator.onLine) refresh()
    }
  }
  document.addEventListener('visibilitychange', onVisibility)
  return () => document.removeEventListener('visibilitychange', onVisibility)
}
