import type { AngleRange, BedDef, Layout, SpeakerDef } from './layouts'
import { ENABLED } from './reflection'

/**
 * Układ lokalny słuchacza [m]: początek w punkcie odsłuchu na wysokości uszu,
 * fwd = kierunek patrzenia, right = prawa strona słuchacza, up = w górę.
 */
export interface Local {
  fwd: number
  right: number
  up: number
}
export interface Point {
  x: number
  y: number
}

/** Pozycję trzymamy w kątach, więc zmiana wysokości sufitu nie łamie zaleceń. */
export type Placement =
  | { kind: 'bed'; azimuth: number; distance: number }
  | { kind: 'top'; elevation: number; lateral: number }
  /** Atmos Enabled: pozycja względem słuchacza, up = wysokość przetwornika nad uszami */
  | { kind: 'reflected'; fwd: number; right: number; up: number }
  | { kind: 'sub'; fwd: number; right: number }
export type Placements = Record<string, Placement>

/** Minimalna odległość od słuchacza i od osi – ograniczenia techniczne, nie wytyczne Dolby. */
export const MIN_DISTANCE = 0.5
export const MAX_DISTANCE = 15
export const MIN_LATERAL = 0.2

const RAD = Math.PI / 180
export const toRad = (d: number) => d * RAD
export const toDeg = (r: number) => r / RAD
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** Sprowadza kąt do (-180, 180]. */
export const wrapDeg = (a: number) => {
  const w = ((a % 360) + 360) % 360
  return w > 180 ? w - 360 : w
}

/** Wysokość głośników sufitowych nad uszami. */
export const heightAboveEars = (ceiling: number, ear: number) => Math.max(0.3, ceiling - ear)

export function placementToLocal(p: Placement, h: number): Local {
  switch (p.kind) {
    case 'bed':
      return { fwd: p.distance * Math.cos(toRad(p.azimuth)), right: p.distance * Math.sin(toRad(p.azimuth)), up: 0 }
    case 'top':
      return { fwd: h / Math.tan(toRad(p.elevation)), right: p.lateral, up: h }
    case 'reflected':
      return { fwd: p.fwd, right: p.right, up: p.up }
    case 'sub':
      return { fwd: p.fwd, right: p.right, up: 0 }
  }
}

/** Moduł Atmos Enabled stoi na swoim głośniku albo najwyżej ENABLED.hostMax od niego (Dolby). */
function constrainReflected(host: Placement | undefined, fwd: number, right: number, up: number, h: number): Placement {
  if (!host) return { kind: 'reflected', fwd, right, up }
  const c = placementToLocal(host, h)
  const d = Math.hypot(fwd - c.fwd, right - c.right)
  const k = d > ENABLED.hostMax ? ENABLED.hostMax / d : 1
  let f = c.fwd + (fwd - c.fwd) * k
  let r = c.right + (right - c.right) * k
  const l = Math.hypot(f, r)
  if (l < MIN_DISTANCE) [f, r] = l > 1e-9 ? [(f / l) * MIN_DISTANCE, (r / l) * MIN_DISTANCE] : [c.fwd, c.right]
  return { kind: 'reflected', fwd: f, right: r, up }
}

/** Kąty, w których można postawić głośnik: zakres Dolby, a dla centralnego także odsunięcie w stronę telewizora. */
export const reach = (def: BedDef): Pick<AngleRange, 'min' | 'max'> =>
  def.offset ? { min: -def.offset, max: def.offset } : def.azimuth

/** Wzorzec jest punktem odniesienia; min/max obejmują już dopuszczalne odstępstwa. */
export const idealAngle = (def: SpeakerDef): number | null =>
  def.kind === 'bed' ? def.azimuth.ideal : def.kind === 'top' ? def.elevation.ideal : null

