import {
  carryModules, heightAboveEars, MIN_DISTANCE, MIN_LATERAL, placementToLocal, planToLocal, toDeg, type Placement, type Placements, type Point,
} from './geometry'
import type { Layout, SpeakerDef } from './layouts'

/** Ściana: linia łamana w pikselach planu, nie musi być zamknięta. */
export interface Wall {
  id: number
  points: Point[]
}
interface P2 {
  fwd: number
  right: number
}
/** Odcinek ściany w układzie lokalnym słuchacza [m]. */
export interface Segment {
  a: P2
  b: P2
}

/** Odstęp środka głośnika od ściany przy automatycznym ustawianiu (połowa typowej obudowy). */
export const CLEARANCE = 0.15
/** EBU Tech 3276, zalecenia dla pomieszczeń odsłuchowych. */
export const EBU_SPEAKER_WALL = 1
export const EBU_LISTENER_WALL = 1.5

export function toSegments(walls: Wall[], origin: Point, heading: number, pxPerM: number): Segment[] {
  return walls.flatMap((w) => {
    const pts = w.points.map((p) => planToLocal(p, origin, heading, pxPerM))
    return pts.slice(1).map((b, i) => ({ a: pts[i], b }))
  })
}

const cross = (a: P2, b: P2) => a.fwd * b.right - a.right * b.fwd
const sub = (a: P2, b: P2): P2 => ({ fwd: a.fwd - b.fwd, right: a.right - b.right })
const len = (a: P2) => Math.hypot(a.fwd, a.right)

/** Pierwsze przecięcie półprostej z punktu `from` przez `to`: odległość [m] i sinus kąta padania na ścianę. */
function firstHit(from: P2, to: P2, segs: Segment[]): { distance: number; sin: number } | null {
  const d = sub(to, from)
  const l = len(d)
  if (l < 1e-9) return null
  const dir = { fwd: d.fwd / l, right: d.right / l }
  let best: { distance: number; sin: number } | null = null
  for (const s of segs) {
    const e = sub(s.b, s.a)
    const den = cross(dir, e)
    if (Math.abs(den) < 1e-9) continue
    const w = sub(s.a, from)
    const distance = cross(w, e) / den
    const u = cross(w, dir) / den
    if (distance < 0 || u < -1e-9 || u > 1 + 1e-9) continue
    if (!best || distance < best.distance) best = { distance, sin: Math.abs(den) / len(e) }
  }
  return best
}

/** Czy ściana przecina prostą między dwoma punktami (domyślnie od słuchacza). */
export function isBlocked(to: P2, segs: Segment[], from: P2 = { fwd: 0, right: 0 }) {
  const hit = firstHit(from, to, segs)
  return hit !== null && hit.distance < len(sub(to, from)) - 1e-6
}

export interface WallDistance {
  distance: number
  foot: P2
}

/** Odległości prostopadłe do widocznych ścian: najbliższa i najbliższa w innym kierunku. */
export function wallDistances(p: P2, segs: Segment[]): WallDistance[] {
  const all = segs
    .flatMap((s) => {
      const e = sub(s.b, s.a)
      const l2 = e.fwd ** 2 + e.right ** 2
      if (l2 < 1e-9) return []
      const w = sub(p, s.a)
      const t = (w.fwd * e.fwd + w.right * e.right) / l2
      if (t < 0 || t > 1) return []
      const foot = { fwd: s.a.fwd + t * e.fwd, right: s.a.right + t * e.right }
      return isBlocked(foot, segs, p) ? [] : [{ distance: len(sub(p, foot)), foot, e }]
    })
    .sort((x, y) => x.distance - y.distance)
  if (!all.length) return []
  const first = all[0]
  const second = all.find((x) => Math.abs(cross(x.e, first.e)) / (len(x.e) * len(first.e)) > 0.5)
  return [first, second].flatMap((x) => (x ? [{ distance: x.distance, foot: x.foot }] : []))
}

