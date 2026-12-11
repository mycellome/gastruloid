// A SCENE (a web page on the chapter's stage, story.js): what a radius means. One gastruloid's nuclei where they were
// imaged — the platform's own cellome folder (meta.csv.gz: imagecol / imagerow in µm, cell_type), the coordinates
// spatial-mixing measured — with a circle of the radius around one nucleus and the nuclei inside it lit. Point at
// (or tap) a nucleus to move the circle; 12 · 16 · 43 µm to change the radius, which the canvas behind shares: picking
// one here moves the canvas's slider (setRadius), and the slider moves this circle (onRadius).
//
// mount(root, { setRadius, onRadius }) → { show() }; root carries data-ds (the gastruloid) and data-radii.

const COLOUR = { 'cardiac mesoderm': '#4E79A7', 'differentiation front': '#A0CBE8', endoderm: '#2F6690', endothelium: '#59A14F',
  nmp: '#F28E2B', 'paraxial mesoderm': '#FF9D9A', 'presomitic mesoderm': '#B07AA1', somite: '#9C755F', 'spinal cord': '#76B7B2' }
const UNTYPED = '#d6d1c4'
const nameOf = t => (t === 'nmp' ? 'NMP' : t === 'none' ? 'untyped' : t)

// a CSV's text → { header, rows } (quoted fields allowed)
function csv(text) {
  const rows = []; let row = [], f = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++ } else q = false } else f += ch }
    else if (ch === '"') q = true
    else if (ch === ',') { row.push(f); f = '' }
    else if (ch === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = '' }
    else f += ch
  }
  if (f || row.length) { row.push(f); rows.push(row) }
  return { header: rows[0], rows: rows.slice(1) }
}
async function textOf(url) {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer())
  if (buf[0] !== 0x1f || buf[1] !== 0x8b) return new TextDecoder().decode(buf)            // (a server that unzipped it)
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
}