/** Przecięcie wzorca kąta bocznego z linią prowadzoną od faktycznej pozycji L/R. */
export function topReference(def: SpeakerDef, frontRight: number | undefined, h: number) {
  if (def.kind !== 'top' || frontRight === undefined) return null
  return {
    referenceSpeaker: def.side < 0 ? 'L' as const : 'R' as const,
    fwd: h / Math.tan(toRad(def.elevation.ideal)), right: frontRight,
  }
}

export function topReferenceOf(def: SpeakerDef, placements: Placements, h: number) {
  const front = placements[def.side < 0 ? 'L' : 'R']
  return topReference(def, front?.kind === 'bed' ? placementToLocal(front, h).right : undefined, h)
}

/** Dwa niezależne przyciągania myszy. toleranceM to zasięg chwytania, nie tolerancja montażowa Dolby. */
export function snapReference(def: SpeakerDef, placements: Placements, fwd: number, right: number, h: number, toleranceM: number) {
  const target = snapIdeal(def, fwd, right, h)
  const ref = topReferenceOf(def, placements, h)
  return ref && Math.abs(right - ref.right) <= toleranceM ? { ...target, right: ref.right } : target
}

/** Przyciąganie przy przeciąganiu; zachowuje promień dla bed i rozstaw boczny dla top. */
export function snapIdeal(def: SpeakerDef, fwd: number, right: number, h: number, toleranceDeg = 2): { fwd: number; right: number } {
  const ideal = idealAngle(def)
  if (ideal === null) return { fwd, right }
  if (def.kind === 'top') {
    const angle = toDeg(Math.atan2(h, fwd))
    return Math.abs(angle - ideal) <= toleranceDeg ? { fwd: h / Math.tan(toRad(ideal)), right } : { fwd, right }
  }
  const target = ideal * (def.side || 1)
  const angle = toDeg(Math.atan2(right, fwd))
  if (Math.abs(wrapDeg(angle - target)) > toleranceDeg) return { fwd, right }
  const distance = Math.hypot(fwd, right)
  return { fwd: distance * Math.cos(toRad(target)), right: distance * Math.sin(toRad(target)) }
}

/**
 * Przyciąganie głośnika centralnego przy przeciąganiu: do środka telewizora albo do osi zestawu [m w bok od osi].
 * Obie linie są prostopadłe do ekranu; gdy telewizor wisi na wprost, to ta sama linia.
 */
export function snapCenter(right: number, tvRight: number | null, tolerance: number): number {
  const [best] = [0, ...(tvRight === null ? [] : [tvRight])].sort((a, b) => Math.abs(a - right) - Math.abs(b - right))
  return Math.abs(best - right) <= tolerance ? best : right
}

/**
 * Najbliższa dozwolona pozycja dla wskazanego punktu. To tu blokujemy wyjście poza kąty Dolby.
 * placements są potrzebne tylko modułom Atmos Enabled (pozycja głośnika, na którym stoją, i ich wysokość).
 */
export function constrain(def: SpeakerDef, fwd: number, right: number, h: number, placements: Placements = {}): Placement {
  if (def.kind === 'sub') return { kind: 'sub', fwd, right }
  if (def.kind === 'reflected') {
    const cur = placements[def.id]
    return constrainReflected(placements[def.host], fwd, right, cur?.kind === 'reflected' ? cur.up : 0, h)
  }

  if (def.kind === 'top') {
    const elevation = clamp(toDeg(Math.atan2(h, fwd)), def.elevation.min, def.elevation.max)
    return { kind: 'top', elevation, lateral: def.side * clamp(def.side * right, MIN_LATERAL, MAX_DISTANCE) }
  }

  const { min, max } = reach(def)
  const sign = def.side || 1
  const raw = toDeg(Math.atan2(right, fwd)) * sign
  const r = Math.hypot(fwd, right)
  let azimuth = raw
  let distance = r
  if (raw < min || raw > max) {
    azimuth = Math.abs(wrapDeg(raw - min)) <= Math.abs(wrapDeg(raw - max)) ? min : max
    // rzut na promień graniczny: głośnik „ślizga się” po granicy za kursorem
    distance = r * Math.cos(toRad(wrapDeg(raw - azimuth)))
  }
  return { kind: 'bed', azimuth: azimuth * sign, distance: clamp(distance, MIN_DISTANCE, MAX_DISTANCE) }
}