/** Największa dozwolona odległość wzdłuż kierunku, z zachowaniem odstępu od ściany. */
function room(from: P2, to: P2, segs: Segment[]) {
  const hit = firstHit(from, to, segs)
  return hit ? hit.distance - CLEARANCE / Math.max(0.2, hit.sin) : Infinity
}

function fitOne(def: SpeakerDef, p: Placement, segs: Segment[], h: number): Placement {
  const zero = { fwd: 0, right: 0 }
  const pos = placementToLocal(p, h)
  if (p.kind === 'bed') return { ...p, distance: Math.max(Math.min(MIN_DISTANCE, p.distance), Math.min(p.distance, room(zero, pos, segs))) }
  if (p.kind === 'sub') {
    const l = len(pos)
    const k = l > 0 ? Math.min(1, Math.max(0, room(zero, pos, segs)) / l) : 1
    return { ...p, fwd: p.fwd * k, right: p.right * k }
  }
  // Moduły Atmos Enabled jadą za swoim głośnikiem (carryModules).
  if (def.kind !== 'top' || p.kind !== 'top') return p
  // Sufitowe: najpierw przód–tył w zakresie kątów Dolby, potem rozstaw na boki.
  let { elevation } = p
  const maxFwd = room(zero, { fwd: Math.sign(pos.fwd) || 1, right: 0 }, segs)
  if (Math.abs(pos.fwd) > maxFwd) {
    const wanted = toDeg(Math.atan2(h, Math.sign(pos.fwd) * Math.max(0, maxFwd)))
    elevation = Math.min(def.elevation.max, Math.max(def.elevation.min, wanted))
  }
  const axis = { fwd: placementToLocal({ ...p, elevation }, h).fwd, right: 0 }
  const side = Math.sign(p.lateral)
  const maxLateral = room(axis, { ...axis, right: side }, segs)
  return { ...p, elevation, lateral: side * Math.max(MIN_LATERAL, Math.min(Math.abs(p.lateral), maxLateral)) }
}

/**
 * Dosuwa głośniki do pokoju bez wychodzenia poza kąty Dolby. Moduły Atmos Enabled przesuwają się razem ze swoimi głośnikami. Głośniki, które się mieszczą, zostają na miejscu.
 * Przy symetrii para (a dla sufitu wszystkie) przyjmuje ciaśniejszy z wymiarów.
 */
export function fitToWalls(
  layout: Layout, placements: Placements, segs: Segment[], ceiling: number, ear: number, symmetric: boolean,
): Placements {
  if (!segs.length) return placements
  const h = heightAboveEars(ceiling, ear)
  const out: Placements = {}
  for (const def of layout.speakers) if (placements[def.id]) out[def.id] = fitOne(def, placements[def.id], segs, h)
  if (!symmetric) {
    carryModules(layout, placements, out, h)
    return out
  }
  const tops = Object.values(out).flatMap((p) => (p.kind === 'top' ? [Math.abs(p.lateral)] : []))
  const topsMoved = Object.keys(out).some((id) => {
    const [a, b] = [out[id], placements[id]]
    return a.kind === 'top' && b.kind === 'top' && a.lateral !== b.lateral
  })
  const result = { ...out }
  for (const def of layout.speakers) {
    const p = out[def.id]
    const m = def.mirror ? out[def.mirror] : undefined
    if (p?.kind === 'bed' && m?.kind === 'bed' && def.mirror) {
      const before = [placements[def.id], placements[def.mirror]]
      const moved = [p, m].some((x, i) => { const b = before[i]; return b.kind === 'bed' && b.distance !== x.distance })
      if (moved) result[def.id] = { ...p, distance: Math.min(p.distance, m.distance) }
    } else if (p?.kind === 'top' && topsMoved) {
      result[def.id] = { ...p, lateral: def.side * Math.min(...tops) }
    }
  }
  // Moduły Atmos Enabled jadą razem ze swoimi głośnikami.
  carryModules(layout, placements, result, h)
  return result
}

