import { planToLocal } from './acoustics/geometry'
import { getLayout, playing, type Layout } from './acoustics/layouts'
import { BLUR_BED_DEG, computeGrid, createEvaluator, DIALOG_DEG, headingError, speakerReadouts, STAGE_IDEAL_DEG, type Quality, type QualityGrid, type Source, type SpeakerReadout } from './acoustics/model'
import { ENABLED } from './acoustics/reflection'
import { seatRing, type SeatRing } from './acoustics/ring'
import { personName, suggestion } from './acoustics/seats'
import { closedRooms, EBU_LISTENER_WALL, EBU_SPEAKER_WALL, insidePolygon, isBlocked, polygonArea, wallDistances, type Segment, type WallDistance } from './acoustics/walls'
import { pxPerM, sourcesOf, systemHeading, tvLocal, visibleFrom, wallSegments, type Project } from './store'

/**
 * Wyniki liczone z projektu. Jedno źródło dla interfejsu i API agentów (src/agent),
 * żeby oba zawsze pokazywały to samo.
 */

export interface SeatResult {
  /** 0 = główne miejsce, inne = id osoby */
  id: number
  name: string
  at: { fwd: number; right: number }
  blocked: boolean
  q: Quality
  hint: string | null
  /** Otoczenie z tego miejsca (RP22, parametr 5); null za ścianą i w trybie muzyki stereo. Nie wpływa na q. */
  ring: SeatRing | null
}

/** Oceny głównego miejsca i dodanych osób, od najsłabszej; miejsca za ścianą na końcu. layout i sources z playing(). */
export function seatResults(p: Project, layout: Layout, sources: Source[], segments: Segment[]): SeatResult[] {
  const scale = pxPerM(p)
  if (!p.listener || !scale) return []
  const heading = systemHeading(p)
  const tv = tvLocal(p)
  const evaluate = createEvaluator(layout, sources, p.calibrated, tv)
  const seats = [
    { id: 0, name: 'Główne miejsce', at: { fwd: 0, right: 0 } },
    ...p.people.map((o) => ({ id: o.id, name: personName(o), at: planToLocal(o.at, p.listener!, heading, scale) })),
  ]
  return seats.map((s) => {
    const blocked = isBlocked(s.at, segments)
    return {
      ...s, blocked, q: evaluate(s.at.fwd, s.at.right), ring: blocked ? null : seatRing(layout, sources, s.at.fwd, s.at.right),
      hint: blocked ? null : suggestion({ layout, sources, calibrated: p.calibrated, tv, segments, ear: p.ear }, s.at.fwd, s.at.right),
    }
  }).sort((a, b) => Number(a.blocked) - Number(b.blocked) || a.q.level - b.q.level)
}

/** Odległości środka telewizora od najbliższych ścian, tak samo liczone jak dla głośników. */
export function tvWallDistances(p: Project): WallDistance[] {
  const tv = tvLocal(p)
  return tv ? wallDistances(tv, wallSegments(p)) : []
}

/** Powierzchnia zamkniętego pokoju [m²]: tego z miejscem odsłuchu, a zanim je wskazano – największego. Null, gdy ściany się nie zamykają. */
export function roomArea(p: Project): number | null {
  const scale = pxPerM(p)
  if (!scale) return null
  const areas = closedRooms(p.walls).filter((r) => !p.listener || insidePolygon(p.listener, r)).map((r) => polygonArea(r) / scale ** 2)
  if (!areas.length) return null
  return p.listener ? Math.min(...areas) : Math.max(...areas)
}

/** Uwagi do ustawienia. Kody są częścią kontraktu API agentów: nie zmieniaj istniejących. */
export type Warning =
  | { code: 'off-tv'; deg: number }
  /** Głośnik centralny odsunięty od osi zestawu dalej, niż wynosi rozmycie lokalizacji (Dolby: 0°) */
  | { code: 'center-off-axis'; deg: number }
  | { code: 'low-ceiling'; minCeiling: number }
  | { code: 'tops-misaligned' }
  | { code: 'tops-off-axis'; speakers: string[] }
  | { code: 'behind-wall'; speakers: string[] }
  | { code: 'near-wall'; speakers: string[] }
  | { code: 'listener-near-wall'; distance: number }
  /** Atmos Enabled: sufit poza zakresem Dolby (2,3–3,66 m; działa do 4,3 m) */
  | { code: 'enabled-ceiling'; ceiling: number }
  /** Atmos Enabled bliżej miejsca niż 1,5 m (Dolby: co najmniej 0,9 m, najlepiej 1,5 m) */
  | { code: 'enabled-near-seat'; speakers: string[]; distance: number }
  /** Atmos Enabled wyżej niż połowa ściany */
  | { code: 'enabled-too-high'; speakers: string[]; maxHeight: number }
  /** Muzyka stereo: kąt między L i R w głównym miejscu wyraźnie mniejszy niż 60° */
  | { code: 'stereo-angle'; deg: number }
  /** Muzyka stereo: L i R mają różne odległości do swoich ścian bocznych [m] */
  | { code: 'stereo-asymmetry'; left: number; right: number }
  /** Surround tylny nie stoi za wszystkimi miejscami (RP22 5.6.1); seats = nazwy miejsc, które nie mają go za sobą */
  | { code: 'back-not-behind'; speakers: string[]; seats: string[] }