export function mount(root, { setRadius = () => {}, onRadius = () => () => {} } = {}) {
  const ds = root.dataset.ds, radii = (root.dataset.radii || '12,16,43').split(',').map(Number)
  root.innerHTML = `<div class="sc-head"><b class="sc-title">What a radius means</b><span class="sc-radii" role="group" aria-label="Radius">${
    radii.map(r => `<button type="button" data-r="${r}" aria-pressed="false">${r} µm</button>`).join('')}</span></div>
    <canvas class="sc-cv" aria-label="The gastruloid's nuclei; point at one to see its neighbourhood"></canvas>
    <p class="sc-read" aria-live="polite">loading the nuclei…</p>
    <p class="sc-src">${ds.replace('gastruloid-', '')} · every nucleus where it was imaged · point at one, or tap it</p>`
  const cv = root.querySelector('.sc-cv'), read = root.querySelector('.sc-read')
  let D = null, r = radii[1] ?? radii[0], pick = -1, fitted = null
  const grid = new Map(), cell = Math.max(...radii)
  const near = i => {                                  // the nuclei within r of nucleus i (a grid of the largest radius)
    const out = [], gx = Math.floor(D.x[i] / cell), gy = Math.floor(D.y[i] / cell), r2 = r * r
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get(`${gx + dx},${gy + dy}`) || []) {
      if (j !== i && (D.x[j] - D.x[i]) ** 2 + (D.y[j] - D.y[i]) ** 2 <= r2) out.push(j)
    }
    return out
  }
  const meanNeighbours = () => { let s = 0; for (let i = 0; i < D.n; i++) s += near(i).length; return s / D.n }
  const means = new Map()

  function draw() {
    if (!D) return
    const W = cv.clientWidth, H = cv.clientHeight, d = devicePixelRatio || 1
    if (!W || !H) return
    cv.width = Math.round(W * d); cv.height = Math.round(H * d)
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H)
    const [x0, y0, x1, y1] = D.box, s = Math.min((W - 24) / (x1 - x0), (H - 24) / (y1 - y0))
    const ox = (W - (x1 - x0) * s) / 2 - x0 * s, oy = (H - (y1 - y0) * s) / 2 - y0 * s
    fitted = { s, X: v => ox + v * s, Y: v => oy + v * s }
    const inside = pick >= 0 ? new Set(near(pick)) : null
    const ink = getComputedStyle(root).getPropertyValue('--ink').trim() || '#222'
    const paper = getComputedStyle(root).getPropertyValue('--paper').trim() || '#fff'
    const dot = Math.max(1.6, Math.min(3, s * 4))
    for (let i = 0; i < D.n; i++) {
      const lit = !inside || inside.has(i) || i === pick
      g.globalAlpha = lit ? 1 : 0.55
      g.fillStyle = COLOUR[D.t[i]] || UNTYPED
      const z = inside && inside.has(i) ? dot * 1.8 : dot
      g.fillRect(fitted.X(D.x[i]) - z / 2, fitted.Y(D.y[i]) - z / 2, z, z)
    }
    g.globalAlpha = 1
    if (pick >= 0) {
      const cx = fitted.X(D.x[pick]), cy = fitted.Y(D.y[pick])
      g.strokeStyle = ink; g.lineWidth = 1.6
      g.beginPath(); g.arc(cx, cy, r * s, 0, 2 * Math.PI); g.stroke()
      g.fillStyle = '#111'; g.beginPath(); g.arc(cx, cy, Math.max(3, dot * 1.6), 0, 2 * Math.PI); g.fill()
      // THE LENS: ~2.6 × the largest radius around the nucleus, in a corner, every radius a ring (the one picked solid)
      // — at the gastruloid's scale a 12 or 16 µm circle is a few pixels; here it is the size of a thumb
      const half = 1.3 * Math.max(...radii), L = Math.round(Math.min(W, H) * (W < 500 ? 0.5 : 0.42))
      const lx = W - L - 6, ly = 6, ls = L / (2 * half), wx = D.x[pick] - half, wy = D.y[pick] - half
      const LX = v => lx + (v - wx) * ls, LY = v => ly + (v - wy) * ls
      g.strokeStyle = ink; g.lineWidth = 1; g.setLineDash([3, 3])                      // where the lens looks
      g.strokeRect(fitted.X(wx), fitted.Y(wy), 2 * half * s, 2 * half * s); g.setLineDash([])
      g.save(); g.fillStyle = paper; g.fillRect(lx, ly, L, L); g.strokeStyle = ink; g.lineWidth = 1.2; g.strokeRect(lx, ly, L, L)
      g.beginPath(); g.rect(lx, ly, L, L); g.clip()
      const nr = Math.max(2.2, 3.2 * ls)                                             // a nucleus, ~6 µm across
      for (let i = 0; i < D.n; i++) {
        if (Math.abs(D.x[i] - D.x[pick]) > half + 5 || Math.abs(D.y[i] - D.y[pick]) > half + 5) continue
        g.globalAlpha = inside.has(i) || i === pick ? 1 : 0.35
        g.fillStyle = COLOUR[D.t[i]] || UNTYPED
        g.beginPath(); g.arc(LX(D.x[i]), LY(D.y[i]), nr, 0, 2 * Math.PI); g.fill()
      }
      g.globalAlpha = 1
      g.font = '12px system-ui, sans-serif'; g.textAlign = 'left'
      for (const [k, q] of [...radii].sort((a, b) => a - b).entries()) {
        const on = q === r, side = k % 2 ? -1 : 1        // (labels of rings next in size on opposite sides: 12 and 16 µm)
        g.strokeStyle = ink; g.lineWidth = on ? 2 : 1; g.setLineDash(on ? [] : [4, 4]); g.globalAlpha = on ? 1 : 0.6
        g.beginPath(); g.arc(LX(D.x[pick]), LY(D.y[pick]), q * ls, 0, 2 * Math.PI); g.stroke()
        g.fillStyle = ink; g.textAlign = side > 0 ? 'left' : 'right'
        g.fillText(`${q} µm`, LX(D.x[pick]) + side * (q * ls * 0.71 + 3), LY(D.y[pick]) - side * (q * ls * 0.71 + 3) + (side > 0 ? 0 : 10))
      }
      g.setLineDash([]); g.globalAlpha = 1
      g.fillStyle = '#111'; g.beginPath(); g.arc(LX(D.x[pick]), LY(D.y[pick]), nr * 1.2, 0, 2 * Math.PI); g.fill()
      g.restore()
      const nb = [...inside], own = nb.filter(j => D.t[j] === D.t[pick]).length
      if (!means.has(r)) means.set(r, meanNeighbours())
      read.innerHTML = `A nucleus of <b>${nameOf(D.t[pick])}</b>: within <b>${r} µm</b>, <b>${nb.length}</b> neighbour${nb.length === 1 ? '' : 's'}` +
        (nb.length ? `, ${own} of its own type` : '') + ` — <b>${means.get(r).toFixed(1)}</b> a nucleus over this gastruloid.`
    }
  }
  function setR(v, tell = true) {             // (a slider radius outside the buttons: drawn, no button pressed)
    r = v
    for (const b of root.querySelectorAll('[data-r]')) b.setAttribute('aria-pressed', String(+b.dataset.r === r))
    draw()
    if (tell) setRadius(r)
  }
  for (const b of root.querySelectorAll('[data-r]')) b.addEventListener('click', () => setR(+b.dataset.r))
  const off = onRadius(v => { if (Number.isFinite(v) && v !== r) setR(v, false) })
  const at = e => {
    if (!D || !fitted) return -1
    const b = cv.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top
    let best = -1, bd = 400
    for (let i = 0; i < D.n; i++) { const dd = (fitted.X(D.x[i]) - px) ** 2 + (fitted.Y(D.y[i]) - py) ** 2; if (dd < bd) { bd = dd; best = i } }
    return best
  }
  cv.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const i = at(e); if (i >= 0 && i !== pick) { pick = i; draw() } })
  cv.addEventListener('pointerdown', e => { const i = at(e); if (i >= 0) { pick = i; draw() } })
  new ResizeObserver(draw).observe(cv)

  textOf(new URL(`../data/cellome/${ds}/meta.csv.gz`, import.meta.url)).then(text => {
    const { header, rows } = csv(text), ix = header.indexOf('imagecol'), iy = header.indexOf('imagerow'), it = header.indexOf('cell_type')
    const keep = rows.filter(row => row.length > Math.max(ix, iy, it) && row[ix] !== '')
    D = { n: keep.length, x: Float64Array.from(keep, row => +row[ix]), y: Float64Array.from(keep, row => +row[iy]),
      t: keep.map(row => (row[it] || 'none').replace(/_/g, ' ')) }
    let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity
    for (let i = 0; i < D.n; i++) { a = Math.min(a, D.x[i]); b = Math.min(b, D.y[i]); c = Math.max(c, D.x[i]); e = Math.max(e, D.y[i]) }
    D.box = [a, b, c, e]
    for (let i = 0; i < D.n; i++) { const k = `${Math.floor(D.x[i] / cell)},${Math.floor(D.y[i] / cell)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i) }
    // the first nucleus shown: a typed one near the middle (so a phone, with no pointer, sees a circle at once)
    const mx = (a + c) / 2, my = (b + e) / 2
    let best = 0, bd = Infinity
    for (let i = 0; i < D.n; i++) { if (D.t[i] === 'none') continue; const dd = (D.x[i] - mx) ** 2 + (D.y[i] - my) ** 2; if (dd < bd) { bd = dd; best = i } }
    pick = best
    setR(r, false)
  }, err => { read.textContent = `could not read the nuclei (${err.message})` })
  return { show: draw, destroy: off }
}
