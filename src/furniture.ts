import type { Point } from './acoustics/geometry'
import type { Wall } from './acoustics/walls'

/** Mebel: prostokąt równoległy do krawędzi planu [px planu]. Pomaga planować ustawienie; nie wpływa na oceny dźwięku. */
export interface Furniture {
  id: number
  name: string
  /** Środek */
  at: Point
  /** Wymiar wzdłuż osi x planu */
  width: number
  /** Wymiar wzdłuż osi y planu */
  depth: number
}

export const MAX_FURNITURE = 40
/** Wymiary mebla [m] */
export const FURNITURE_MIN = 0.05
export const FURNITURE_MAX = 20
/** Bok nowego mebla [m] */
export const FURNITURE_NEW = 1

export const furnitureName = (f: Pick<Furniture, 'id' | 'name'>) => f.name.trim() || `Mebel ${f.id}`

/** Bok mebla na planie (nie na obróconym widoku) */
export type Side = 'left' | 'right' | 'top' | 'bottom'
export const SIDES: Side[] = ['left', 'right', 'top', 'bottom']
type Axis = 'x' | 'y'
export const sideAxis = (side: Side): Axis => (side === 'left' || side === 'right' ? 'x' : 'y')
const signOf = (side: Side) => (side === 'left' || side === 'top' ? -1 : 1)
const sizeKey = (axis: Axis) => (axis === 'x' ? 'width' as const : 'depth' as const)
const edge = (f: Furniture, side: Side) => f.at[sideAxis(side)] + (signOf(side) * f[sizeKey(sideAxis(side))]) / 2
const point = (axis: Axis, along: number, across: number): Point => (axis === 'x' ? { x: along, y: across } : { x: across, y: along })

/** Końce boku mebla. */
export function sideLine(f: Furniture, side: Side): [Point, Point] {
  const axis = sideAxis(side)
  const other: Axis = axis === 'x' ? 'y' : 'x'
  const half = f[sizeKey(other)] / 2
  return [point(axis, edge(f, side), f.at[other] - half), point(axis, edge(f, side), f.at[other] + half)]
}

/** Zakres boku w poprzek jego osi, minimalnie zwężony: ściana stykająca się tylko z narożnikiem nie leży naprzeciw boku. */
function span(f: Furniture, axis: Axis): [number, number] {
  const other: Axis = axis === 'x' ? 'y' : 'x'
  const half = f[sizeKey(other)] * 0.49
  return [f.at[other] - half, f.at[other] + half]
}

export interface Gap {
  side: Side
  /** Odstęp między bokiem a ścianą [px planu] */
  distance: number
  from: Point
  to: Point
}

/** Odstępy od boków mebla do najbliższych ścian naprzeciw nich; boku bez ściany naprzeciw nie ma na liście. */
export function furnitureGaps(f: Furniture, walls: Wall[]): Gap[] {
  return SIDES.flatMap((side) => {
    const axis = sideAxis(side)
    const other: Axis = axis === 'x' ? 'y' : 'x'
    const [lo, hi] = span(f, axis)
    const start = edge(f, side)
    let best: Gap | null = null
    for (const w of walls) {
      for (let i = 1; i < w.points.length; i++) {
        const [a, b] = [w.points[i - 1], w.points[i]]
        const across = b[other] - a[other]
        let [t0, t1] = [0, 1]
        if (Math.abs(across) < 1e-9) {
          if (a[other] <= lo || a[other] >= hi) continue
        } else {
          const ts = [(lo - a[other]) / across, (hi - a[other]) / across].sort((x, y) => x - y)
          t0 = Math.max(0, ts[0])
          t1 = Math.min(1, ts[1])
          if (t0 >= t1) continue
        }
        const out = (t: number) => signOf(side) * (a[axis] + (b[axis] - a[axis]) * t - start)
        const [d0, d1] = [out(t0), out(t1)]
        if (Math.max(d0, d1) < -0.01) continue
        // Ściana równoległa do boku: wymiar rysujemy możliwie na jego środku.
        const t = Math.abs(d0 - d1) < 1e-6 && Math.abs(across) >= 1e-9 ? Math.min(t1, Math.max(t0, (f.at[other] - a[other]) / across)) : d0 < d1 ? t0 : t1
        const distance = Math.max(0, Math.min(d0, d1))
        if (best && best.distance <= distance) continue
        const c = a[other] + across * t
        best = { side, distance, from: point(axis, start, c), to: point(axis, start + signOf(side) * distance, c) }
      }
    }
    return best ? [best] : []
  })
}