export function mirrorPlacement(p: Placement): Placement {
  switch (p.kind) {
    case 'bed':
      return { ...p, azimuth: -p.azimuth }
    case 'top':
      return { ...p, lateral: -p.lateral }
    case 'reflected':
      return { ...p, right: -p.right }
    case 'sub':
      return { ...p, right: -p.right }
  }
}

export function movePlacement(
  layout: Layout, placements: Placements, id: string, fwd: number, right: number, h: number, symmetric: boolean,
): Placements {
  const def = layout.speakers.find((s) => s.id === id)
  if (!def) return placements
  const next = constrain(def, fwd, right, h, placements)
  const out = { ...placements, [id]: next }
  if (symmetric && def.mirror) {
    const m = layout.speakers.find((s) => s.id === def.mirror)
    // Moduł Atmos Enabled odbijamy, ale pilnujemy też odległości od jego własnego głośnika.
    out[def.mirror] = m?.kind === 'reflected' && next.kind === 'reflected'
      ? { ...constrain(m, next.fwd, -next.right, h, placements), up: next.up } as Placement
      : mirrorPlacement(next)
  }
  carryModules(layout, placements, out, h, [id, ...(symmetric && def.mirror ? [def.mirror] : [])])
  // Głośniki sufitowe tej samej strony trzymają wspólną linię równoległą do osi telewizora.
  if (symmetric && next.kind === 'top') {
    for (const s of layout.speakers) {
      const p = out[s.id]
      if (p?.kind === 'top') out[s.id] = { ...p, lateral: s.side * Math.abs(next.lateral) }
    }
  }
  return out
}

/**
 * Moduły Atmos Enabled jadą razem z głośnikiem, na którym stoją: przesuwamy je o tyle samo co głośnik
 * i pilnujemy odległości od niego. `skip` – moduły przesunięte ręcznie w tym kroku. Zmienia `after`.
 */
export function carryModules(layout: Layout, before: Placements, after: Placements, h: number, skip: string[] = []) {
  for (const s of layout.speakers) {
    const p = after[s.id]
    if (s.kind !== 'reflected' || p?.kind !== 'reflected' || skip.includes(s.id)) continue
    const [a, b] = [before[s.host], after[s.host]]
    if (!a || !b || a === b) continue
    const [la, lb] = [placementToLocal(a, h), placementToLocal(b, h)]
    after[s.id] = constrainReflected(b, p.fwd + lb.fwd - la.fwd, p.right + lb.right - la.right, p.up, h)
  }
}

/** Głośniki zintegrowane: przetwornik Atmos Enabled stoi dokładnie na swoim głośniku. */
export function snapModules(layout: Layout, placements: Placements, h: number): Placements {
  const out = { ...placements }
  for (const s of layout.speakers) {
    const p = out[s.id]
    if (s.kind !== 'reflected' || p?.kind !== 'reflected' || !out[s.host]) continue
    const host = placementToLocal(out[s.host], h)
    out[s.id] = { ...p, fwd: host.fwd, right: host.right }
  }
  return out
}

/** Ustawia wysokość przetwornika nad uszami modułom Atmos Enabled (wszystkim albo jednemu i przy symetrii jego parze). */
export function setModuleHeight(layout: Layout, placements: Placements, up: number, id: string | null, symmetric: boolean): Placements {
  const def = id ? layout.speakers.find((s) => s.id === id) : undefined
  const ids = id ? [id, ...(symmetric && def?.mirror ? [def.mirror] : [])] : layout.speakers.map((s) => s.id)
  const out = { ...placements }
  for (const k of ids) {
    const p = out[k]
    if (p?.kind === 'reflected') out[k] = { ...p, up }
  }
  return out
}