/** Odchyłka sufitowych od linii przednich L/R, od której pokazujemy uwagę [m] */
/** Próg uwagi planera, nie tolerancja montażowa określona przez Dolby. */
export const TOP_ALIGN_TOLERANCE = 0.3
/** Kąt od osi głośnika sufitowego, od którego radzimy model z regulowanym przetwornikiem [°] */
export const TOP_OFF_AXIS_DEG = 45
/** Odchylenie osi układu od telewizora, od którego pokazujemy uwagę [°]: ten sam próg, przy którym dialogi tracą najwyższą ocenę */
export const OFF_TV_DEG = DIALOG_DEG[0]

/** Od takiej różnicy do 60° podpowiadamy szersze ustawienie L i R [°] – założenie */
export const STAGE_ANGLE_TOLERANCE = 3
/** Różnica odległości L i R od ścian bocznych, od której pokazujemy uwagę [m] – założenie; normy wymagają symetrii, ale bez liczby */
export const SIDE_WALL_TOLERANCE = 0.5

/** Odległość głośnika od ściany po jego stronie; null, gdy jej nie zaznaczono. */
const sideWall = (s: Source, segments: Segment[]) =>
  wallDistances(s.pos, segments).find((d) => {
    const [df, dr] = [d.foot.fwd - s.pos.fwd, (d.foot.right - s.pos.right) * s.def.side]
    return dr > Math.abs(df)
  })?.distance ?? null

function stereoWarnings(sources: Source[], segments: Segment[]): Warning[] {
  const out: Warning[] = []
  const [l, r] = ['L', 'R'].map((id) => sources.find((s) => s.def.id === id)!)
  const deg = ((Math.atan2(r.pos.right, r.pos.fwd) - Math.atan2(l.pos.right, l.pos.fwd)) * 180) / Math.PI
  if (deg < STAGE_IDEAL_DEG - STAGE_ANGLE_TOLERANCE) out.push({ code: 'stereo-angle', deg })
  const [left, right] = [sideWall(l, segments), sideWall(r, segments)]
  if (left !== null && right !== null && Math.abs(left - right) > SIDE_WALL_TOLERANCE) out.push({ code: 'stereo-asymmetry', left, right })
  return out
}

/** Uwagi dotyczą głośników, które grają w wybranym trybie; w muzyce stereo ekran, centralny i sufit nie mają znaczenia. */
export function designWarnings(p: Project, allSources: Source[], segments: Segment[], allReadouts: SpeakerReadout[]): Warning[] {
  const stereo = p.mode === 'stereo'
  const { sources } = playing(getLayout(p.layoutId!)!, allSources, p.mode)
  const readouts = allReadouts.filter((r) => sources.some((s) => s.def.id === r.def.id))
  const out: Warning[] = stereo ? stereoWarnings(sources, segments) : []
  const offTv = !stereo && p.tv && p.listener ? headingError(systemHeading(p), Math.atan2(p.tv.y - p.listener.y, p.tv.x - p.listener.x)) : 0
  if (offTv > OFF_TV_DEG) out.push({ code: 'off-tv', deg: offTv })
  const center = readouts.find((r) => r.def.id === 'C')?.angle ?? 0
  if (center > BLUR_BED_DEG) out.push({ code: 'center-off-axis', deg: center })
  // Zalecenie „2 × wyżej niż uszy” dotyczy głośników w suficie, nie modułów Atmos Enabled.
  if (sources.some((s) => s.def.kind === 'top') && p.ceiling < 2 * p.ear) out.push({ code: 'low-ceiling', minCeiling: 2 * p.ear })
  out.push(...enabledWarnings(p, sources, segments))
  out.push(...backWarnings(p, sources, segments))

  const tops = readouts.filter((r) => r.def.kind === 'top')
  const misaligned = tops.some((t) => t.topReference && Math.abs(t.topReference.deviation) > TOP_ALIGN_TOLERANCE)
  if (misaligned) out.push({ code: 'tops-misaligned' })
  const wide = tops.filter((t) => (t.offAxisDeg ?? 0) > TOP_OFF_AXIS_DEG).map((t) => t.def.label)
  if (wide.length) out.push({ code: 'tops-off-axis', speakers: wide })

  const behind = sources.filter((s) => isBlocked(s.pos, segments)).map((s) => s.def.label)
  if (behind.length) out.push({ code: 'behind-wall', speakers: behind })
  const near = sources
    .filter((s) => s.def.kind === 'bed' && !behind.includes(s.def.label) && (wallDistances(s.pos, segments)[0]?.distance ?? Infinity) < EBU_SPEAKER_WALL)
    .map((s) => s.def.label)
  if (near.length) out.push({ code: 'near-wall', speakers: near })
  // Zalecenie dotyczy ścian bocznych i tylnej, więc pomijamy ścianę przed słuchaczem.
  const listener = wallDistances({ fwd: 0, right: 0 }, segments).filter((d) => d.foot.fwd <= Math.abs(d.foot.right))[0]
  if (listener && listener.distance < EBU_LISTENER_WALL) out.push({ code: 'listener-near-wall', distance: listener.distance })
  return out
}

