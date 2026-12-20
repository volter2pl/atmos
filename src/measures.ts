import { snapOrtho, type Point } from './acoustics/geometry'

/** Koniec miarki: stały punkt planu albo środek głośnika (wtedy miarka podąża za głośnikiem). */
export type Anchor = { speaker: string } | { point: Point }
export interface Measure {
  id: number
  a: Anchor
  b: Anchor
  /** Miarka pozioma/pionowa względem planu pozostaje taka po przesunięciu głośnika */
  axis: 'h' | 'v' | null
}

const SNAP_DEG = 7
export type SpeakerPoints = Record<string, Point>

/** Chwyta środek najbliższego głośnika w zasięgu, w przeciwnym razie zwraca wskazany punkt. */
export function pickAnchor(p: Point, speakers: SpeakerPoints, radius: number): Anchor {
  let best: string | null = null
  let dist = radius
  for (const [id, s] of Object.entries(speakers)) {
    const d = Math.hypot(s.x - p.x, s.y - p.y)
    if (d <= dist) { best = id; dist = d }
  }
  return best ? { speaker: best } : { point: p }
}

const pointOf = (a: Anchor, speakers: SpeakerPoints): Point | undefined => ('speaker' in a ? speakers[a.speaker] : a.point)

/** Prawie pozioma/pionowa miarka staje się dokładnie prostopadła, np. do ściany. */
export function createMeasure(id: number, a: Anchor, b: Anchor, speakers: SpeakerPoints): Measure {
  const pa = pointOf(a, speakers)
  const pb = pointOf(b, speakers)
  let axis: Measure['axis'] = null
  if (pa && pb && !('speaker' in a && 'speaker' in b)) {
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
  if (m.axis) {
    const key = m.axis === 'h' ? 'y' : 'x'
    // Głośnik jest punktem odniesienia, wolny koniec przesuwa się wzdłuż ściany.
    if ('speaker' in m.b) a = { ...a, [key]: b[key] }
    else b = { ...b, [key]: a[key] }
  }
  return { a, b }
}

export const lengthM = (r: { a: Point; b: Point }, pxPerM: number) => Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y) / pxPerM
