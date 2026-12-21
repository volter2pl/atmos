import { toDeg, wrapDeg } from './geometry'
import type { Layout } from './layouts'
import type { Level, Source } from './model'

/**
 * Otoczenie widziane z jednego miejsca: kierunki głośników na wysokości uszu i przerwy między nimi.
 * CEDIA/CTA-RP22, parametr 5: największy kąt między sąsiednimi głośnikami, mierzony z każdego miejsca osobno.
 * To osobna skala: nie wchodzi do oceny miejsca ani do mapy (te mówią, czy odsłuch jest równy). Opis: docs/akustyka.md, część 9.
 */

/** Największa przerwa dla poziomów 4, 3 i 2 RP22 (parametr 5) [°]; poziom 1 nie ma wymagania. */
export const RING_GAP_DEG = { 4: 50, 3: 60, 2: 80 } as const

export interface RingGap {
  /** Kierunki brzegów przerwy względem kierunku patrzenia [°]: 0 = przód, dodatnie w prawo; to = from + width (może przekroczyć 180) */
  from: number
  to: number
  width: number
  /** Głośniki na brzegach przerwy, w kolejności zgodnej ze wskazówkami zegara */
  between: [string, string]
}

export interface SeatRing {
  /** Kierunek patrzenia w układzie słuchacza [°]: 0 = oś zestawu, dodatnie w prawo; patrzymy na miejsce głośnika centralnego na osi */
  facing: number
  /** Kierunki głośników względem kierunku patrzenia [°], rosnąco */
  speakers: { id: string; bearing: number }[]
  /** Przerwy po kolei, zgodnie ze wskazówkami zegara, zaczynając od głośnika najbliżej przodu */
  gaps: RingGap[]
  /** Największa przerwa [°] */
  largest: number
  /** Poziom RP22 dla parametru 5 na tym miejscu: 4–2, a 1 = przerwa ponad 80° */
  level: Level
}

export const ringLevel = (largest: number): Level =>
  largest <= RING_GAP_DEG[4] ? 4 : largest <= RING_GAP_DEG[3] ? 3 : largest <= RING_GAP_DEG[2] ? 2 : 1

/**
 * Otoczenie z miejsca (fwd, right). layout i sources z playing(): w trybie muzyki stereo pierścienia nie ma (null),
 * bo grają tylko L i R. Kierunek patrzenia jak w ocenie miejsca: na głośnik centralny albo środek między L i R.
 */
export function seatRing(layout: Layout, sources: Source[], fwd: number, right: number): SeatRing | null {
  if (layout.stereo) return null
  const beds = sources.filter((s) => s.def.kind === 'bed')
  if (beds.length < 2) return null
  // Jak w createEvaluator: miejsce głośnika centralnego (albo środka L–R) rzutowane na oś zestawu.
  const c = beds.find((s) => s.def.id === 'C')?.pos
  const [l, r] = ['L', 'R'].map((id) => beds.find((s) => s.def.id === id)?.pos)
  const centerFwd = c?.fwd ?? (l && r ? (l.fwd + r.fwd) / 2 : fwd + 1)
  const facing = toDeg(Math.atan2(-right, centerFwd - fwd))
  const speakers = beds
    .map((s) => ({ id: s.def.id, bearing: wrapDeg(toDeg(Math.atan2(s.pos.right - right, s.pos.fwd - fwd)) - facing) }))
    .sort((a, b) => a.bearing - b.bearing)
  // Zaczynamy od głośnika najbliżej przodu, żeby kolejność przerw była czytelna (przód → prawo → tył → lewo).
  const start = speakers.reduce((best, s, i) => (Math.abs(s.bearing) < Math.abs(speakers[best].bearing) ? i : best), 0)
  const ordered = [...speakers.slice(start), ...speakers.slice(0, start)]
  const gaps = ordered.map((a, i) => {
    const b = ordered[(i + 1) % ordered.length]
    const width = ((b.bearing - a.bearing) % 360 + 360) % 360 || 360
    return { from: a.bearing, to: a.bearing + width, width, between: [a.id, b.id] as [string, string] }
  })
  const largest = Math.max(...gaps.map((g) => g.width))
  return { facing, speakers, gaps, largest, level: ringLevel(largest) }
}

/** Kierunek środka przerwy słowami, względem patrzenia: „z tyłu po lewej” itd. */
export function directionName(deg: number): string {
  const a = wrapDeg(deg)
  const abs = Math.abs(a)
  const side = a > 0 ? 'po prawej' : 'po lewej'
  if (abs <= 22.5) return 'z przodu'
  if (abs >= 157.5) return 'z tyłu'
  if (abs < 67.5) return `z przodu ${side}`
  if (abs <= 112.5) return a > 0 ? 'z prawej' : 'z lewej'
  return `z tyłu ${side}`
}