/** Miejsca ocenianych osób w układzie słuchacza, bez tych za ścianą; główne pierwsze. */
function seatPoints(p: Project, segments: Segment[]) {
  const scale = pxPerM(p)
  return [
    { name: 'Główne miejsce', at: { fwd: 0, right: 0 } },
    ...(p.listener && scale ? p.people.map((o) => ({ name: personName(o), at: planToLocal(o.at, p.listener!, systemHeading(p), scale) })) : []),
  ].filter((s) => !isBlocked(s.at, segments))
}

/**
 * RP22 5.6.1: głośniki Surround Back stoją za ostatnim rzędem, żeby nikt nie słyszał tyłu z boku ani z przodu. Warunek jest
 * geometryczny (za linią miejsc), więc obejmuje też surround 80–90° od kogoś, którego ocena części „Otoczenie” jeszcze nie obniża.
 */
function backWarnings(p: Project, sources: Source[], segments: Segment[]): Warning[] {
  const back = sources.filter((s) => s.def.kind === 'bed' && s.def.back)
  if (!back.length) return []
  const seats = seatPoints(p, segments).filter((seat) => back.some((s) => s.pos.fwd >= seat.at.fwd))
  if (!seats.length) return []
  const speakers = back.filter((s) => seats.some((seat) => s.pos.fwd >= seat.at.fwd)).map((s) => s.def.label)
  return [{ code: 'back-not-behind', speakers, seats: seats.map((s) => s.name) }]
}

/** Odległość pozioma od modułów Atmos Enabled do miejsc, od której pokazujemy uwagę [m] */
export const ENABLED_SEAT_NOTICE = ENABLED.listenerIdeal

function enabledWarnings(p: Project, sources: Source[], segments: Segment[]): Warning[] {
  const mods = sources.filter((s) => s.def.kind === 'reflected')
  if (!mods.length) return []
  const out: Warning[] = []
  if (p.ceiling < ENABLED.ceilingMin || p.ceiling > ENABLED.ceilingIdeal) out.push({ code: 'enabled-ceiling', ceiling: p.ceiling })
  const seats = seatPoints(p, segments).map((s) => s.at)
  const near = mods.map((s) => ({ s, d: Math.min(...seats.map((at) => Math.hypot(s.pos.fwd - at.fwd, s.pos.right - at.right))) }))
    .filter((x) => x.d < ENABLED_SEAT_NOTICE)
  if (near.length) out.push({ code: 'enabled-near-seat', speakers: near.map((x) => x.s.def.label), distance: Math.min(...near.map((x) => x.d)) })
  const maxHeight = ENABLED.maxWallFraction * p.ceiling
  const high = mods.filter((s) => s.pos.up + p.ear > maxHeight + 1e-6).map((s) => s.def.label)
  if (high.length) out.push({ code: 'enabled-too-high', speakers: high, maxHeight })
  return out
}

export interface DesignResult {
  /** Wybrany układ i wszystkie jego głośniki; oceny liczymy z tych, które grają w trybie projektu */
  layout: Layout
  sources: Source[]
  segments: Segment[]
  grid: QualityGrid
  readouts: SpeakerReadout[]
  seats: SeatResult[]
  warnings: Warning[]
}

/** Pełna ocena projektu z wybranym układem; null, gdy brakuje skali, miejsca odsłuchu lub układu. */
export function analyzeDesign(p: Project): DesignResult | null {
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  if (!layout || !p.listener || !pxPerM(p)) return null
  const sources = sourcesOf(p)
  if (!sources.length) return null
  const segments = wallSegments(p)
  const readouts = speakerReadouts(sources)
  const on = playing(layout, sources, p.mode)
  return {
    layout, sources, segments, readouts,
    grid: computeGrid(on.layout, on.sources, p.calibrated, visibleFrom(segments)),
    seats: seatResults(p, on.layout, on.sources, segments),
    warnings: designWarnings(p, sources, segments, readouts),
  }
}
