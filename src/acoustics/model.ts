import { toDeg, toRad, wrapDeg, type Local } from './geometry'
import type { Layout, SpeakerDef } from './layouts'

/**
 * Model jakości odsłuchu w punkcie. Opis, źródła i ograniczenia: docs/akustyka.md.
 * Liczymy dźwięk bezpośredni (czas dotarcia, poziom 1/r, kierunek) – to on decyduje o lokalizacji.
 */
export const SPEED_OF_SOUND = 343 // m/s, 20 °C
/** Powyżej ok. 1 ms źródło słychać z bliższego głośnika (prawo pierwszej fali). */
export const PRECEDENCE_MS = 1
/** Różnica poziomów, która bez różnicy czasu przesuwa źródło całkiem do jednego głośnika. */
export const FULL_SHIFT_DB = 15
/** Dolna granica progu echa (trzaski); dla mowy próg sięga 40 ms. */
export const ECHO_MS = 2
/** Granica obszaru stereo według Bauera. */
export const LEVEL_LIMIT_DB = 3
/** Rozmycie lokalizacji: płaszczyzna pozioma / pośrodkowa (Blauert). */
export const BLUR_BED_DEG = 10
export const BLUR_TOP_DEG = 20

/** Wagi oceny łącznej – założenie projektowe, nie wynik normy. */
export const WEIGHTS = { front: 0.4, level: 0.25, angle: 0.2, ambient: 0.15 }

export interface Quality {
  /** Ocena łączna 0..1 */
  score: number
  front: number
  ambient: number
  level: number
  angle: number
  /** > 0 wewnątrz obszaru poprawnego odsłuchu; 0 na granicy */
  margin: number
  frontDelayMs: number
  levelDevDb: number
  angleExcessDeg: number
}

