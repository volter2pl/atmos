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
 * Rysowanie na pustym arkuszu, gdzie nie ma rzutu do obrysowania: narożnik wyrównuje się do innych narożników
 * (w pionie i w poziomie), a poza ich zasięgiem długość ściany zaokrągla się do `step` [px].
 */
export function snapToSheet(q: Point, from: Point | undefined, corners: Point[], tolerance: number, step: number): Point {
  const axis = (k: 'x' | 'y') => {
    if (from && q[k] === from[k]) return q[k]
    const near = corners.map((c) => c[k]).sort((a, b) => Math.abs(a - q[k]) - Math.abs(b - q[k]))[0]
    if (near !== undefined && Math.abs(near - q[k]) <= tolerance) return near
    const base = from?.[k] ?? 0
    return base + Math.round((q[k] - base) / step) * step
  }
  return { x: axis('x'), y: axis('y') }
}

/** Długość linii łamanej w jednostkach planu. */
export const wallLength = (w: Wall) =>
  w.points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - w.points[i].x, p.y - w.points[i].y), 0)
