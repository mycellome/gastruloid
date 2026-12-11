// A chapter's steps drive its live canvas through @rx/embed's rxStory (rx-graphic embed API v1; rx-embed.js is a copy
// of rx-graphic-editor/embed/index.js, refreshed by build.sh): each step names a saved view of the canvas (data-view —
// its frame, the layers it hides, its text as notes); the step crossing the line on the screen is gone to.
//
// NAVIGATION is one outline (pages.py outline: every chapter, this one open with its steps) — a column on a wide
// screen, the step bar's sheet on a narrower one — and ONE sequence: ← → (j / k), the active step's own Back / Next
// (by name; at a chapter's ends, to the next or previous chapter, said so), the step bar's ‹ › go step by step and on
// across chapters (the last step → the next chapter's first; the first ← the previous
// one's last). Every step has an address (#s<k>): kept in the page's link as you read (no history entries), and a
// link to it opens the page there.
import { rxEmbed, rxStory } from './rx-embed.js'

const frame = document.querySelector('.stage iframe')
const steps = [...document.querySelectorAll('.step')]
const back = document.querySelector('.stage .back')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const phone = () => matchMedia('(max-width: 820px)').matches

// the live canvas, faded in over its still (the stage's <img class="still">, tools/stills.mjs) once it says its maps
// have their data — or, a canvas without the bridge / one that never says, after a while all the same
const canvas = frame ? rxEmbed(frame) : null
if (canvas) {
  const stage = frame.closest('.stage'), live = () => stage?.classList.add('live')
  canvas.ready.then(live, live)
  setTimeout(live, 25000)
  const loading = stage?.querySelector('.loading')
  canvas.ready.then(r => { if (loading) loading.textContent = r.partial ? 'some maps still loading' : '' }, () => loading?.remove())
    .then(() => { if (loading && !loading.textContent) loading.remove() })
}