export interface Source {
  def: SpeakerDef
  pos: Local
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const excess = (v: number, min: number, max: number) => Math.max(0, min - v, v - max)

export const distance3 = (s: Local, fwd = 0, right = 0) => Math.hypot(s.fwd - fwd, s.right - right, s.up)

/** Zwraca szybką funkcję oceny (fwd, right) -> Quality dla zadanego ustawienia głośników. */
export function createEvaluator(layout: Layout, sources: Source[], calibrated: boolean) {
  const active = sources.filter((s) => s.def.kind !== 'sub')
  const index = new Map(active.map((s, i) => [s.def.id, i]))
  const pairs = (list: [string, string][]) => list.map(([a, b]) => [index.get(a)!, index.get(b)!] as const)
  const front = pairs(layout.frontPairs)
  const ambient = pairs(layout.ambientPairs)
  const ref = active.map((s) => Math.max(0.3, distance3(s.pos)))
  const center = active[index.get('C')!].pos

  return (fwd: number, right: number): Quality => {
    const n = active.length
    const time = new Array<number>(n)
    const level = new Array<number>(n)
    let mean = 0
    for (let i = 0; i < n; i++) {
      const d = Math.max(0.3, distance3(active[i].pos, fwd, right))
      // Kalibracja amplitunera wyrównuje czas i poziom, ale tylko w punkcie odsłuchu.
      time[i] = ((d - (calibrated ? ref[i] : 0)) / SPEED_OF_SOUND) * 1000
      level[i] = -20 * Math.log10(calibrated ? d / ref[i] : d)
      mean += level[i] / n
    }

    let frontShift = 0
    let frontDelayMs = 0
    for (const [a, b] of front) {
      const dt = time[b] - time[a] // > 0: a dociera pierwszy
      const dl = level[a] - level[b] // > 0: a głośniejszy
      frontShift = Math.max(frontShift, Math.abs(dt / PRECEDENCE_MS + dl / FULL_SHIFT_DB))
      frontDelayMs = Math.max(frontDelayMs, Math.abs(dt))
    }
    let ambientScore = 0
    for (const [a, b] of ambient) ambientScore += clamp01(1 - Math.abs(time[a] - time[b]) / ECHO_MS) / ambient.length

    let levelDevDb = 0
    for (let i = 0; i < n; i++) levelDevDb = Math.max(levelDevDb, Math.abs(level[i] - mean))

    // Kąty względem linii słuchacz -> głośnik centralny („center-front reference” Dolby).
    const axis = Math.atan2(center.right - right, center.fwd - fwd)
    const c = Math.cos(axis)
    const s = Math.sin(axis)
    let angleExcessDeg = 0
    let blurRatio = 0
    for (const { def, pos } of active) {
      const df = pos.fwd - fwd
      const dr = pos.right - right
      const f = df * c + dr * s
      const r = -df * s + dr * c
      let e = 0
      if (def.kind === 'bed' && def.side !== 0) {
        e = excess(wrapDeg(toDeg(Math.atan2(r, f)) * def.side), def.azimuth.min, def.azimuth.max)
        blurRatio = Math.max(blurRatio, e / BLUR_BED_DEG)
      } else if (def.kind === 'top') {
        e = excess(toDeg(Math.atan2(pos.up, f)), def.elevation.min, def.elevation.max)
        blurRatio = Math.max(blurRatio, e / BLUR_TOP_DEG)
      }
      angleExcessDeg = Math.max(angleExcessDeg, e)
    }

    const q = {
      front: clamp01(1 - frontShift),
      ambient: ambientScore,
      level: clamp01(1 - levelDevDb / (2 * LEVEL_LIMIT_DB)),
      angle: clamp01(1 - blurRatio / 2),
    }
    return {
      ...q,
      score: WEIGHTS.front * q.front + WEIGHTS.level * q.level + WEIGHTS.angle * q.angle + WEIGHTS.ambient * q.ambient,
      margin: Math.min(1 - frontDelayMs / PRECEDENCE_MS, 1 - levelDevDb / LEVEL_LIMIT_DB, 1 - blurRatio),
      frontDelayMs,
      levelDevDb,
      angleExcessDeg,
    }
  }
}

export interface QualityGrid {
  /** Lewy przód siatki w układzie lokalnym [m] */
  fwd0: number
  right0: number
  step: number
  /** Liczba węzłów wzdłuż right / fwd */
  cols: number
  rows: number
  score: Float32Array
  margin: Float32Array
  /** 1, gdy węzeł leży wewnątrz wielokąta głośników na wysokości uszu */
  inside: Uint8Array
  validArea: number
  validWidth: number
  validDepth: number
}

/** Siatka ocen na obszarze wyznaczonym przez głośniki na wysokości uszu. */
export function computeGrid(layout: Layout, sources: Source[], calibrated: boolean, visible: (fwd: number, right: number) => boolean = () => true, step = 0.05): QualityGrid {
  const evaluate = createEvaluator(layout, sources, calibrated)
  const hull = sources
    .filter((s) => s.def.kind === 'bed')
    .map((s) => s.pos)
    .sort((a, b) => Math.atan2(a.right, a.fwd) - Math.atan2(b.right, b.fwd))
  const fs = hull.map((p) => p.fwd)
  const rs = hull.map((p) => p.right)
  // Siatka wyrównana do punktu odsłuchu, żeby (0,0) był jej węzłem.
  const fwd0 = Math.floor(Math.min(...fs) / step) * step
  const right0 = Math.floor(Math.min(...rs) / step) * step
  const rows = Math.round((Math.ceil(Math.max(...fs) / step) * step - fwd0) / step) + 1
  const cols = Math.round((Math.ceil(Math.max(...rs) / step) * step - right0) / step) + 1
  const score = new Float32Array(rows * cols)
  const margin = new Float32Array(rows * cols).fill(-1)
  const inside = new Uint8Array(rows * cols)
  let valid = 0
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const f = fwd0 + j * step
      const r = right0 + i * step
      if (!pointInPolygon(f, r, hull) || !visible(f, r)) continue
      const k = j * cols + i
      const q = evaluate(f, r)
      inside[k] = 1
      score[k] = q.score
      margin[k] = q.margin
      if (q.margin > 0) valid++
    }
  }
  // Rozmiar obszaru mierzony wzdłuż osi przechodzących przez punkt odsłuchu.
  const extent = (df: number, dr: number) => {
    let d = 0
    while (d < 5 && visible(df * (d + 0.01), dr * (d + 0.01)) && evaluate(df * (d + 0.01), dr * (d + 0.01)).margin > 0) d += 0.01
    return d
  }
  return {
    fwd0, right0, step, cols, rows, score, margin, inside,
    validArea: valid * step * step,
    validWidth: extent(0, 1) + extent(0, -1),
    validDepth: extent(1, 0) + extent(-1, 0),
  }
}

