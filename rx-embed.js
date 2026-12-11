// @rx/embed — a page that embeds an rx-graphic canvas, driving it and listening to it (the rx-graphic embed API v1:
// docs/embed-api.md §4). One ES module, no dependencies, the messages of §3 wrapped:
//
//   const canvas = rxEmbed(iframe)                 // or rxEmbed(iframe, { timeout: 8000 })
//   await canvas.ready                             // → { partial, ms }   (rejects "no-bridge": an older canvas)
//   await canvas.views()                           // → [{ id, name, rect, portrait?, story?, notes?, transition? }]
//   await canvas.go("s2")                          // resolves when the camera has landed → { view, frame }
//   canvas.show(["g0"]); canvas.hide(["t1"])
//   canvas.mode("read", { story: "Vessels", theme: "light" })
//   canvas.chrome("minimal")                       // the canvas's own view bar: "full", "minimal" (− + Fit) or "none"
//   canvas.on("view", ({ view, by }) => …)         // "hello", "ready", "view", "mode", "state" → off()
//   canvas.link("s2")                              // the canvas's address with #v=s2
//   canvas.destroy()
//
// A canvas without the bridge (no hello within `timeout`, e.g. an app older than the kernel's embed.js): go, show,
// hide and mode change the frame's FRAGMENT instead (#v=, #show=, #hide=, #mode= — a Views plugin 1.48+ reads them);
// views, frame and state reject "no-bridge"; no events. `canvas.bridged` says which.
//
//   rxStory(iframe, steps, { line, on, onStep, onLeave, onBack, canvas }) → { canvas, go(i), current(), destroy() }
//   A story page's text beside a canvas: each step element names a view (data-v="s2"); the step crossing a line on the
//   screen (line: 0..1 of the viewport's height, default 0.5) is gone to and gets the class `on` — after a jump too (on
//   scroll: the step under the line, else the last one above it); a click on a step goes
//   there again; a reader who moves the canvas off the step's view gets onLeave(step, i) — show a "back to the story"
//   button — and onBack() when it returns. When the canvas is ready the current step's view is gone to again (a view's
//   `state` needs the page loaded), unless the reader has moved off it.

export const PROTOCOL = 1
export const VERSION = "1.3.0"

const isRect = r => !!(r && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0)

