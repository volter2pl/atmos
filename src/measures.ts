import { snapOrtho, type Point } from './acoustics/geometry'
import type { Wall } from './acoustics/walls'

export type WallLine = [Point, Point]
/** Koniec miarki: środek głośnika (miarka za nim podąża), punkt na ścianie albo dowolny punkt planu. */
export type Anchor = { speaker: string } | { point: Point; wall?: WallLine }
export interface Measure {
  id: number
  a: Anchor
  b: Anchor
  /** Miarka prostopadła do ściany albo pozioma/pionowa pozostaje taka po przesunięciu głośnika */
  axis: 'wall' | 'h' | 'v' | null
}

const SNAP_DEG = 7
export type SpeakerPoints = Record<string, Point>

const dist2 = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Najbliższy punkt odcinka ściany. */
export function project(p: Point, [a, b]: WallLine): Point {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const l2 = dx * dx + dy * dy
  const t = l2 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0
  return { x: a.x + t * dx, y: a.y + t * dy }
}

/** Chwyta kolejno: środek głośnika, narożnik, ścianę. Poza zasięgiem zwraca wskazany punkt. */
export function pickAnchor(p: Point, speakers: SpeakerPoints, radius: number, walls: WallLine[] = []): Anchor {
  let best: string | null = null
  let dist = radius
  for (const [id, s] of Object.entries(speakers)) {
    const d = Math.hypot(s.x - p.x, s.y - p.y)
    if (d <= dist) { best = id; dist = d }
  }
  if (best) return { speaker: best }
  const reach = radius * 0.6
  const nearest = (pts: Point[]) => pts.reduce<number>((m, q, i) => (dist2(p, q) < (m < 0 ? Infinity : dist2(p, pts[m])) ? i : m), -1)
  const corners = walls.flat()
  const c = nearest(corners)
  if (c >= 0 && dist2(p, corners[c]) <= reach) return { point: corners[c] }
  const feet = walls.map((w) => project(p, w))
  const f = nearest(feet)
  return f >= 0 && dist2(p, feet[f]) <= reach ? { point: feet[f], wall: walls[f] } : { point: p }
}

const pointOf = (a: Anchor, speakers: SpeakerPoints): Point | undefined => ('speaker' in a ? speakers[a.speaker] : a.point)

/** Koniec leżący na ścianie, który można po niej przesuwać; głośnik i początek miarki są wtedy odniesieniem. */
const wallEnd = (a: Anchor, b: Anchor) =>
  'point' in b && b.wall ? { end: 'b' as const, wall: b.wall } : 'point' in a && a.wall ? { end: 'a' as const, wall: a.wall } : null

/** Miarka prawie prostopadła do ściany albo prawie pozioma/pionowa zostaje wyprostowana. */
export function createMeasure(id: number, a: Anchor, b: Anchor, speakers: SpeakerPoints): Measure {
  const pa = pointOf(a, speakers)
  const pb = pointOf(b, speakers)
  let axis: Measure['axis'] = null
  const w = wallEnd(a, b)
  if (pa && pb && w) {
    const [dx, dy] = [pb.x - pa.x, pb.y - pa.y]
    const [wx, wy] = [w.wall[1].x - w.wall[0].x, w.wall[1].y - w.wall[0].y]
    const along = Math.abs(dx * wx + dy * wy) / (Math.hypot(dx, dy) * Math.hypot(wx, wy) || 1)
    if (along < Math.sin((SNAP_DEG * Math.PI) / 180)) axis = 'wall'
  } else if (pa && pb && !('speaker' in a && 'speaker' in b)) {
    const s = snapOrtho(pa, pb, SNAP_DEG)
    if (s !== pb) axis = s.y === pa.y ? 'h' : 'v'
  }
  return { id, a, b, axis }
}

/** Aktualne końce miarki; null, gdy bieżący układ nie ma danego głośnika. */
export function resolveMeasure(m: Measure, speakers: SpeakerPoints): { a: Point; b: Point } | null {
  let a = pointOf(m.a, speakers)
  let b = pointOf(m.b, speakers)
  if (!a || !b) return null
  const w = wallEnd(m.a, m.b)
  if (m.axis === 'wall' && w) {
    if (w.end === 'a') a = project(b, w.wall)
    else b = project(a, w.wall)
  } else if (m.axis) {
    const key = m.axis === 'h' ? 'y' : 'x'
    // Głośnik jest punktem odniesienia, wolny koniec przesuwa się wzdłuż ściany.
    if ('speaker' in m.b) a = { ...a, [key]: b[key] }
    else b = { ...b, [key]: a[key] }
  }
  return { a, b }
}

export const lengthM = (r: { a: Point; b: Point }, pxPerM: number) => Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y) / pxPerM

/** Miarki po przesunięciu ścian: końce na ścianach i w narożnikach jadą razem z nimi. Obie listy mają te same linie i punkty. */
export function carryMeasures(measures: Measure[], before: Wall[], after: Wall[]): Measure[] {
  const corners = before.flatMap((w, i) => w.points.map((p, k) => ({ from: p, to: after[i].points[k] })))
  const at = (p: Point) => corners.find((c) => dist2(c.from, p) < 0.01)?.to
  const carry = (a: Anchor): Anchor => {
    if (!('point' in a)) return a
    if (!a.wall) return { point: at(a.point) ?? a.point }
    const [p, q] = a.wall
    const line: WallLine = [at(p) ?? p, at(q) ?? q]
    return { point: project(a.point, line), wall: line }
  }
  return measures.map((m) => ({ ...m, a: carry(m.a), b: carry(m.b) }))
}