/** Punkt w podanej odległości od `from`, w kierunku `to`; null, gdy kierunku nie ma. */
export function pointToward(from: Point, to: Point, distance: number): Point | null {
  const l = Math.hypot(to.x - from.x, to.y - from.y)
  return l < 1e-9 ? null : { x: from.x + ((to.x - from.x) / l) * distance, y: from.y + ((to.y - from.y) / l) * distance }
}

/**
 * Wyrównanie narożnika przy rysowaniu: w pionie i w poziomie chwyta linie innych narożników, więc prostokąt da się
 * zamknąć prostą ścianą. `guides` to narożniki, do których punkt się wyrównał. Z `step` [px] (pusty arkusz, gdzie nie ma
 * rzutu do obrysowania) długość poza zasięgiem narożników zaokrągla się do wielokrotności kroku.
 */
export function alignCorner(q: Point, from: Point | undefined, corners: Point[], tolerance: number, step: number | null): { point: Point; guides: Point[] } {
  const guides: Point[] = []
  const axis = (k: 'x' | 'y') => {
    if (from && q[k] === from[k]) return q[k]
    const near = corners.reduce<Point | null>((m, c) => (!m || Math.abs(c[k] - q[k]) < Math.abs(m[k] - q[k]) ? c : m), null)
    if (near && Math.abs(near[k] - q[k]) <= tolerance) {
      if (near !== from) guides.push(near)
      return near[k]
    }
    const base = from?.[k] ?? 0
    return step ? base + Math.round((q[k] - base) / step) * step : q[k]
  }
  return { point: { x: axis('x'), y: axis('y') }, guides }
}

const samePoint = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < 0.01
const isClosed = (pts: Point[]) => pts.length > 3 && samePoint(pts[0], pts[pts.length - 1])

/** Normalna odcinka: w prawo od kierunku a → b na ekranie (oś y w dół). */
export function wallNormal(a: Point, b: Point): Point {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l }
}

/**
 * Przesuwa odcinek ściany (points[index] – points[index + 1]) prostopadle do niego o `offset` [px] wzdłuż wallNormal.
 * Sąsiednie ściany wydłużają się albo skracają i zachowują kierunek; dotyczy to też innych linii zaczepionych w tych narożnikach.
 */
export function moveWallSegment(walls: Wall[], id: number, index: number, offset: number): Wall[] {
  const wall = walls.find((w) => w.id === id)
  const [a, b] = [wall?.points[index], wall?.points[index + 1]]
  if (!wall || !a || !b) return walls
  const n = wallNormal(a, b)
  const last = wall.points.length - 1
  const closed = isClosed(wall.points)
  /** Nachylenie ściany other–p do normalnej; bliskie 0 = ściana równoległa do przesuwanej */
  const slope = (p: Point, other: Point) => {
    const l = Math.hypot(p.x - other.x, p.y - other.y)
    return l < 1e-9 ? 0 : ((p.x - other.x) * n.x + (p.y - other.y) * n.y) / l
  }
  // Końce innych linii w narożnikach tego odcinka, z ich sąsiednim punktem.
  const ends = walls.filter((w) => w.id !== id && w.points.length > 1).flatMap((w) => [
    { id: w.id, at: 0, p: w.points[0], next: w.points[1] },
    { id: w.id, at: w.points.length - 1, p: w.points[w.points.length - 1], next: w.points[w.points.length - 2] },
  ]).filter((e) => Math.abs(slope(e.p, e.next)) > 0.2)
  const slide = (p: Point, own: Point | undefined): Point => {
    const other = own ?? ends.find((e) => samePoint(e.p, p))?.next
    const k = other ? slope(p, other) : 0
    if (!other || Math.abs(k) <= 0.2) return { x: p.x + n.x * offset, y: p.y + n.y * offset }
    const t = offset / k / Math.hypot(p.x - other.x, p.y - other.y)
    return { x: p.x + (p.x - other.x) * t, y: p.y + (p.y - other.y) * t }
  }
  const a2 = slide(a, index > 0 ? wall.points[index - 1] : closed ? wall.points[last - 1] : undefined)
  const b2 = slide(b, index + 1 < last ? wall.points[index + 2] : closed ? wall.points[1] : undefined)
  const moved = (w: Wall, set: [number, Point][]) => ({ ...w, points: w.points.map((q, i) => set.find(([k]) => k === i)?.[1] ?? q) })
  return walls.map((w) => {
    if (w.id === id) {
      return moved(w, [[index, a2], [index + 1, b2], ...(closed && index === 0 ? [[last, a2] as [number, Point]] : []), ...(closed && index + 1 === last ? [[0, b2] as [number, Point]] : [])])
    }
    const set = ends.filter((e) => e.id === w.id).flatMap((e): [number, Point][] => (samePoint(e.p, a) ? [[e.at, a2]] : samePoint(e.p, b) ? [[e.at, b2]] : []))
    return set.length ? moved(w, set) : w
  })
}

