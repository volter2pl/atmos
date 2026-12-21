import type { Point } from './geometry'
import { hasCenter } from './coverage'
import type { Layout } from './layouts'
import { createEvaluator, SHIFT_NOTICE_MS, type Level, type PartId, type Quality, type Source } from './model'
import { ceilingOf, ENABLED, imageSource } from './reflection'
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
/** W muzyce stereo poziom mówi, gdzie słychać wokal, a nie czy muzyka brzmi dobrze. Dopiero 1 znaczy: lepiej tu nie siadać. */
export const STAGE_LEVEL_NAME: Record<Level, string> = { 4: 'Wokal pośrodku', 3: 'Wokal trochę z boku', 2: 'Wokal przy bliższym głośniku', 1: 'Dominuje bliski głośnik' }
export const levelNames = (stereo?: boolean) => (stereo ? STAGE_LEVEL_NAME : LEVEL_NAME)
export const ratingOf = (q: Quality) => levelNames(q.parts.stage !== undefined)[q.level]
export const PART_NAME: Record<PartId, string> = {
  dialog: 'Dialogi przy ekranie', stage: 'Scena stereo', screen: 'Dźwięk z przodu', surround: 'Otoczenie', top: 'Sufit', reflection: 'Odbicie od sufitu',
}
/** Kolejność wyświetlania */
export const PARTS: PartId[] = ['dialog', 'stage', 'screen', 'surround', 'top', 'reflection']

const num = (v: number, d = 1) => v.toLocaleString('pl', { minimumFractionDigits: d, maximumFractionDigits: d })

/** Część, która wyznacza ocenę; przy remisie ta, którą najłatwiej poprawić. */
export const weakestPart = (q: Quality): PartId =>
  (['surround', 'top', 'reflection', 'stage', 'screen', 'dialog'] as const).find((id) => q.parts[id]?.level === q.level)!

/** Dlaczego ocena nie jest najwyższa. */
export function reason(q: Quality): string {
  if (q.level === 4) {
    if (q.parts.stage?.issue === 'narrow') return `Wokal słychać pośrodku, ale L i R widać stąd pod kątem ${num(q.parts.stage.width!, 0)}°, więc scena jest wąska (zalecane 60°).`
    if (q.parts.stage) return 'Wokal słychać pośrodku, między głośnikami L i R.'
    return q.frontDelayMs >= SHIFT_NOTICE_MS
      ? 'Dialogi zostają przy ekranie, ale część dźwięków z przodu słychać z bliższego głośnika.'
      : 'Głośniki są tu dobrze wyrównane.'
  }
  const id = weakestPart(q)
  const part = q.parts[id]!
  if (id === 'stage') {
    if (part.collapsed) return `Wokal i wszystko, co nagrano pośrodku, słychać tu tylko z głośnika ${part.speaker!.label}. Dźwięki nagrane w jednym kanale zostają po swojej stronie.`
    return `Wokal i środek sceny słychać tu ${num(part.value, 0)}° bliżej głośnika ${part.speaker!.label}.`
  }
  if (id === 'dialog' && part.phantom) {
    if (part.collapsed) return `Bez głośnika centralnego głos słychać tu tylko z głośnika ${part.speaker!.label}, ${num(part.value, 0)}° obok obrazu.`
    return `Bez głośnika centralnego głos powstaje między L i R. Tu słychać go ${num(part.value, 0)}° obok obrazu${part.speaker ? `, bliżej głośnika ${part.speaker.label}` : ''}.`
  }
  if (id === 'dialog') return `Głos z głośnika centralnego słychać ${num(part.value, 0)}° obok obrazu.`
  if (id === 'reflection') {
    const who = part.speaker!.name
    return part.value < 0
      ? `${who}: dźwięk prosto z głośnika jest tu głośniejszy od odbicia, więc efekt sufitu słychać z wysokości głośnika.`
      : `${who}: odbicie od sufitu przewyższa dźwięk prosto z głośnika tylko o ${num(part.value)} dB, więc dźwięk z góry jest częściowo ściągnięty w dół.`
  }
  if (part.issue === 'side') return id === 'top' ? 'Głośniki sufitowe słychać tylko z jednej strony.' : 'Lewy i prawy surround słychać z tej samej strony.'
  if (part.issue === 'front') return 'Surround słychać bardziej z przodu niż z boku.'
  return `${part.loudest!.name} gra tu głośniej od pozostałych (różnica ${num(part.value)} dB).`
}

interface Setup {
  layout: Layout
  sources: Source[]
  calibrated: boolean
  tv: { fwd: number; right: number } | null
  segments: Segment[]
  /** Wysokość uszu nad podłogą [m]; potrzebna do granicy „połowa ściany” dla Atmos Enabled */
  ear?: number
}
const MAX_SURROUND_SHIFT = 1.5 // m; dalsze odsuwanie rzadko jest możliwe w salonie – założenie