function pointInPolygon(f: number, r: number, poly: Local[]) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.right > r !== b.right > r && f < ((b.fwd - a.fwd) * (r - a.right)) / (b.right - a.right) + a.fwd) hit = !hit
  }
  return hit
}

/** Odcinki izolinii margin = 0 (marching squares), w metrach układu lokalnego. */
export function validContour(g: QualityGrid): [fwd: number, right: number, fwd2: number, right2: number][] {
  const out: [number, number, number, number][] = []
  const at = (i: number, j: number) => g.margin[j * g.cols + i]
  for (let j = 0; j < g.rows - 1; j++) {
    for (let i = 0; i < g.cols - 1; i++) {
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const
      const pts: [number, number][] = []
      for (let e = 0; e < 4; e++) {
        const [i1, j1] = corners[e]
        const [i2, j2] = corners[(e + 1) % 4]
        const a = at(i1, j1)
        const b = at(i2, j2)
        if (a > 0 === b > 0) continue
        const t = a / (a - b)
        pts.push([g.fwd0 + (j1 + (j2 - j1) * t) * g.step, g.right0 + (i1 + (i2 - i1) * t) * g.step])
      }
      for (let p = 0; p + 1 < pts.length; p += 2) out.push([...pts[p], ...pts[p + 1]])
    }
  }
  return out
}

export interface SpeakerReadout {
  def: SpeakerDef
  /** Azymut lub elewacja w konwencji Dolby (bez znaku strony) */
  angle: number | null
  range: [number, number] | null
  distance: number
  /** Opóźnienie i korekta poziomu do ustawienia w amplitunerze */
  delayMs: number
  trimDb: number
  /** Kąt od pionu, pod jakim głośnik sufitowy „widzi” słuchacza */
  offAxisDeg: number | null
}

export function speakerReadouts(sources: Source[]): SpeakerReadout[] {
  const main = sources.filter((s) => s.def.kind !== 'sub')
  const far = Math.max(...main.map((s) => distance3(s.pos)))
  return sources.map(({ def, pos }) => {
    const distance = distance3(pos)
    const isSub = def.kind === 'sub'
    return {
      def,
      angle:
        def.kind === 'bed' ? Math.abs(toDeg(Math.atan2(pos.right, pos.fwd)))
        : def.kind === 'top' ? toDeg(Math.atan2(pos.up, pos.fwd))
        : null,
      range:
        def.kind === 'bed' ? [def.azimuth.min, def.azimuth.max]
        : def.kind === 'top' ? [def.elevation.min, def.elevation.max]
        : null,
      distance,
      delayMs: isSub ? 0 : ((far - distance) / SPEED_OF_SOUND) * 1000,
      trimDb: isSub ? 0 : 20 * Math.log10(distance / far),
      offAxisDeg: def.kind === 'top' ? toDeg(Math.atan2(Math.hypot(pos.fwd, pos.right), pos.up)) : null,
    }
  })
}

/** Odchylenie kierunku układu od kierunku na telewizor [°]. */
export const headingError = (heading: number, toTv: number) => Math.abs(wrapDeg(toDeg(heading - toTv)))
export const rotateHeading = (base: number, steps: number) => base + toRad(45 * steps)
