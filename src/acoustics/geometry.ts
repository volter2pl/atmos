import type { Layout, SpeakerDef } from './layouts'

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
    case 'sub':
      return { fwd: p.fwd, right: p.right, up: 0 }
  }
}

/** Najbliższa dozwolona pozycja dla wskazanego punktu. To tu blokujemy wyjście poza kąty Dolby. */
export function constrain(def: SpeakerDef, fwd: number, right: number, h: number): Placement {
  if (def.kind === 'sub') return { kind: 'sub', fwd, right }

  if (def.kind === 'top') {
    const elevation = clamp(toDeg(Math.atan2(h, fwd)), def.elevation.min, def.elevation.max)
    return { kind: 'top', elevation, lateral: def.side * clamp(def.side * right, MIN_LATERAL, MAX_DISTANCE) }
  }

  const { min, max } = def.azimuth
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
    case 'sub':
      return { ...p, right: -p.right }
  }
}

export function movePlacement(
  layout: Layout, placements: Placements, id: string, fwd: number, right: number, h: number, symmetric: boolean,
): Placements {
  const def = layout.speakers.find((s) => s.id === id)
  if (!def) return placements
  const next = constrain(def, fwd, right, h)
  const out = { ...placements, [id]: next }
  if (symmetric && def.mirror) out[def.mirror] = mirrorPlacement(next)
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
 * Ustawienie startowe: kąty zalecane, głośniki równo odległe od słuchacza (zalecenie Dolby),
 * sufitowe w linii z przednimi L/R – tak jak na kartach Dolby.
 */
export function defaultPlacements(layout: Layout, distance: number): Placements {
  const d = clamp(distance, 1, MAX_DISTANCE)
  const front = layout.speakers.find((s) => s.id === 'L')
  const frontAngle = front?.kind === 'bed' ? front.azimuth.ideal : 26
  const lateral = d * Math.sin(toRad(frontAngle))
  return Object.fromEntries(
    layout.speakers.map((s): [string, Placement] => {
      if (s.kind === 'bed') return [s.id, { kind: 'bed', azimuth: s.azimuth.ideal * (s.side || 1), distance: d }]
      if (s.kind === 'top') return [s.id, { kind: 'top', elevation: s.elevation.ideal, lateral: s.side * lateral }]
      return [s.id, { kind: 'sub', fwd: d * 0.97, right: -lateral * 0.6 }]
    }),
  )
}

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

/** Doprowadza odcinek do pionu/poziomu, jeśli odchylenie jest mniejsze niż tolerancja. */
export function snapOrtho(from: Point, to: Point, toleranceDeg: number): Point {
  const a = toDeg(Math.atan2(to.y - from.y, to.x - from.x))
  const nearest = Math.round(a / 90) * 90
  if (Math.abs(a - nearest) > toleranceDeg) return to
  return nearest % 180 === 0 ? { x: to.x, y: from.y } : { x: from.x, y: to.y }
}
