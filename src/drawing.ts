import { coverageOf } from './acoustics/coverage'
import { localToPlan, toDeg, type Point } from './acoustics/geometry'
import { getLayout, playing, plays, type SpeakerDef } from './acoustics/layouts'
import { computeGrid, type Level } from './acoustics/model'
import { levelNames, personName } from './acoustics/seats'
import { seatResults } from './analysis'
import { furnitureName } from './furniture'
import { LEVEL_COLORS, LEVEL_INK } from './heatmap'
import { pxPerM, sourcesOf, systemHeading, tvLocal, visibleFrom, wallSegments, type Project } from './store'

/**
 * Rzut projektu jako SVG, bez DOM: dla agentów (atmos.draw, serwer MCP) i podglądu wyniku w aplikacji.
 * Oceny i mapa pochodzą z tych samych funkcji co interfejs. Obrazu wczytanego planu tu nie ma, tylko to, co narysował operator.
 */

/** Jednostki rysunku na metr */
const UNIT = 100
const INK = '#13233d'
const SEAT = '#c2410c'
const MAP_STEP = 0.1

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const n = (v: number) => String(Math.round(v * 10) / 10)

/** Zwraca null, dopóki projekt nie ma skali. */
export function drawProject(p: Project, { map = true }: { map?: boolean } = {}): string | null {
  const scale = pxPerM(p)
  if (!p.plan || !scale) return null
  // Obrót jak w widoku operatora, żeby rysunek i ekran wyglądały tak samo.
  const at = (q: Point): Point => {
    const [x, y] = [(q.x / scale) * UNIT, (q.y / scale) * UNIT]
    return [{ x, y }, { x: -y, y: x }, { x: -x, y: -y }, { x: y, y: -x }][p.viewRotation]
  }
  const heading = systemHeading(p)
  const local = (l: { fwd: number; right: number }) => at(localToPlan(l, p.listener!, heading, scale))
  const poly = (pts: Point[]) => pts.map((q) => `${n(q.x)},${n(q.y)}`).join(' ')

  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  const sources = p.listener ? sourcesOf(p) : []
  const on = layout && sources.length ? playing(layout, sources, p.mode) : null
  const segments = wallSegments(p)
  const colors = LEVEL_COLORS[on ? coverageOf(on.layout).category : 'immersive']
  const speakers = sources.map((s) => ({ def: s.def, at: local(s.pos), plays: plays(s.def.id, p.mode) }))
  const seats = on ? seatResults(p, on.layout, on.sources, segments) : []
  const walls = p.walls.map((w) => w.points.map(at))
  const furniture = p.furniture.map((f) => {
    const [w, d] = [f.width / 2, f.depth / 2]
    return { name: furnitureName(f), at: at(f.at), corners: [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => at({ x: f.at.x + x, y: f.at.y + y })) }
  })
  const people = p.people.map((o) => ({ id: o.id, name: personName(o), at: at(o.at) }))
  const tv = p.tv && at(p.tv)
  const main = p.listener && at(p.listener)

  const all = [...walls.flat(), ...furniture.flatMap((f) => f.corners), ...people.map((o) => o.at), ...speakers.map((s) => s.at), ...(tv ? [tv] : []), ...(main ? [main] : [])]
  if (!all.length) all.push(at({ x: 0, y: 0 }), at({ x: p.plan.width, y: p.plan.height }))
  const [xs, ys] = [all.map((q) => q.x), all.map((q) => q.y)]
  const [w0, h0] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]
  /** Rozmiar znaków i napisów: stały względem rysunku, a nie pokoju */
  const u = Math.max(w0, h0, 200) / 640
  const pad = 46 * u
  const center = { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 }
  const [x0, y0] = [Math.min(...xs) - pad, Math.min(...ys) - pad]
  const legendH = on ? 58 * u : 32 * u
  const width = Math.max(w0 + 2 * pad, 560 * u)
  const height = h0 + 2 * pad
  const text = (x: number, y: number, s: string, size = 12, attrs = '') =>
    `<text x="${n(x)}" y="${n(y)}" font-size="${n(size * u)}" ${attrs}>${esc(s)}</text>`
  const label = (q: Point, s: string, dy: number, size = 11) =>
    text(q.x, q.y + dy * u, s, size, `text-anchor="middle" stroke="#fff" stroke-width="${n(3.5 * u)}" stroke-linejoin="round" paint-order="stroke"`)
  const out: string[] = []

  if (map && on) {
    const g = computeGrid(on.layout, on.sources, p.calibrated, visibleFrom(segments), tvLocal(p), MAP_STEP)
    const paths: Record<Level, string[]> = { 1: [], 2: [], 3: [], 4: [] }
    for (let j = 0; j < g.rows; j++) {
      for (let i = 0; i < g.cols; i++) {
        const k = j * g.cols + i
        if (!g.inside[k]) continue
        const from = i
        while (i + 1 < g.cols && g.inside[k - from + i + 1] && g.level[k - from + i + 1] === g.level[k]) i++
        const [f0, f1] = [g.fwd0 + (j - 0.5) * g.step, g.fwd0 + (j + 0.5) * g.step]
        const [r0, r1] = [g.right0 + (from - 0.5) * g.step, g.right0 + (i + 0.5) * g.step]
        const corners = [{ fwd: f0, right: r0 }, { fwd: f0, right: r1 }, { fwd: f1, right: r1 }, { fwd: f1, right: r0 }].map(local)
        paths[g.level[k] as Level].push(`M${corners.map((q) => `${n(q.x)} ${n(q.y)}`).join('L')}Z`)
      }
    }
    for (const l of [1, 2, 3, 4] as Level[]) if (paths[l].length) out.push(`<path d="${paths[l].join('')}" fill="${colors[l]}" stroke="${colors[l]}" stroke-width="1"/>`)
  }

  for (const f of furniture) out.push(`<polygon points="${poly(f.corners)}" fill="none" stroke="${INK}" stroke-width="${n(1.4 * u)}"/>`)
  for (const w of walls) out.push(`<polyline points="${poly(w)}" fill="none" stroke="${INK}" stroke-width="${n(5 * u)}" stroke-linejoin="round" stroke-linecap="round"/>`)
  for (const w of walls) {
    for (let i = 1; i < w.length; i++) {
      const [a, b] = [w[i - 1], w[i]]
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len < 60 * u) continue
      // Długość wzdłuż ściany, po zewnętrznej stronie rysunku i zawsze czytelna bez obracania głowy.
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      let [nx, ny] = [-(b.y - a.y) / len, (b.x - a.x) / len]
      if (nx * (mid.x - center.x) + ny * (mid.y - center.y) < 0) [nx, ny] = [-nx, -ny]
      const q = { x: mid.x + nx * 15 * u, y: mid.y + ny * 15 * u }
      let deg = toDeg(Math.atan2(b.y - a.y, b.x - a.x))
      if (deg > 90.5 || deg < -89.5) deg += 180
      out.push(`<g transform="rotate(${n(deg)} ${n(q.x)} ${n(q.y)})">${label(q, `${(len / UNIT).toFixed(2).replace('.', ',')} m`, 4)}</g>`)
    }
  }
  for (const f of furniture) out.push(label(f.at, f.name, 4, 10))

  if (tv) {
    const half = ((p.tvInches * 0.0254 * 16) / Math.hypot(16, 9) / 2) * UNIT
    // Ekran stoi w poprzek osi układu bez jego obrotu (rotation odwraca głośniki, nie telewizor).
    const deg = toDeg(p.heading) + 90 * p.viewRotation + 90
    out.push(`<rect x="${n(tv.x - half)}" y="${n(tv.y - 4 * u)}" width="${n(2 * half)}" height="${n(8 * u)}" rx="${n(2 * u)}" fill="${INK}" transform="rotate(${n(deg)} ${n(tv.x)} ${n(tv.y)})"/>`)
    // Podpis przy końcu ekranu: przed nim zwykle stoi głośnik centralny, a za nim jest wymiar ściany.
    const along = ((deg % 180) * Math.PI) / 180
    out.push(label({ x: tv.x + (half + 14 * u) * Math.cos(along), y: tv.y + (half + 14 * u) * Math.sin(along) }, 'TV', 4))
  }

  for (const { def, at: q, plays: active } of speakers) {
    const s = 12 * u
    const solid = def.kind === 'bed'
    const shape = def.kind === 'sub'
      ? `<circle cx="${n(q.x)}" cy="${n(q.y)}" r="${n(s)}" fill="#fff" stroke="${INK}" stroke-width="${n(2.5 * u)}"/>`
      : `<rect x="${n(q.x - s)}" y="${n(q.y - s)}" width="${n(2 * s)}" height="${n(2 * s)}" rx="${n(3 * u)}" fill="${solid ? INK : '#fff'}" stroke="${INK}" stroke-width="${n(1.5 * u)}"${solid ? '' : ` stroke-dasharray="${n(4 * u)} ${n(3 * u)}"`}/>`
    const name = text(q.x, q.y + 3.5 * u, def.label, 10, `text-anchor="middle" fill="${solid ? '#fff' : INK}"`)
    // Przetwornik wbudowany stoi na swoim głośniku i zasłoniłby go, więc pokazujemy go obwódką z podpisem.
    if (def.kind === 'reflected')
      out.push(`<circle cx="${n(q.x)}" cy="${n(q.y)}" r="${n(20 * u)}" fill="none" stroke="${INK}" stroke-width="${n(1.5 * u)}" stroke-dasharray="${n(3 * u)} ${n(2.5 * u)}"/>`, label(q, def.label, 32, 10))
    else out.push(`<g${active ? '' : ' opacity=".3"'}>${shape}${name}</g>`)
  }

  const level = (id: number) => { const s = seats.find((x) => x.id === id); return s && !s.blocked ? s.q.level : null }
  for (const o of people) {
    const l = level(o.id)
    out.push(
      `<circle cx="${n(o.at.x)}" cy="${n(o.at.y)}" r="${n(11 * u)}" fill="${l ? colors[l] : '#fff'}" stroke="${SEAT}" stroke-width="${n(2.5 * u)}"/>`,
      l ? text(o.at.x, o.at.y + 4 * u, String(l), 11, `text-anchor="middle" fill="${LEVEL_INK[l]}"`) : '',
      label(o.at, o.name, 26),
    )
  }
  if (main) {
    const l = level(0)
    const tip = local({ fwd: (32 * u) / UNIT, right: 0 })
    out.push(
      `<line x1="${n(main.x)}" y1="${n(main.y)}" x2="${n(tip.x)}" y2="${n(tip.y)}" stroke="${SEAT}" stroke-width="${n(2.5 * u)}" stroke-linecap="round"/>`,
      `<circle cx="${n(main.x)}" cy="${n(main.y)}" r="${n(12 * u)}" fill="${l ? colors[l] : '#fff'}" stroke="${SEAT}" stroke-width="${n(4 * u)}"/>`,
      l ? text(main.x, main.y + 4 * u, String(l), 11, `text-anchor="middle" fill="${LEVEL_INK[l]}"`) : '',
      label(main, 'Główne miejsce', -19),
    )
  }

  const ly = y0 + height
  const lx = x0 + 16 * u
  const names = levelNames(on?.layout.stereo)
  const has = (kind: SpeakerDef['kind']) => layout?.speakers.some((s) => s.kind === kind)
  const dashed = !on || on.layout.stereo ? '' : has('top') && has('reflected') ? ' Okrąg: Atmos Enabled.'
    : has('top') ? ' Przerywana linia: głośnik w suficie.' : has('reflected') ? ' Przerywany okrąg: Atmos Enabled.' : ''
  const legend = [
    `<rect x="${n(x0)}" y="${n(ly)}" width="${n(width)}" height="${n(legendH)}" fill="#f3f6fa"/>`,
    text(lx, ly + 21 * u, `${layout ? layout.name : 'Bez wybranego układu'}. Sufit ${p.ceiling.toFixed(2).replace('.', ',')} m.${dashed}`, 12),
    ...(on ? ([4, 3, 2, 1] as Level[]).map((l, i) => {
      const x = lx + (on.layout.stereo ? [0, 112, 240, 392] : [0, 135, 225, 315])[i] * u
      return `<rect x="${n(x)}" y="${n(ly + 32 * u)}" width="${n(14 * u)}" height="${n(14 * u)}" rx="${n(2 * u)}" fill="${colors[l]}" stroke="${INK}" stroke-width="${n(0.6 * u)}"/>${text(x + 19 * u, ly + 43 * u, `${l} ${names[l]}`, on.layout.stereo ? 9 : 10.5)}`
    }) : []),
  ]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x0)} ${n(y0)} ${n(width)} ${n(height + legendH)}" font-family="DejaVu Sans, system-ui, sans-serif" fill="${INK}">` +
    `<rect x="${n(x0)}" y="${n(y0)}" width="${n(width)}" height="${n(height + legendH)}" fill="#fff"/>${out.join('')}${legend.join('')}</svg>`
}
