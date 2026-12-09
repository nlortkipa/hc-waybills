// The server address lives in the app (MainActivity, window.HCNative), not in these pages: saving it
// restarts the app on that address.
const hc = {
  server: () => window.HCNative?.getServer() || '',
  lastServer: () => window.HCNative?.getLastServer() || '',
  /** "192.168.1.20:8080/" → "http://192.168.1.20:8080"; https:// is kept when typed. */
  normalize(text) {
    const t = text.trim().replace(/\/+$/, '')
    if (!t) return ''
    return /^https?:\/\//i.test(t) ? t : 'http://' + t
  },
  /** Any answer from the address counts (the page can't read it: another origin). */
  async reachable(url) {
    if (!url) return false
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 6000)
    try {
      await fetch(url + '/', { mode: 'no-cors', cache: 'no-store', signal: ctl.signal })
      return true
    } catch {
      return false
    } finally {
      clearTimeout(timer)
    }
  },
  save: (url) => window.HCNative?.setServer(url),
  reset: () => window.HCNative?.resetServer(),
  open: () => location.replace(hc.server() + '/'),
}