/** Zamknięte pokoje jako wielokąty; pokój może składać się z kilku linii stykających się końcami. */
export function closedRooms(walls: Wall[]): Point[][] {
  const rooms: Point[][] = []
  const open: Point[][] = []
  for (const w of walls) {
    if (isClosed(w.points)) rooms.push(w.points.slice(0, -1))
    else if (w.points.length > 1) open.push([...w.points])
  }
  while (open.length) {
    const chain = open.pop()!
    while (!isClosed(chain)) {
      const end = chain[chain.length - 1]
      const i = open.findIndex((o) => samePoint(o[0], end) || samePoint(o[o.length - 1], end))
      if (i < 0) break
      const [o] = open.splice(i, 1)
      chain.push(...(samePoint(o[0], end) ? o : o.reverse()).slice(1))
    }
    if (isClosed(chain)) rooms.push(chain.slice(0, -1))
  }
  return rooms
}

/** Pole wielokąta [jednostki planu²]. */
export const polygonArea = (pts: Point[]) =>
  Math.abs(pts.reduce((sum, p, i) => { const q = pts[(i + 1) % pts.length]; return sum + p.x * q.y - q.x * p.y }, 0)) / 2

/** Przecięcia wielokąta z poziomą linią, rosnąco; kolejne pary to odcinki wewnątrz. */
const crossings = (pts: Point[], y: number) => pts.flatMap((p, i) => {
  const q = pts[(i + 1) % pts.length]
  return p.y > y !== q.y > y ? [p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x)] : []
}).sort((a, b) => a - b)

export const insidePolygon = (p: Point, pts: Point[]) => crossings(pts, p.y).filter((x) => x > p.x).length % 2 === 1

/** Miejsce na podpis: środek najszerszego przekroju, więc leży wewnątrz także w pokoju w kształcie L. Zajęte miejsca (`taken`) omija, jeśli się da. */
export function polygonLabelPoint(pts: Point[], taken: (p: Point) => boolean = () => false): Point {
  const ys = pts.map((p) => p.y)
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)]
  let best = { x: pts[0].x, y: pts[0].y, width: 0 }
  // Od środka na zewnątrz: przy równej szerokości wygrywa przekrój najbliżej środka.
  for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const y = lo + (hi - lo) * f
    const xs = crossings(pts, y)
    for (let i = 0; i + 1 < xs.length; i += 2) {
      if (xs[i + 1] - xs[i] > best.width * 1.01) best = { x: (xs[i] + xs[i + 1]) / 2, y, width: xs[i + 1] - xs[i] }
    }
  }
  if (!taken(best)) return { x: best.x, y: best.y }
  for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    const y = lo + (hi - lo) * f
    const xs = crossings(pts, y)
    for (let i = 0; i + 1 < xs.length; i += 2) {
      for (const g of [0.5, 0.25, 0.75]) {
        const p = { x: xs[i] + (xs[i + 1] - xs[i]) * g, y }
        if (!taken(p)) return p
      }
    }
  }
  return { x: best.x, y: best.y }
}

/** Długość linii łamanej w jednostkach planu. */
export const wallLength = (w: Wall) =>
  w.points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - w.points[i].x, p.y - w.points[i].y), 0)