if (frame && steps.length) {
  if (back) back.hidden = true
  const live = document.createElement('div'); live.className = 'sr'; live.setAttribute('aria-live', 'polite'); document.body.append(live)

  // the chapters, in order, from the outline: where the sequence goes on to
  const chapters = [...document.querySelectorAll('main .outline li.ch > a')].map(a => ({ href: a.getAttribute('href'), n: +a.dataset.steps || 0, here: a.hasAttribute('aria-current') }))
  const at = chapters.findIndex(c => c.here)
  const neighbour = d => chapters[at + d] || null
  const nameOf = el => el.querySelector('h2')?.textContent || ''

  const bar = document.querySelector('.stepbar'), sheet = document.querySelector('dialog.sheet')
  // the step the address asks for — read before the story starts (it marks its first step at once, address and all)
  const asked = (/^#s(\d+)$/.exec(location.hash) || [])[1]
  const story = rxStory(frame, steps, {
    canvas,
    line: phone() ? 0.78 : 0.5,
    onStep: (el, i) => {
      // the outline (the column and the sheet), the step bar, the page's address
      for (const a of document.querySelectorAll('.outline a[data-step]')) a.toggleAttribute('aria-current', +a.dataset.step === i)
      if (bar) { bar.querySelector('.at').textContent = `${i + 1} / ${steps.length}`; bar.querySelector('.nm').textContent = nameOf(el) }
      if (location.hash !== `#s${i}`) history.replaceState(history.state, '', `#s${i}`)
      live.textContent = `Step ${i + 1} of ${steps.length}: ${nameOf(el)}`
    },
    onLeave: () => { if (back) back.hidden = false },
    onBack: () => { if (back) back.hidden = true },
  })

  // to step i of this chapter (scrolled where the story reads it); past either end, on to the next / previous chapter
  const to = (i, { smooth = true } = {}) => {
    if (i >= steps.length) { const n = neighbour(1); if (n) location.href = n.href + (n.n ? '#s0' : ''); return }
    if (i < 0) { const p = neighbour(-1); if (p) location.href = p.href + (p.n ? `#s${p.n - 1}` : ''); return }
    const el = steps[i]
    el.scrollIntoView({ block: phone() ? 'start' : 'center', behavior: smooth && !reduced ? 'smooth' : 'auto' })
    story.go(i)
  }
  const step = d => to(story.current() + d)

  // keys (and, once used, no more tip about them), each step's own Back / Next, the step bar's ‹ ›
  const TIP = 'gst-keys-seen'
  const tipSeen = () => { try { localStorage.setItem(TIP, '1') } catch (_) {} document.documentElement.classList.add('keys-seen') }
  try { if (localStorage.getItem(TIP)) document.documentElement.classList.add('keys-seen') } catch (_) {}
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || sheet?.open || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return
    if (e.key === 'ArrowRight' || e.key === 'j') { e.preventDefault(); tipSeen(); step(1) }
    else if (e.key === 'ArrowLeft' || e.key === 'k') { e.preventDefault(); tipSeen(); step(-1) }
  })
  // (a step's Back / Next within the chapter are buttons; across chapters plain links, which the browser follows)
  for (const b of document.querySelectorAll('.step-nav button[data-go]')) {
    b.addEventListener('click', e => { e.stopPropagation(); to(+b.dataset.go) })
  }
  for (const a of document.querySelectorAll('.step-nav a')) a.addEventListener('click', e => e.stopPropagation())
  bar?.querySelector('.sb-prev')?.addEventListener('click', () => step(-1))
  bar?.querySelector('.sb-next')?.addEventListener('click', () => step(1))

  // the outline's step links: go there (the column and the sheet alike)
  for (const a of document.querySelectorAll('.outline a[data-step]')) {
    a.addEventListener('click', e => { e.preventDefault(); if (sheet?.open) sheet.close(); to(+a.dataset.step) })
  }
  // the sheet: the step bar's middle opens it; ✕, Esc, a tap outside it close it
  bar?.querySelector('.where')?.addEventListener('click', () => sheet?.showModal())
  sheet?.querySelector('.close')?.addEventListener('click', () => sheet.close())
  sheet?.addEventListener('click', e => { if (e.target === sheet) sheet.close() })

  // SCENES: a step may put a WEB PAGE on the stage in place of the canvas (data-scene="<name>": site/scenes/<name>.js,
  // mounted once into the stage's <div class="scene" data-scene>) — what a canvas cannot hold (a figure that computes
  // as you point at it). The canvas goes on to the step's view underneath, and the two share the page's VARIABLES: a
  // scene's setVar sets one on the canvas (the embed API's state), its onVar hears the canvas change one (a slider).
  const stage = frame.closest('.stage'), mounted = new Map(), varFns = new Set()
  let watching = null
  const watch = () => (watching ??= canvas.ready.then(() => canvas.state()).then(() => {
    canvas.on('state', ({ state } = {}) => {
      const p = new URLSearchParams(String(state || ''))
      for (const fn of varFns) fn(p)
    })
  }).catch(() => {}))
  const sceneApi = {
    setVar: (name, value) => canvas.ready.then(() => canvas.state(`v.${name}=${encodeURIComponent(value)}`)).catch(() => {}),
    onVar: (name, fn) => { watch(); const f = p => { if (p.has(`v.${name}`)) fn(p.get(`v.${name}`)) }; varFns.add(f); return () => varFns.delete(f) },
  }
  function showScene(name) {
    stage?.classList.toggle('on-scene', !!name)
    for (const sc of stage?.querySelectorAll('.scene') || []) {
      const on = sc.dataset.scene === name
      sc.hidden = !on
      if (on && !mounted.has(name)) mounted.set(name, import(`./scenes/${name}.js`).then(m => m.mount(sc, {
        setRadius: r => sceneApi.setVar('radius', r), onRadius: fn => sceneApi.onVar('radius', v => fn(+v)) })))
      if (on) mounted.get(name)?.then(s => s?.show?.())
    }
  }
  // the step being read decides: a scene, or the canvas
  const sceneOf = i => steps[i]?.dataset.scene || ''
  let shownScene = null
  const sync = () => { const s = sceneOf(story.current()); if (s !== shownScene) { shownScene = s; showScene(s) } }
  for (const el of steps) new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ['class'] })
  sync()

  steps.forEach((el, i) => el.addEventListener('keydown', e => { if (e.key === 'Enter') to(i) }))
  back?.addEventListener('click', () => story.back())

  // a link to a step (#s<k>): opened there — and a change of it later (the outline's links, a pasted address)
  const fromHash = smooth => { const m = /^#s(\d+)$/.exec(location.hash); if (m) to(Math.min(steps.length - 1, +m[1]), { smooth }) }
  if (asked != null) requestAnimationFrame(() => to(Math.min(steps.length - 1, +asked), { smooth: false }))
  addEventListener('hashchange', () => fromHash(true))

  // A CELL TYPE NAMED IN THE TEXT, shown on the map: hovering, focusing or tapping its name selects its cells on every
  // map of the canvas (the gene wall's "CellType" channel, set through the bridge's `state` — this page is the canvas's
  // own origin, which the drawing allows); leaving it clears them, a moment later so going from one name to the next
  // doesn't flash the whole map. A canvas without the bridge: the names stay plain.
  let shown = null, clear = 0
  const showType = name => {
    clearTimeout(clear)
    if (name === shown) return
    shown = name
    document.querySelectorAll('.sw').forEach(el => el.classList.toggle('lit', !!name && el.dataset.type === name))
    story.canvas.state(`c.CellType=${encodeURIComponent(name || '')}`).catch(() => {})
  }
  const hideType = () => { clearTimeout(clear); clear = setTimeout(() => showType(null), 250) }
  for (const el of document.querySelectorAll('.sw[data-type]')) {
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showType(el.dataset.type) })
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideType() })
    el.addEventListener('focus', () => showType(el.dataset.type))
    el.addEventListener('blur', hideType)
    // a tap (a phone): on, and off on a second tap — and it doesn't also count as a click on the step
    el.addEventListener('click', e => { e.stopPropagation(); if (e.pointerType !== 'mouse') showType(shown === el.dataset.type ? null : el.dataset.type) })
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); showType(shown === el.dataset.type ? null : el.dataset.type) } })
  }
  // the canvas moving to another view (a new step, the reader panning off): whatever was shown goes
  story.canvas.on('view', () => { if (shown) showType(null) })
  window.__story = story
}
