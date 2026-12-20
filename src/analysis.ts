import { planToLocal } from './acoustics/geometry'
import { getLayout, type Layout } from './acoustics/layouts'
import { computeGrid, createEvaluator, headingError, speakerReadouts, type Quality, type QualityGrid, type Source, type SpeakerReadout } from './acoustics/model'
import { personName, suggestion } from './acoustics/seats'
import { EBU_LISTENER_WALL, EBU_SPEAKER_WALL, isBlocked, wallDistances, type Segment } from './acoustics/walls'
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
}

/** Oceny głównego miejsca i dodanych osób, od najsłabszej; miejsca za ścianą na końcu. */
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
      ...s, blocked, q: evaluate(s.at.fwd, s.at.right),
      hint: blocked ? null : suggestion({ layout, sources, calibrated: p.calibrated, tv, segments }, s.at.fwd, s.at.right),
    }
  }).sort((a, b) => Number(a.blocked) - Number(b.blocked) || a.q.level - b.q.level)
}

/** Uwagi do ustawienia. Kody są częścią kontraktu API agentów: nie zmieniaj istniejących. */
export type Warning =
  | { code: 'off-tv'; deg: number }
  | { code: 'low-ceiling'; minCeiling: number }
  | { code: 'tops-misaligned' }
  | { code: 'tops-off-axis'; speakers: string[] }
  | { code: 'behind-wall'; speakers: string[] }
  | { code: 'near-wall'; speakers: string[] }
  | { code: 'listener-near-wall'; distance: number }

/** Odchyłka sufitowych od linii przednich L/R, od której pokazujemy uwagę [m] */
export const TOP_ALIGN_TOLERANCE = 0.3
/** Kąt od osi głośnika sufitowego, od którego radzimy model z regulowanym przetwornikiem [°] */
export const TOP_OFF_AXIS_DEG = 45
/** Odchylenie układu od telewizora, od którego pokazujemy uwagę [°] */
export const OFF_TV_DEG = 5

export function designWarnings(p: Project, sources: Source[], segments: Segment[], readouts: SpeakerReadout[]): Warning[] {
  const out: Warning[] = []
  const offTv = p.tv && p.listener ? headingError(systemHeading(p), Math.atan2(p.tv.y - p.listener.y, p.tv.x - p.listener.x)) : 0
  if (offTv > OFF_TV_DEG) out.push({ code: 'off-tv', deg: offTv })
  if (p.ceiling < 2 * p.ear) out.push({ code: 'low-ceiling', minCeiling: 2 * p.ear })

  const tops = readouts.filter((r) => r.def.kind === 'top')
  const frontLateral = (side: number) => {
    const f = side < 0 ? p.placements.L : p.placements.R
    return f?.kind === 'bed' ? f.distance * Math.sin((f.azimuth * Math.PI) / 180) : 0
  }
  const misaligned = tops.some((t) => {
    const pl = p.placements[t.def.id]
    return pl?.kind === 'top' && Math.abs(pl.lateral - frontLateral(t.def.side)) > TOP_ALIGN_TOLERANCE
  })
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

export interface DesignResult {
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
  return {
    layout, sources, segments, readouts,
    grid: computeGrid(layout, sources, p.calibrated, visibleFrom(segments)),
    seats: seatResults(p, layout, sources, segments),
    warnings: designWarnings(p, sources, segments, readouts),
  }
}