/** Najprostsza zmiana, która podnosi ocenę tego miejsca w tym samym modelu, albo null. Dla dialogów to wskazówka ogólna. */
export function suggestion({ layout, sources, calibrated, tv, segments, ear = 1.2 }: Setup, fwd: number, right: number): string | null {
  const evaluate = createEvaluator(layout, sources, calibrated, tv)
  const q = evaluate(fwd, right)
  if (q.level === 4) return null
  if (!calibrated && createEvaluator(layout, sources, true, tv)(fwd, right).level > q.level) return 'Skalibruj amplituner w głównym miejscu.'

  const weak = weakestPart(q)
  const far = Math.hypot(fwd, right)
  const closer = () => {
    for (let cm = 5; cm < far * 100; cm += 5) {
      const k = 1 - cm / 100 / far
      if (evaluate(fwd * k, right * k).level > q.level) return `Przesuń to miejsce o ${cm} cm w stronę głównego.`
    }
    return null
  }
  if (layout.stereo) return closer() ?? 'Ustaw L i R w równej odległości od tego miejsca.'
  if (weak === 'dialog' && !hasCenter(layout)) {
    return `${closer() ?? 'Ustaw telewizor i miejsce na osi zestawu, w połowie drogi między L i R.'} Głośnik centralny przy telewizorze utrzymałby głos przy ekranie także tutaj.`
  }
  if (weak === 'dialog') return 'Ustaw głośnik centralny przy telewizorze.'
  if (weak === 'reflection') {
    // Wyżej postawiony przetwornik mniej świeci prosto w uszy (Dolby: na wysokości uszu albo trochę wyżej,
    // ale nie wyżej niż połowa ściany).
    const mods = sources.filter((s) => s.image)
    const h = ceilingOf(mods[0].pos, mods[0].image!)
    const limit = ENABLED.maxWallFraction * (h + ear) - ear
    const start = Math.max(...mods.map((s) => s.pos.up))
    for (let cm = Math.round(start * 100) + 5; cm <= limit * 100 + 1e-6; cm += 5) {
      const raised = sources.map((s) => (s.image ? { ...s, pos: { ...s.pos, up: cm / 100 }, image: imageSource({ ...s.pos, up: cm / 100 }, h) } : s))
      if (createEvaluator(layout, raised, calibrated, tv)(fwd, right).level > q.level)
        return `Postaw głośniki Atmos Enabled wyżej: przetwornik ${num(ear + cm / 100, 2)} m nad podłogą, ${cm} cm nad uszami (Dolby: nie wyżej niż połowa ściany).`
    }
  }
  const isSurround = (s: Source) => s.def.kind === 'bed' && !layout.frontPairs.flat().includes(s.def.id)
  const weakest = q.parts.reflection?.speaker
  // Z bliska przeciek zagłusza odbicie, więc odsunięcie surroundu pomaga też modułowi, który na nim stoi.
  const nearModule = weak === 'reflection' && weakest?.kind === 'reflected' && sources.some((s) => isSurround(s) && s.def.id === weakest.host)
  if (weak === 'surround' || nearModule) {
    const surrounds = sources.filter(isSurround)
    const ids = surrounds.map((s) => s.def.id)
    // Moduły Atmos Enabled stojące na surroundach jadą razem z nimi.
    const carried = (s: Source) => isSurround(s) || (s.def.kind === 'reflected' && ids.includes(s.def.host))
    const start = Math.min(...surrounds.map((s) => Math.hypot(s.pos.fwd, s.pos.right)))
    // Dziesiąte części metra, bo tyle pokazujemy w podpowiedzi.
    for (let k = Math.floor(start * 10) + 1; k <= (start + MAX_SURROUND_SHIFT) * 10; k++) {
      const moved = sources.map((s) => {
        const d = Math.hypot(s.pos.fwd, s.pos.right)
        const f = Math.max(1, k / 10 / d)
        if (!carried(s)) return s
        const pos = { ...s.pos, fwd: s.pos.fwd * f, right: s.pos.right * f }
        return s.image ? { ...s, pos, image: imageSource(pos, ceilingOf(s.pos, s.image)) } : { ...s, pos }
      })
      if (moved.some((s) => isSurround(s) && isBlocked(s.pos, segments))) break
      if (createEvaluator(layout, moved, calibrated, tv)(fwd, right).level > q.level)
        return `Odsuń surroundy (${surrounds.map((s) => s.def.label).join(', ')}) na ${num(k / 10)} m od głównego miejsca.`
    }
  }
  // RP22 4.1.4: przy miejscach pod tylną ścianą surroundy tylne grają tuż przy uszach; wtedy lepszy jest układ 5.1.
  const loud = q.parts.surround?.loudest
  const back = weak === 'surround' && loud?.kind === 'bed' && loud.back
    ? `Surround tylny ${loud.label} jest tu za blisko. Gdy miejsca nie da się odsunąć od tylnej ściany, RP22 zaleca układ bez surroundów tylnych, np. 5.1.2.`
    : null
  return closer() ?? back
}