/**
 * Ustawienie startowe: kąty zalecane, głośniki równo odległe od słuchacza (zalecenie Dolby),
 * sufitowe w linii z przednimi L/R – tak jak na kartach Dolby. Moduły Atmos Enabled stoją na swoich głośnikach,
 * z przetwornikiem na wysokości uszu (Dolby: na wysokości uszu albo trochę wyżej).
 */
export function defaultPlacements(layout: Layout, distance: number): Placements {
  const d = clamp(distance, 1, MAX_DISTANCE)
  const front = layout.speakers.find((s) => s.id === 'L')
  const frontAngle = front?.kind === 'bed' ? front.azimuth.ideal : 26
  const lateral = d * Math.sin(toRad(frontAngle))
  const out: Placements = Object.fromEntries(
    layout.speakers.flatMap((s): [string, Placement][] => {
      if (s.kind === 'bed') return [[s.id, { kind: 'bed', azimuth: s.azimuth.ideal * (s.side || 1), distance: d }]]
      if (s.kind === 'top') return [[s.id, { kind: 'top', elevation: s.elevation.ideal, lateral: s.side * lateral }]]
      if (s.kind === 'sub') return [[s.id, { kind: 'sub', fwd: d * 0.97, right: -lateral * 0.6 }]]
      return []
    }),
  )
  for (const s of layout.speakers) {
    if (s.kind !== 'reflected' || !out[s.host]) continue
    const host = placementToLocal(out[s.host], 0)
    out[s.id] = { kind: 'reflected', fwd: host.fwd, right: host.right, up: 0 }
  }
  return out
}

/**
 * Odkłada ustawienie głośników przy zmianie układu, żeby wróciły na miejsce razem ze swoim systemem.
 * Moduły Atmos Enabled zapisujemy względem głośnika, na którym stoją: mógł się w międzyczasie przesunąć.
 */
export function parkPlacements(layout: Layout, placements: Placements, parked: Placements, h: number): Placements {
  const out = { ...parked }
  for (const def of layout.speakers) {
    const p = placements[def.id]
    if (!p) continue
    if (def.kind !== 'reflected' || p.kind !== 'reflected') { out[def.id] = p; continue }
    const host = placementToLocal(placements[def.host], h)
    out[def.id] = { ...p, fwd: p.fwd - host.fwd, right: p.right - host.right }
  }
  return out
}

/**
 * Ustawienie po zmianie układu. Głośniki, które są w obu układach, zostają na miejscu; te, które już kiedyś stały
 * (parked z parkPlacements), wracają tam; pozostałe (`added`) biorą ustawienie zalecane `fresh`, a nowe sufitowe przesuwają się
 * w bok razem z L/R i przy symetrii trzymają linię sufitowych, które zostały.
 * `previous` to ustawienie zalecane poprzedniego układu: głośnik, którego nikt nie ruszył, bierze zalecane w nowym. Ten sam
 * głośnik może mieć tam inny wzorzec (Ls: 115° w 5.1, 100° w 7.1), a przycięcie do granicy zakresu nie byłoby już zaleceniem.
 */
