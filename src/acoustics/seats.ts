import type { Point } from './geometry'
import type { Layout } from './layouts'
import { createEvaluator, SHIFT_NOTICE_MS, type Level, type PartId, type Quality, type Source } from './model'
import { isBlocked, type Segment } from './walls'

/** Miejsce domownika na planie. */
export interface Person {
  id: number
  /** Puste = „Osoba N” */
  name: string
  at: Point
}
export const NAME_LENGTH = 30
/** Odstęp między osobami na kanapie [m] – założenie */
export const PERSON_SPACING = 0.6
export const personName = (p: Person) => p.name.trim() || `Osoba ${p.id}`

export const LEVEL_NAME: Record<Level, string> = { 4: 'Bardzo dobrze', 3: 'Dobrze', 2: 'Słabiej', 1: 'Dominuje bliski głośnik' }
export const PART_NAME: Record<PartId, string> = { dialog: 'Dialogi przy ekranie', screen: 'Dźwięk z przodu', surround: 'Otoczenie', top: 'Sufit' }
/** Kolejność wyświetlania */
export const PARTS: PartId[] = ['dialog', 'screen', 'surround', 'top']

const num = (v: number, d = 1) => v.toLocaleString('pl', { minimumFractionDigits: d, maximumFractionDigits: d })

/** Część, która wyznacza ocenę; przy remisie ta, którą najłatwiej poprawić. */
export const weakestPart = (q: Quality): PartId =>
  (['surround', 'top', 'screen', 'dialog'] as const).find((id) => q.parts[id]?.level === q.level)!

/** Dlaczego ocena nie jest najwyższa. */
export function reason(q: Quality): string {
  if (q.level === 4) {
    return q.frontDelayMs >= SHIFT_NOTICE_MS
      ? 'Dialogi zostają przy ekranie, ale część dźwięków z przodu słychać z bliższego głośnika.'
      : 'Głośniki są tu dobrze wyrównane.'
  }
  const id = weakestPart(q)
  const part = q.parts[id]!
  if (id === 'dialog') return `Głos z głośnika centralnego słychać ${num(part.value, 0)}° obok obrazu.`
  if (part.issue === 'side') return id === 'top' ? 'Głośniki sufitowe słychać tylko z jednej strony.' : 'Oba surroundy słychać z tej samej strony.'
  if (part.issue === 'front') return 'Surround słychać bardziej z przodu niż z boku.'
  return `${part.loudest!.name} gra tu głośniej od pozostałych (różnica ${num(part.value)} dB).`
}

interface Setup {
  layout: Layout
  sources: Source[]
  calibrated: boolean
  tv: { fwd: number; right: number } | null
  segments: Segment[]
}
const MAX_SURROUND_SHIFT = 1.5 // m; dalsze odsuwanie rzadko jest możliwe w salonie – założenie

/** Najprostsza zmiana, która podnosi ocenę tego miejsca w tym samym modelu, albo null. Dla dialogów to wskazówka ogólna. */
export function suggestion({ layout, sources, calibrated, tv, segments }: Setup, fwd: number, right: number): string | null {
  const evaluate = createEvaluator(layout, sources, calibrated, tv)
  const q = evaluate(fwd, right)
  if (q.level === 4) return null
  if (!calibrated && createEvaluator(layout, sources, true, tv)(fwd, right).level > q.level) return 'Skalibruj amplituner w głównym miejscu.'

  const weak = weakestPart(q)
  if (weak === 'dialog') return 'Ustaw głośnik centralny przy telewizorze.'
  if (weak === 'surround') {
    const isSurround = (s: Source) => s.def.kind === 'bed' && !layout.frontPairs.flat().includes(s.def.id)
    const surrounds = sources.filter(isSurround)
    const start = Math.min(...surrounds.map((s) => Math.hypot(s.pos.fwd, s.pos.right)))
    // Dziesiąte części metra, bo tyle pokazujemy w podpowiedzi.
    for (let k = Math.floor(start * 10) + 1; k <= (start + MAX_SURROUND_SHIFT) * 10; k++) {
      const moved = sources.map((s) => {
        const d = Math.hypot(s.pos.fwd, s.pos.right)
        const f = Math.max(1, k / 10 / d)
        return isSurround(s) ? { ...s, pos: { ...s.pos, fwd: s.pos.fwd * f, right: s.pos.right * f } } : s
      })
      if (moved.some((s) => isSurround(s) && isBlocked(s.pos, segments))) break
      if (createEvaluator(layout, moved, calibrated, tv)(fwd, right).level > q.level)
        return `Odsuń surroundy (${surrounds.map((s) => s.def.label).join(', ')}) na ${num(k / 10)} m od głównego miejsca.`
    }
  }
  const far = Math.hypot(fwd, right)
  for (let cm = 5; cm < far * 100; cm += 5) {
    const k = 1 - cm / 100 / far
    if (evaluate(fwd * k, right * k).level > q.level) return `Przesuń to miejsce o ${cm} cm w stronę głównego.`
  }
  return null
}