export function rxEmbed(iframe, { timeout = 8000, win = typeof window !== "undefined" ? window : null } = {}) {
  if (!iframe) throw new Error("rxEmbed: an <iframe>")
  const src = () => String(iframe.getAttribute?.("src") ?? iframe.src ?? "")
  const base = () => src().split("#")[0]
  const origin = (() => { try { const o = new URL(base(), win?.location?.href).origin; return o === "null" ? "*" : o } catch (_) { return "*" } })()
  const listeners = new Map(), pending = new Map()
  let n = 0, bridged = null, hello = null, readyInfo = null, k = 0, destroyed = false
  let resolveHello, rejectHello, resolveReady, rejectReady
  const helloP = new Promise((res, rej) => { resolveHello = res; rejectHello = rej })
  const ready = new Promise((res, rej) => { resolveReady = res; rejectReady = rej })
  helloP.catch(() => {}); ready.catch(() => {})
  const emit = (type, data) => { for (const f of listeners.get(type) || []) { try { f(data) } catch (e) { console.warn("rxEmbed listener", e) } } }

  const onMessage = e => {
    if (destroyed || e.source !== iframe.contentWindow) return
    if (origin !== "*" && e.origin !== origin) return
    const d = e.data
    if (!d || typeof d !== "object" || d.rx !== PROTOCOL || typeof d.type !== "string") return
    if (d.type === "result") { const p = pending.get(d.re); if (p) { pending.delete(d.re); d.ok ? p.res(d.value) : p.rej(Object.assign(new Error(d.message || d.error), { code: d.error })) } return }
    if (d.type === "hello") {
      hello = d
      if (bridged !== true) { bridged = true; clearTimeout(timer); resolveHello(d) }
      // a canvas ready before this page listened: its hello says so ({ partial, ms }; true from an older 1.0 bridge)
      if (d.ready && !readyInfo) { readyInfo = typeof d.ready === "object" ? { partial: !!d.ready.partial, ms: d.ready.ms } : { partial: false, ms: null }; resolveReady(readyInfo) }
    }
    if (d.type === "ready" && !readyInfo) { readyInfo = { partial: !!d.partial, ms: d.ms }; resolveReady(readyInfo) }
    emit(d.type, d)
  }
  win?.addEventListener("message", onMessage)
  // the canvas says hello when it starts; a host that starts later asks for one
  const ask = () => { try { iframe.contentWindow?.postMessage({ rx: PROTOCOL, type: "hello" }, origin) } catch (_) {} }
  ask()
  iframe.addEventListener?.("load", ask)
  const timer = setTimeout(() => {
    if (bridged) return
    bridged = false
    const err = Object.assign(new Error("no-bridge: the canvas did not answer (an rx-graphic without the embed API)"), { code: "no-bridge" })
    rejectHello(err); rejectReady(err)
    for (const p of pending.values()) p.fallback()
    pending.clear()
  }, timeout)

  // a command: sent once the canvas has said hello (queued until then); without the bridge, `fallback` (or no-bridge)
  function send(type, fields = {}, fallback = null) {
    if (destroyed) return Promise.reject(new Error("destroyed"))
    const noBridge = () => Promise.reject(Object.assign(new Error(`no-bridge: ${type} needs the embed API`), { code: "no-bridge" }))
    if (bridged === false) return fallback ? Promise.resolve(fallback()) : noBridge()
    return new Promise((res, rej) => {
      const id = ++n
      const post = () => { try { iframe.contentWindow.postMessage({ rx: PROTOCOL, type, id, ...fields }, origin) } catch (e) { pending.delete(id); rej(e) } }
      pending.set(id, { res, rej, fallback: () => { fallback ? res(fallback()) : noBridge().catch(rej) } })
      if (bridged) post(); else helloP.then(post, () => {})
    })
  }
  // the fragment way: the same document, another #… (a hash change, no reload); k: the same link again still changes it
  const fragment = (pairs, again = false) => {
    const p = new URLSearchParams(pairs)
    if (again) p.set("k", String(++k))
    iframe.src = `${base()}#${p.toString()}`
    return { via: "link" }
  }
  const link = view => `${base()}#${new URLSearchParams(isRect(view) ? { rect: [view.x, view.y, view.w, view.h].join(",") } : { v: String(view) })}`

  return {
    get bridged() { return bridged }, get hello() { return hello }, ready, version: VERSION,
    views: () => send("views"),
    frame: () => send("frame"),
    go: (view, { transition } = {}) => send("go", { ...(isRect(view) ? { rect: view } : { view: String(view) }), ...(transition ? { transition } : {}) },
      () => fragment(isRect(view) ? { rect: [view.x, view.y, view.w, view.h].join(",") } : { v: String(view) }, true)),
    show: layers => send("show", { layers }, () => fragment({ show: layers.join(",") }, true)),
    hide: layers => send("hide", { layers }, () => fragment({ hide: layers.join(",") }, true)),
    mode: (mode, o = {}) => send("mode", { mode, ...o }, () => fragment({ mode, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v != null).map(([a, v]) => [a, String(v)])) }, true)),
    state: set => send("state", set != null ? { set } : {}),
    chrome: c => send("chrome", { chrome: c }, () => fragment({ chrome: c })),
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type)?.delete(fn) },
    link,
    destroy() { destroyed = true; clearTimeout(timer); win?.removeEventListener("message", onMessage); iframe.removeEventListener?.("load", ask); listeners.clear(); pending.clear() },
  }
}