export function carryPlacements(
  layout: Layout, current: Placements, parked: Placements, fresh: Placements, h: number, symmetric: boolean, previous: Placements = {},
): { placements: Placements; added: string[] } {
  const out: Placements = {}
  const added: string[] = []
  const right = (p: Placements, id: string) => (p[id] ? placementToLocal(p[id], h).right : 0)
  /** Ten sam głośnik może mieć w innym układzie inny zakres kątów. */
  const allowed = (def: SpeakerDef, p: Placement): Placement => {
    const at = placementToLocal(p, h)
    const next = constrain(def, at.fwd, at.right, h)
    const to = placementToLocal(next, h)
    return Math.hypot(to.fwd - at.fwd, to.right - at.right) < 1e-6 ? p : next
  }
  for (const def of layout.speakers) {
    if (def.kind === 'reflected') continue
    const p = current[def.id] ?? parked[def.id]
    if (p && samePlacement(p, previous[def.id]) && fresh[def.id]) { out[def.id] = fresh[def.id]; continue }
    if (p?.kind === def.kind) { out[def.id] = allowed(def, p); continue }
    added.push(def.id)
    out[def.id] = fresh[def.id]
  }
  const tops = layout.speakers.filter((s) => s.kind === 'top')
  const line = tops.map((s) => current[s.id]).find((p) => p?.kind === 'top')
  for (const s of tops) {
    const p = out[s.id]
    if (p.kind !== 'top') continue
    const front = s.side < 0 ? 'L' : 'R'
    if (symmetric && line?.kind === 'top') out[s.id] = { ...p, lateral: s.side * Math.abs(line.lateral) }
    else if (added.includes(s.id)) out[s.id] = { ...p, lateral: s.side * Math.max(MIN_LATERAL, s.side * (p.lateral + right(out, front) - right(fresh, front))) }
  }
  const module = Object.values({ ...parked, ...current }).find((p) => p.kind === 'reflected')
  for (const def of layout.speakers) {
    if (def.kind !== 'reflected') continue
    const [now, saved] = [current[def.id], parked[def.id]]
    if (now?.kind === 'reflected') { out[def.id] = now; continue }
    const host = placementToLocal(out[def.host], h)
    if (saved?.kind === 'reflected') out[def.id] = constrainReflected(out[def.host], host.fwd + saved.fwd, host.right + saved.right, saved.up, h)
    else out[def.id] = { kind: 'reflected', fwd: host.fwd, right: host.right, up: module?.kind === 'reflected' ? module.up : 0 }
  }
  return { placements: out, added }
}

const samePlacement = (a: Placement, b: Placement | undefined) =>
  b !== undefined && a.kind === b.kind &&
  Object.entries(a).every(([k, v]) => (typeof v === 'number' ? Math.abs(v - (b[k as keyof Placement] as unknown as number)) < 1e-9 : v === b[k as keyof Placement]))

/** Plan ma oś y w dół; heading = kąt kierunku patrzenia w układzie planu [rad]. */
export function localToPlan(l: { fwd: number; right: number }, origin: Point, heading: number, pxPerM: number): Point {
  const c = Math.cos(heading)
  const s = Math.sin(heading)
  return { x: origin.x + (l.fwd * c - l.right * s) * pxPerM, y: origin.y + (l.fwd * s + l.right * c) * pxPerM }
}
export function planToLocal(p: Point, origin: Point, heading: number, pxPerM: number) {
  const dx = (p.x - origin.x) / pxPerM
  const dy = (p.y - origin.y) / pxPerM
  const c = Math.cos(heading)
  const s = Math.sin(heading)
  return { fwd: dx * c + dy * s, right: -dx * s + dy * c }
}

/**
 * Oś zestawu: prostopadła do ściany z telewizorem, czyli kierunek z miejsca odsłuchu na telewizor [rad, jak heading]
 * zaokrąglony do pionu albo poziomu rzutu. Głośniki stoją wtedy symetrycznie względem ścian, także gdy telewizor
 * nie wisi dokładnie na wprost kanapy. Wymaga rzutu, na którym ściany pokoju są pionowe i poziome.
 * Kąt między głosem a ekranem liczy model (część oceny dialog).
 */
export function roomAxis(tv: Point, listener: Point): number {
  const exact = toDeg(Math.atan2(tv.y - listener.y, tv.x - listener.x))
  return toRad(wrapDeg(Math.round(exact / 90) * 90))
}

/** Doprowadza odcinek do pionu/poziomu, jeśli odchylenie jest mniejsze niż tolerancja. */
export function snapOrtho(from: Point, to: Point, toleranceDeg: number): Point {
  const a = toDeg(Math.atan2(to.y - from.y, to.x - from.x))
  const nearest = Math.round(a / 90) * 90
  if (Math.abs(a - nearest) > toleranceDeg) return to
  return nearest % 180 === 0 ? { x: to.x, y: from.y } : { x: from.x, y: to.y }
}