/** Współrzędne ścian prostopadłych do osi, które leżą naprzeciw mebla. */
function wallLines(f: Furniture, axis: Axis, walls: Wall[]): number[] {
  const other: Axis = axis === 'x' ? 'y' : 'x'
  const [lo, hi] = span(f, axis)
  return walls.flatMap((w) => w.points.slice(1).flatMap((b, i) => {
    const a = w.points[i]
    return Math.abs(a[axis] - b[axis]) < 0.01 && Math.max(a[other], b[other]) > lo && Math.min(a[other], b[other]) < hi ? [a[axis]] : []
  }))
}
const nearest = (v: number, lines: number[], tolerance: number) =>
  lines.reduce<number | null>((m, l) => (Math.abs(l - v) <= tolerance && (m === null || Math.abs(l - v) < Math.abs(m - v)) ? l : m), null)

/** Dosuwa przeciągany mebel do ściany, gdy jego bok jest od niej bliżej niż tolerance [px]. */
export function snapToWalls(f: Furniture, walls: Wall[], tolerance: number): Point {
  const shift = (axis: Axis, sides: [Side, Side]) => {
    const lines = wallLines(f, axis, walls)
    const moves = sides.flatMap((s) => { const l = nearest(edge(f, s), lines, tolerance); return l === null ? [] : [l - edge(f, s)] })
    return moves.length ? moves.reduce((m, d) => (Math.abs(d) < Math.abs(m) ? d : m)) : 0
  }
  return { x: f.at.x + shift('x', ['left', 'right']), y: f.at.y + shift('y', ['top', 'bottom']) }
}

/** Rozciąga mebel za bok o `by` [px]; przeciwny bok zostaje. Poza zasięgiem ściany wymiar zaokrągla się do `step`. */
export function dragSide(f: Furniture, side: Side, by: number, walls: Wall[], tolerance: number, step: number, min: number, max: number): Furniture {
  const axis = sideAxis(side)
  const key = sizeKey(axis)
  const sign = signOf(side)
  const fixed = edge(f, side) - sign * f[key]
  const wanted = edge(f, side) + by
  const line = nearest(wanted, wallLines(f, axis, walls), tolerance)
  const raw = line === null ? Math.round((sign * (wanted - fixed)) / step) * step : sign * (line - fixed)
  const size = Math.min(max, Math.max(min, raw))
  return { ...f, [key]: size, at: { ...f.at, [axis]: fixed + (sign * size) / 2 } }
}

/** Zmienia wymiary; bok dosunięty do ściany przy niej zostaje, poza tym zostaje środek. */
export function resizeFurniture(f: Furniture, size: { width?: number; depth?: number }, walls: Wall[], touch: number): Furniture {
  const touching = furnitureGaps(f, walls).filter((g) => g.distance <= touch).map((g) => g.side)
  const at = { ...f.at }
  for (const [axis, sides] of [['x', ['left', 'right']], ['y', ['top', 'bottom']]] as [Axis, [Side, Side]][]) {
    const next = size[sizeKey(axis)]
    const held = sides.filter((s) => touching.includes(s))
    if (next !== undefined && held.length === 1) at[axis] = edge(f, held[0]) - (signOf(held[0]) * next) / 2
  }
  return { ...f, ...size, at }
}