export function rxStory(iframe, steps, { line = 0.5, on = "on", onStep = null, onLeave = null, onBack = null, canvas = null, timeout,
  win = typeof window !== "undefined" ? window : null, Observer = typeof IntersectionObserver !== "undefined" ? IntersectionObserver : null } = {}) {
  const list = Array.from(steps || [])
  const c = canvas || rxEmbed(iframe, { ...(timeout ? { timeout } : {}), win })
  const viewOf = el => el.dataset?.v ?? el.dataset?.view ?? el.getAttribute?.("data-v")
  let cur = -1, away = false
  // A step the PAGE went to (go: a link to a step, the outline, a key) is HELD against the scroll's own picks until the
  // reader does something (wheel, touch, a key, a pointer) or it leaves the screen: the page scrolls it into place, but
  // the layout may still be settling (fonts, a picture, the sticky stage), and the line then lay on the next step —
  // a link to step 2 opened on step 3, one phone open in five (1.3). It also keeps a smooth scroll from flashing the
  // steps it passes.
  let held = -1
  const release = () => { held = -1 }
  const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"]
  INPUT.forEach(t => win?.addEventListener?.(t, release, { passive: true, capture: true }))
  const holding = () => {
    if (held < 0) return false
    const r = list[held]?.getBoundingClientRect?.(), h = win?.innerHeight || 0
    if (!r || !h || (r.bottom > 0 && r.top < h)) return true
    held = -1                                        // scrolled off the screen: the scroll decides again
    return false
  }
  function go(i, again = false) {
    if (i < 0 || i >= list.length || (i === cur && !again)) return
    cur = i
    list.forEach((el, j) => el.classList?.toggle(on, j === i))
    if (away) { away = false; onBack?.() }
    c.go(viewOf(list[i])).catch(() => {})
    onStep?.(list[i], i)
  }
  // the reader moved the canvas: off the step's view (or to another view) — the page may offer the way back
  const offView = c.on("view", ({ view, by } = {}) => {
    if (cur < 0 || by !== "reader") return
    const mine = view != null && String(view) === String(viewOf(list[cur]))
    if (!mine && !away) { away = true; onLeave?.(list[cur], cur) }
    else if (mine && away) { away = false; onBack?.() }
  })
  // the step crossing the line
  const pct = Math.round(Math.max(0, Math.min(1, line)) * 100)
  let io = null
  if (Observer && list.length) {
    io = new Observer(es => {
      const hit = es.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
      if (hit && !holding()) go(list.indexOf(hit.target))
    }, { rootMargin: `-${pct}% 0px -${Math.max(0, 100 - pct - 1)}% 0px`, threshold: [0, 0.01] })
    list.forEach(el => io.observe(el))
  }
  // …and on scroll, the step under the line or else the last one above it: a jump (a link to the page's end, a key,
  // a fast flick) crosses no line, and the observer alone would keep the step it last saw
  let raf = 0
  const pick = () => {
    raf = 0
    const y = (win?.innerHeight || 0) * Math.max(0, Math.min(1, line))
    if (!y || holding()) return
    let at = -1
    for (let i = 0; i < list.length; i++) {
      const r = list[i].getBoundingClientRect?.(); if (!r) continue
      if (r.top <= y && r.bottom >= y) { at = i; break }
      if (r.top < y) at = i
    }
    if (at >= 0) go(at)
  }
  const onScroll = () => { if (!raf) raf = (win.requestAnimationFrame || (f => setTimeout(f, 16)))(pick) }
  win?.addEventListener?.("scroll", onScroll, { passive: true })
  const clicks = list.map((el, i) => { const f = () => go(i, true); el.addEventListener?.("click", f); return () => el.removeEventListener?.("click", f) })
  if (list.length) go(0)
  // …and once the canvas is READY, its view again: the first step is gone to as the canvas says hello, before its page
  // has loaded what a view's `state` sets (a page variable — v.radius=16 — a slider docked on the canvas), which was
  // then lost. Not if the reader has moved the canvas off it meanwhile; onStep isn't called again.
  c.ready?.then?.(() => { if (cur >= 0 && !away) c.go(viewOf(list[cur])).catch(() => {}) }, () => {})
  return {
    canvas: c, go: i => { go(i, true); if (i >= 0 && i < list.length) held = i }, current: () => cur, back: () => go(cur, true),
    destroy() {
      io?.disconnect(); win?.removeEventListener?.("scroll", onScroll); clicks.forEach(f => f()); offView()
      INPUT.forEach(t => win?.removeEventListener?.(t, release, { capture: true }))
      if (!canvas) c.destroy()
    },
  }
}
