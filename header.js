// The TOP BAR (pages.py head): the theme — auto (the system's) → light → dark, kept in this browser ("gst-theme"; the
// page's inline script sets it before it paints); the reading line under the bar; the chapters' menu on a phone
// (closed by Esc, or a click elsewhere). A canvas's own Read mode is opened in the page's theme (its link's theme=).
const root = document.documentElement
const KEY = 'gst-theme', ORDER = ['auto', 'light', 'dark']
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
const ICON = {
  auto: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>'),
  light: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>'),
  dark: svg('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>'),
}, SAY = { auto: 'Theme: as the system', light: 'Theme: light', dark: 'Theme: dark' }
const stored = () => { try { const t = localStorage.getItem(KEY); return ORDER.includes(t) ? t : 'auto' } catch (_) { return 'auto' } }
const dark = () => root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches)

function apply(t) {
  if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t
  try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t) } catch (_) {}
  const b = document.querySelector('header.top .theme')
  if (b) { b.querySelector('span').innerHTML = ICON[t]; b.setAttribute('aria-label', `${SAY[t]} — change`); b.title = SAY[t] }
  for (const a of document.querySelectorAll('a.read')) a.href = a.href.replace(/theme=(light|dark)/, `theme=${dark() ? 'dark' : 'light'}`)
}
apply(stored())
document.querySelector('header.top .theme')?.addEventListener('click', () => apply(ORDER[(ORDER.indexOf(stored()) + 1) % ORDER.length]))
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => apply(stored()))

// how far into the page: the line under the bar
const bar = document.querySelector('header.top .progress i')
let raf = 0
const progress = () => {
  raf = 0
  const max = document.documentElement.scrollHeight - innerHeight
  if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0})`
}
addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(progress) }, { passive: true })
addEventListener('resize', progress); progress()

// the chapters' menu (a phone): Esc or a click elsewhere closes it
const menu = document.querySelector('header.top details.menu')
if (menu) {
  document.addEventListener('click', e => { if (menu.open && !menu.contains(e.target)) menu.open = false })
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary')?.focus() } })
}
