import { heightAboveEars, localToPlan, placementToLocal, planToLocal, snapIdeal, toDeg, toRad, topReferenceOf, type Point } from '../acoustics/geometry'
import { AREAS, coverageOf, hasCenter, rp22Text } from '../acoustics/coverage'
import { getLayout, LAYOUTS, MODES, playing, plays, type Layout, type Mode, type SpeakerDef } from '../acoustics/layouts'
import { computeGrid, createEvaluator, type Level, type Part, type PartId, type Quality } from '../acoustics/model'
import { NAME_LENGTH, PART_NAME, personName, ratingOf, reason, weakestPart } from '../acoustics/seats'
import { ENABLED } from '../acoustics/reflection'
import { directionName, seatRing, type SeatRing } from '../acoustics/ring'
import { isBlocked, wallDistances, wallLength, wallNormal } from '../acoustics/walls'
import { FURNITURE_MAX, FURNITURE_MIN, furnitureGaps, furnitureName, MAX_FURNITURE } from '../furniture'
import { drawProject } from '../drawing'
import { analyzeDesign, roomArea, tvWallDistances, type Warning } from '../analysis'
import { asOneStep, redo, revertToFile, undo, useHistory, withoutTrace } from '../history'
import { lengthM, resolveMeasure, type Anchor, type WallLine } from '../measures'
import type { ImportedPlan } from '../planImport'
import { serializeProject } from '../projectFile'
import {
  clampStep, MAX_PEOPLE, pxPerM, sourcesOf, speakerPoints, STEPS, systemHeading, tvLocal, useProject, visibleFrom, wallSegments,
  type Project, type Step,
} from '../store'
import { TOPICS } from './help'

/**
 * API dla agentów AI: `window.atmos` w przeglądarce i `npm run atmos` w Node.
 * To jest KONTRAKT – zasady zmian opisuje docs/agent-api.md. W skrócie:
 *  - nowa funkcja aplikacji = nowe polecenie tutaj (z opisem do helpa) i wpis w teście kontraktu,
 *  - istniejących nazw, argumentów i pól wyniku nie zmieniamy ani nie usuwamy bez podniesienia wersji głównej,
 *  - API korzysta z tych samych funkcji co interfejs (store, analysis, acoustics) – nie liczy niczego po swojemu.
 */
export const API_VERSION = '2.10.0'

export class AtmosError extends Error {
  override name = 'AtmosError'
}

/** To, czego rdzeń API nie potrafi zrobić sam, bo zależy od środowiska (pliki, pobieranie, PDF). */
export interface Env {
  kind: 'browser' | 'node'
  openProject: (source: unknown) => Promise<Project>
  /** Zapisuje projekt (pobranie pliku w przeglądarce, plik na dysku w Node); zwraca nazwę lub ścieżkę */
  saveProject: (json: string, target: string | undefined, p: Project) => Promise<string>
  loadPlan?: (source: unknown, page: number | undefined) => Promise<{ plan: ImportedPlan; fileName: string }>
  savePlan?: (p: Project, target: string) => Promise<string>
  /** Wysyła projekt bez obrazu planu na serwer dla agentów i zwraca jego kod */
  shareProject?: (p: Project) => Promise<{ code: string; expires: string; mcpUrl: string }>
  /** Wczytuje wynik agenta z serwera; changes = nałożono na bieżący projekt, project = otwarto jako nowy */
  receiveProject?: (code: string, replace: boolean) => Promise<'changes' | 'project'>
}

interface Command {
  name: string
  /** Nagłówek w helpie */
  section: string
  args: string
  summary: string
  details?: string
  run: (...args: never[]) => unknown
}

// ---------- pomocnicze ----------

const fail = (msg: string): never => { throw new AtmosError(msg) }
const S = () => useProject.getState()
/** Zaokrąglenie wyników: 1 mm, 0,001° i 0,001 dB wystarczają, a JSON jest krótszy. */
const r = (v: number, d = 3) => {
  const k = 10 ** d
  const out = Math.round(v * k) / k
  return Object.is(out, -0) ? 0 : out
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const POINT_HELP = 'Punkt to {x,y} [m od lewego górnego rogu planu], {fwd,right} [m od głównego miejsca] albo {px,py} [piksele obrazu planu].'

const needScale = (p: Project) => pxPerM(p) ?? fail('Brak skali. Najpierw atmos.scale.set(a, b, cm) albo atmos.scale.set({ pxPerM }).')
const needListener = (p: Project) => p.listener ?? fail('Brak miejsca odsłuchu. Najpierw atmos.tv.set(tv, listener).')
const needLayout = (p: Project) =>
  (p.layoutId ? getLayout(p.layoutId) : undefined) ?? fail(`Nie wybrano układu. Najpierw atmos.layout.select(id), id: ${LAYOUTS.map((l) => l.id).join(', ')}.`)
const needPlan = (p: Project) => p.plan ?? fail('Brak planu. Najpierw atmos.project.open(...), atmos.plan.load(...) albo atmos.plan.blank() (pusty arkusz).')

/** Punkt wejściowy w dowolnym układzie -> piksele planu. */
function toPx(v: unknown, what = 'punkt'): Point {
  const p = S()
  if (!isObj(v)) return fail(`Nieprawidłowy ${what}. ${POINT_HELP}`)
  if (isNum(v.px) && isNum(v.py)) return { x: v.px, y: v.py }
  if (isNum(v.x) && isNum(v.y)) {
    const k = needScale(p)
    return { x: v.x * k, y: v.y * k }
  }
  if (isNum(v.fwd) && isNum(v.right)) return localToPlan({ fwd: v.fwd, right: v.right }, needListener(p), systemHeading(p), needScale(p))
  return fail(`Nieprawidłowy ${what}: ${JSON.stringify(v)}. ${POINT_HELP}`)
}

/** Punkt planu [px] -> wynik: metry planu i układ słuchacza, gdy są znane. */
function out(pt: Point, withPx = false) {
  const p = S()
  const k = pxPerM(p)
  const o: Record<string, unknown> = {}
  if (k) Object.assign(o, { x: r(pt.x / k), y: r(pt.y / k) })
  if (k && p.listener) {
    const l = planToLocal(pt, p.listener, systemHeading(p), k)
    Object.assign(o, { fwd: r(l.fwd), right: r(l.right) })
  }
  if (withPx || !k) o.px = { x: r(pt.x, 1), y: r(pt.y, 1) }
  return o
}
/** Punkt układu słuchacza [m] -> piksele planu. */
const localPx = (l: { fwd: number; right: number }) => {
  const p = S()
  return localToPlan(l, needListener(p), systemHeading(p), needScale(p))
}
/** Kierunek w układzie planu [°]: 0 = w prawo (+x), 90 = w dół (+y). */
const planDeg = (rad: number) => r(((toDeg(rad) % 360) + 360) % 360, 2)

const partOut = (id: PartId, part: Part) => ({
  name: PART_NAME[id],
  level: part.level,
  value: r(part.value, 2),
  unit: id === 'dialog' || id === 'stage' ? 'deg' : 'dB',
  ...(part.loudest ? { loudest: part.loudest.id } : {}),
  ...(part.speaker ? { speaker: part.speaker.id } : {}),
  ...(part.issue ? { issue: part.issue } : {}),
  ...(part.width !== undefined ? { widthDeg: r(part.width, 1) } : {}),
  ...(part.phantom ? { phantom: true } : {}),
  ...(part.collapsed ? { collapsed: true } : {}),
})
/** Co daje sam system: do porównywania układów między sobą (oceny miejsc tego nie mówią). */
const systemOut = (layout: Layout) => {
  const c = coverageOf(layout)
  return {
    category: c.category,
    coverage: Object.fromEntries(AREAS.map((id) => [id, c.areas[id]])),
    speakers: c.speakers, largestGapDeg: r(c.largestGap, 0), reachableGapDeg: r(c.reachableGap, 0), rp22Level: c.rp22Level, note: rp22Text(c),
  }
}
/** Otoczenie z miejsca: osobna skala RP22 (parametr 5), bez wpływu na level. */
const ringOut = (ring: SeatRing | null) => ring && {
  largestGapDeg: r(ring.largest, 1),
  rp22Level: ring.level,
  gaps: ring.gaps.map((g) => ({
    fromDeg: r(g.from, 1), toDeg: r(g.to, 1), widthDeg: r(g.width, 1), between: g.between, direction: directionName((g.from + g.to) / 2),
  })),
}
const qualityOut = (q: Quality) => ({
  level: q.level,
  rating: ratingOf(q),
  weakest: weakestPart(q),
  parts: Object.fromEntries(Object.entries(q.parts).map(([id, part]) => [id, partOut(id as PartId, part!)])),
  reason: reason(q),
  frontDelayMs: r(q.frontDelayMs),
  /** > 0: wewnątrz obszaru najdokładniejszego obrazu */
  margin: r(q.margin),
})

const WARNING_TEXT: Record<Warning['code'], (w: never) => string> = {
  'off-tv': (w: { deg: number }) =>
    `Telewizor jest ${r(w.deg, 0)}° w bok od osi układu. To zwykle znak, że nie wisi na wprost miejsca albo układ obrócono. ` +
    'Czy głos słychać przy obrazie, mówi część oceny dialog; ' +
    (hasCenter(needLayout(S())) ? "poprawia ją przesunięcie C przed ekran: atmos.speakers.move('C', atmos.state().tv.at). "
      : 'ten układ nie ma głośnika centralnego, więc poprawia ją telewizor na osi układu (tv.move, listener.move) albo układ z C. ') +
    'Oś obróconego układu wraca do ścian przez atmos.layout.alignToRoom().',
  'center-off-axis': (w: { deg: number }) =>
    `Głośnik centralny stoi ${r(w.deg, 0)}° od osi układu (Dolby: 0°). Przed ekranem trzyma dialogi przy obrazie, ale przejścia dźwięku między L, C i R są nierówne, a obszar najdokładniejszego obrazu (sweetSpot) nie obejmuje głównego miejsca.`,
  'low-ceiling': (w: { minCeiling: number }) => `Sufit jest nisko; Dolby zaleca głośniki sufitowe co najmniej ${r(w.minCeiling, 2)} m nad podłogą.`,
  'tops-misaligned': () => 'Głośniki sufitowe odbiegają o ponad 30 cm od linii przednich L/R (karty Dolby stawiają je w jednej linii). 30 cm to próg uwagi planera, nie tolerancja Dolby; dokładne odchylenia podaje lateralAlignment w speakers.list().',
  'tops-off-axis': (w: { speakers: string[] }) => `${w.speakers.join(', ')}: słuchacz ponad 45° od osi głośnika; potrzebne modele z regulowanym przetwornikiem.`,
  'behind-wall': (w: { speakers: string[] }) => `Za ścianą: ${w.speakers.join(', ')}. Popraw: atmos.speakers.fit() albo przesuń ręcznie.`,
  'near-wall': (w: { speakers: string[] }) => `Bliżej niż 1 m od ściany: ${w.speakers.join(', ')} (zalecenie EBU dla studiów; w salonie wskazówka).`,
  'listener-near-wall': (w: { distance: number }) => `Słuchacz ma ${r(w.distance, 2)} m do ściany bocznej lub tylnej (EBU zaleca 1,5 m).`,
  'enabled-ceiling': (w: { ceiling: number }) =>
    w.ceiling < ENABLED.ceilingMin ? `Sufit ${r(w.ceiling, 2)} m: Dolby projektuje głośniki Atmos Enabled dla sufitów od ${ENABLED.ceilingMin} m.`
    : w.ceiling > ENABLED.ceilingMax ? `Sufit ${r(w.ceiling, 2)} m: powyżej ${ENABLED.ceilingMax} m Dolby nie zaleca głośników Atmos Enabled; rozważ głośniki w suficie.`
    : `Sufit ${r(w.ceiling, 2)} m: powyżej ${ENABLED.ceilingIdeal} m dźwięk z głośników Atmos Enabled jest bardziej rozmyty (Dolby).`,
  'enabled-near-seat': (w: { speakers: string[]; distance: number }) =>
    `${w.speakers.join(', ')}: ${r(w.distance, 2)} m od miejsca; Dolby: co najmniej ${ENABLED.listenerMin} m, najlepiej ${ENABLED.listenerIdeal} m lub więcej.`,
  'enabled-too-high': (w: { speakers: string[]; maxHeight: number }) =>
    `${w.speakers.join(', ')}: przetwornik wyżej niż połowa ściany (${r(w.maxHeight, 2)} m); Dolby odradza. Popraw: atmos.speakers.height(...).`,
  'stereo-angle': (w: { deg: number }) =>
    `L i R stoją pod kątem ${r(w.deg, 0)}° do siebie; do muzyki normy (RP22, EBU, ITU) zalecają 60°. Popraw: atmos.speakers.move('L', {azimuth: 30}) – to nadal zakres Dolby. Głośniki służą też do filmu, więc sprawdź ocenę w obu trybach.`,
  'stereo-asymmetry': (w: { left: number; right: number }) =>
    `L ma do ściany bocznej ${r(w.left, 2)} m, a R ${r(w.right, 2)} m; nierówne odbicia mogą przesuwać scenę. Ocena tego nie liczy.`,
  'back-not-behind': (w: { speakers: string[]; seats: string[] }) =>
    `${w.speakers.join(', ')} nie stoją za miejscem: ${w.seats.join(', ')}. RP22 (5.6.1) stawia surroundy tylne za ostatnim rzędem, żeby nikt nie słyszał tyłu z boku. ` +
    'Odsuń je do tyłu (speakers.move z większym azimuth albo distance). Gdy miejsca stoją przy tylnej ścianie, RP22 (4.1.4) zaleca układ bez surroundów tylnych: sprawdź 5.1.2.',
}
const warningOut = (w: Warning) => {
  const { code, ...rest } = w
  const extra = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, typeof v === 'number' ? r(v, 2) : v]))
  return { code, ...extra, message: (WARNING_TEXT[code] as (w: Warning) => string)(w) }
}

function speakersOut() {
  const p = S()
  const d = analyzeDesign(p)
  if (!d) return []
  return d.readouts.map((ro) => {
    const src = d.sources.find((s) => s.def.id === ro.def.id)!
    const pl = p.placements[ro.def.id]
    return {
      id: ro.def.id, label: ro.def.label, name: ro.def.name, kind: ro.def.kind,
      placement: Object.fromEntries(Object.entries(pl).map(([k, v]) => [k, typeof v === 'number' ? r(v) : v])),
      at: { ...out(localPx(src.pos)), up: r(src.pos.up) },
      angle: ro.angle === null ? null : r(ro.angle, 2),
      range: ro.range,
      idealAngle: ro.idealAngle,
      deviationDeg: ro.angle === null || ro.idealAngle === null ? null : r(ro.angle - ro.idealAngle, 2),
      anglePlane: ro.def.kind === 'bed' ? 'horizontal' : ro.def.kind === 'top' ? 'side' : ro.def.kind === 'reflected' ? 'reflection-side' : null,
      ...(ro.topReference ? { lateralAlignment: {
        referenceSpeaker: ro.topReference.referenceSpeaker,
        rightM: r(ro.topReference.actualRight, 3), idealRightM: r(ro.topReference.right, 3), deviationM: r(ro.topReference.deviation, 3),
        toleranceM: null,
        idealAt: { ...out(localPx(ro.topReference)), up: r(src.pos.up) },
      } } : {}),
      distance: r(ro.distance),
      delayMs: r(ro.delayMs, 2),
      trimDb: r(ro.trimDb, 2),
      offAxisDeg: ro.offAxisDeg === null ? null : r(ro.offAxisDeg, 1),
      ...(ro.reflection ? {
        reflection: {
          height: r(ro.reflection.up + p.ear),
          ratioDb: r(ro.reflection.ratioDb, 2),
          ceilingPoint: out(localPx(ro.reflection.ceilingPoint)),
          host: ro.def.kind === 'reflected' ? ro.def.host : null,
        },
      } : {}),
      plays: plays(ro.def.id, p.mode),
      behindWall: isBlocked(src.pos, d.segments),
      walls: wallDistances(src.pos, d.segments).map((w) => ({ distance: r(w.distance), foot: out(localPx(w.foot)) })),
    }
  })
}

function evaluation(p: Project) {
  const d = analyzeDesign(p) ?? fail('Ocena wymaga planu ze skalą, telewizora z miejscem odsłuchu i wybranego układu. Sprawdź atmos.status().')
  const seats = d.seats.map((s) => ({
    id: s.id, name: s.name, at: out(localPx(s.at)), blocked: s.blocked,
    ...(s.blocked ? {} : qualityOut(s.q)),
    suggestion: s.hint,
    ring: ringOut(s.ring),
  }))
  const rated = d.seats.filter((s) => !s.blocked).map((s) => s.q.level)
  const count = (l: Level) => rated.filter((x) => x === l).length
  return {
    layout: d.layout.id,
    calibrated: p.calibrated,
    summary: {
      worst: rated.length ? Math.min(...rated) : null,
      mean: rated.length ? r(rated.reduce((a, b) => a + b, 0) / rated.length, 2) : null,
      seats: { 4: count(4), 3: count(3), 2: count(2), 1: count(1), blocked: d.seats.length - rated.length },
      warnings: d.warnings.map((w) => w.code),
    },
    seats,
    sweetSpot: { width: r(d.grid.validWidth, 2), depth: r(d.grid.validDepth, 2), area: r(d.grid.validArea, 2) },
    warnings: d.warnings.map(warningOut),
    system: systemOut(d.layout),
    mode: p.mode,
  }
}

/** Najbliższy punkt odcinka ściany. */
const footOn = (at: Point, [a, b]: WallLine): Point => {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.min(1, Math.max(0, ((at.x - a.x) * dx + (at.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return { x: a.x + t * dx, y: a.y + t * dy }
}
const isWallRef = (v: unknown): v is { wall: unknown } => isObj(v) && 'wall' in v

/** Koniec miarki. {wall: punkt} wybiera ścianę najbliższą punktu i stawia koniec prostopadle naprzeciw drugiego końca. */
function anchorOf(v: unknown, other?: Point): Anchor {
  const p = S()
  if (typeof v === 'string') {
    needLayout(p)
    return speakerPoints(p)[v] ? { speaker: v } : fail(`Nieznany głośnik "${v}". Głośniki: ${Object.keys(speakerPoints(p)).join(', ')}.`)
  }
  if (isWallRef(v)) {
    const at = toPx(v.wall, 'punkt przy ścianie')
    const lines = p.walls.flatMap((w) => w.points.slice(1).map((q, i): WallLine => [w.points[i], q]))
    if (!lines.length) return fail('Nie ma ścian, do których można przyczepić miarkę.')
    const gap = (l: WallLine) => { const f = footOn(at, l); return Math.hypot(f.x - at.x, f.y - at.y) }
    const best = lines.reduce((m, l) => (gap(l) < gap(m) ? l : m))
    return { point: footOn(other ?? at, best), wall: best }
  }
  return { point: toPx(v) }
}

/** Punkt odniesienia do pomiarów: id głośnika, 'listener', 'tv', {person: id} albo punkt. */
function refPx(v: unknown): Point {
  const p = S()
  if (v === 'listener') return needListener(p)
  if (v === 'tv') return p.tv ?? fail('Telewizor nie jest wskazany.')
  if (typeof v === 'string') return speakerPoints(p)[v] ?? fail(`Nieznany głośnik "${v}". Możesz podać też 'listener', 'tv', {person: id} albo punkt.`)
  if (isObj(v) && isNum(v.person)) return (p.people.find((o) => o.id === v.person) ?? fail(`Nie ma osoby ${v.person}.`)).at
  return toPx(v)
}

const range = (v: unknown, lo: number, hi: number, what: string) =>
  isNum(v) && v >= lo && v <= hi ? v : fail(`${what}: podaj liczbę z zakresu ${lo}–${hi}.`)

function stepTo(step: Step) {
  const p = S()
  S().patch({ step: clampStep({ ...p, step }), measuring: false })
}
/** Po zmianie układu pokazujemy wynik na ekranie, jeśli są już wszystkie dane. */
const showDesign = () => { if (clampStep({ ...S(), step: 'design' }) === 'design' && S().layoutId) stepTo('design') }

function status() {
  const p = S()
  const scale = pxPerM(p)
  const next =
    !p.plan ? "atmos.project.open(źródło) albo atmos.plan.load(źródło); bez rzutu: atmos.plan.blank()"
    : !scale ? 'atmos.scale.set(a, b, cm) – odcinek o znanej długości na planie (piksele)'
    : !p.tv || !p.listener ? `${p.walls.length ? '' : 'atmos.walls.add(punkty, {closed: true}) – ściany (można pominąć), potem '}atmos.tv.set(tv, listener) – środek telewizora i główne miejsce`
    : !p.layoutId ? `atmos.layout.select(id) albo atmos.compare() – układy: ${LAYOUTS.map((l) => l.id).join(', ')}`
    : 'atmos.evaluate(), atmos.speakers.move(...), atmos.map()'
  return {
    apiVersion: API_VERSION, step: p.step, plan: Boolean(p.plan), scale: Boolean(scale), tv: Boolean(p.tv), listener: Boolean(p.listener),
    walls: p.walls.length, people: p.people.length, layout: p.layoutId, ready: Boolean(p.plan && scale && p.tv && p.listener && p.layoutId),
    canUndo: useHistory.getState().past.length > 0, next,
  }
}

function state() {
  const p = S()
  const scale = pxPerM(p)
  const pts = p.walls.flatMap((w) => w.points)
  const area = roomArea(p)
  return {
    apiVersion: API_VERSION,
    fileName: p.fileName,
    step: p.step,
    plan: p.plan ? {
      widthPx: p.plan.width, heightPx: p.plan.height, blank: Boolean(p.plan.blank),
      ...(scale ? { widthM: r(p.plan.width / scale), heightM: r(p.plan.height / scale) } : {}),
    } : null,
    room: { ceiling: p.ceiling, ear: p.ear, heightAboveEars: r(heightAboveEars(p.ceiling, p.ear)), area: area === null ? null : r(area, 2) },
    scale: p.ruler && p.rulerCm ? { a: { px: r(p.ruler.a.x, 1), py: r(p.ruler.a.y, 1) }, b: { px: r(p.ruler.b.x, 1), py: r(p.ruler.b.y, 1) }, cm: p.rulerCm, pxPerM: scale && r(scale, 4) } : null,
    tv: p.tv ? {
      at: out(p.tv), inches: p.tvInches, distance: p.listener && scale ? r(Math.hypot(p.tv.x - p.listener.x, p.tv.y - p.listener.y) / scale) : null,
      walls: tvWallDistances(p).map((w) => ({ distance: r(w.distance), foot: out(localPx(w.foot)) })),
    } : null,
    listener: p.listener ? out(p.listener) : null,
    heading: p.listener ? {
      deg: planDeg(systemHeading(p)),
      toTvDeg: p.tv ? planDeg(Math.atan2(p.tv.y - p.listener.y, p.tv.x - p.listener.x)) : null,
      rotationSteps: p.rotation,
    } : null,
    viewRotation: p.viewRotation,
    walls: p.walls.map((w) => ({ id: w.id, points: w.points.map((q) => out(q)), length: scale ? r(wallLength(w) / scale) : null })),
    wallBounds: pts.length && scale ? {
      minX: r(Math.min(...pts.map((q) => q.x)) / scale), minY: r(Math.min(...pts.map((q) => q.y)) / scale),
      maxX: r(Math.max(...pts.map((q) => q.x)) / scale), maxY: r(Math.max(...pts.map((q) => q.y)) / scale),
    } : null,
    furniture: furnitureOut(),
    people: p.people.map((o) => ({ id: o.id, name: personName(o), at: out(o.at) })),
    layout: p.layoutId,
    options: options(),
    measures: measuresOut(),
  }
}

function furnitureOut() {
  const p = S()
  const k = pxPerM(p)
  if (!k) return []
  return p.furniture.map((f) => ({
    id: f.id, name: furnitureName(f), at: out(f.at), width: r(f.width / k), depth: r(f.depth / k),
    walls: furnitureGaps(f, p.walls).map((g) => ({ side: g.side, distance: r(g.distance / k) })),
  }))
}

const OPTION_KEYS = ['symmetric', 'calibrated', 'tvFollows', 'showMeasures', 'showPeople', 'enabledIntegrated', 'angleSnap'] as const
type OptionKey = (typeof OPTION_KEYS)[number]
const options = () => ({ ...(Object.fromEntries(OPTION_KEYS.map((k) => [k, S()[k]])) as Record<OptionKey, boolean>), mode: S().mode })

function measuresOut() {
  const p = S()
  const pts = speakerPoints(p)
  const scale = pxPerM(p)
  const name = (a: Anchor) => ('speaker' in a ? a.speaker : a.wall ? 'wall' : 'point')
  return p.measures.flatMap((m) => {
    const res = resolveMeasure(m, pts)
    return res && scale ? [{ id: m.id, a: name(m.a), b: name(m.b), from: out(res.a), to: out(res.b), length: r(lengthM(res, scale)), axis: m.axis }] : []
  })
}

/** Cel ruchu głośnika -> punkt w układzie słuchacza [m]. */
function speakerTarget(def: SpeakerDef, v: unknown): { fwd: number; right: number } {
  const p = S()
  const h = heightAboveEars(p.ceiling, p.ear)
  const cur = p.placements[def.id]
  if (isObj(v) && ('azimuth' in v || 'distance' in v)) {
    if (def.kind !== 'bed' || cur?.kind !== 'bed') return fail(`${def.id}: {azimuth, distance} działa tylko dla głośników na wysokości uszu. Ten głośnik: ${def.kind}.`)
    const az = 'azimuth' in v ? (def.side ? Math.abs(range(v.azimuth, -180, 180, 'azimuth')) * def.side : range(v.azimuth, -180, 180, 'azimuth')) : cur.azimuth
    const dist = 'distance' in v ? range(v.distance, 0, 50, 'distance') : cur.distance
    return { fwd: dist * Math.cos(toRad(az)), right: dist * Math.sin(toRad(az)) }
  }
  if (isObj(v) && ('elevation' in v || 'lateral' in v)) {
    if (def.kind !== 'top' || cur?.kind !== 'top') return fail(`${def.id}: {elevation, lateral} działa tylko dla głośników sufitowych. Ten głośnik: ${def.kind}.${def.kind === 'reflected' ? ' Podaj punkt (najwyżej 0,9 m od głośnika ' + def.host + ').' : ''}`)
    const el = 'elevation' in v ? range(v.elevation, 1, 179, 'elevation') : cur.elevation
    const lat = 'lateral' in v ? Math.abs(range(v.lateral, -50, 50, 'lateral')) * def.side : cur.lateral
    return { fwd: h / Math.tan(toRad(el)), right: lat }
  }
  return planToLocal(toPx(v, 'cel głośnika'), needListener(p), systemHeading(p), needScale(p))
}

function moveSpeaker(id: string, target: unknown) {
  const p = S()
  const layout = needLayout(p)
  const def = layout.speakers.find((s) => s.id === id) ?? fail(`Nieznany głośnik "${id}". W układzie ${layout.id}: ${layout.speakers.map((s) => s.id).join(', ')}.`)
  const want = speakerTarget(def, target)
  const before = { ...p.placements }
  S().moveSpeaker(id, want.fwd, want.right)
  const after = S().placements
  const h = heightAboveEars(p.ceiling, p.ear)
  const got = speakersOut().find((s) => s.id === id)!
  // Dla głośnika sufitowego porównujemy rzut na podłogę.
  const pos = placementToLocal(after[id], h)
  const off = Math.hypot(pos.fwd - want.fwd, pos.right - want.right)
  return {
    speaker: got,
    requested: { fwd: r(want.fwd), right: r(want.right) },
    clamped: off > 0.001,
    clampedBy: r(off),
    alsoMoved: Object.keys(after).filter((k) => k !== id && JSON.stringify(after[k]) !== JSON.stringify(before[k])),
  }
}

/** Mapa ocen jako tekst: przód (telewizor) u góry, prawa strona słuchacza po prawej. */
function asciiMap(opts: unknown) {
  const p = S()
  const o = isObj(opts) ? opts : {}
  const step = o.step === undefined ? 0.25 : range(o.step, 0.05, 1, 'step')
  const layout = needLayout(p)
  const sources = sourcesOf(p)
  const segments = wallSegments(p)
  const tv = tvLocal(p)
  const on = playing(layout, sources, p.mode)
  const grid = computeGrid(on.layout, on.sources, p.calibrated, visibleFrom(segments), tv, step)
  const scale = needScale(p)
  const heading = systemHeading(p)
  const people = p.people.map((x) => ({ x, at: planToLocal(x.at, p.listener!, heading, scale) }))
  const marks: { fwd: number; right: number; ch: string; what: string }[] = [
    { fwd: 0, right: 0, ch: '@', what: 'główne miejsce' },
    ...people.map(({ x, at }, i) => ({ ...at, ch: String.fromCharCode(97 + i), what: `${personName(x)} (id ${x.id})` })),
    ...sources.map((s, i) => ({ fwd: s.pos.fwd, right: s.pos.right, ch: String.fromCharCode(65 + i), what: `głośnik ${s.def.id}${s.def.kind === 'top' ? ' (sufit)' : s.def.kind === 'reflected' ? ` (Atmos Enabled na ${s.def.host})` : ''}` })),
    ...(tv ? [{ ...tv, ch: '=', what: 'telewizor' }] : []),
  ]
  const fs = [...marks.map((m) => m.fwd), ...segments.flatMap((s) => [s.a.fwd, s.b.fwd])].map((v) => Math.max(-8, Math.min(8, v)))
  const rs = [...marks.map((m) => m.right), ...segments.flatMap((s) => [s.a.right, s.b.right])].map((v) => Math.max(-8, Math.min(8, v)))
  const f0 = Math.floor(Math.min(...fs) / step) - 1
  const f1 = Math.ceil(Math.max(...fs) / step) + 1
  const r0 = Math.floor(Math.min(...rs) / step) - 1
  const r1 = Math.ceil(Math.max(...rs) / step) + 1
  const rows: string[][] = []
  for (let j = f1; j >= f0; j--) {
    const row: string[] = []
    for (let i = r0; i <= r1; i++) {
      const gi = Math.round((i * step - grid.right0) / grid.step)
      const gj = Math.round((j * step - grid.fwd0) / grid.step)
      const k = gj * grid.cols + gi
      row.push(gi >= 0 && gj >= 0 && gi < grid.cols && gj < grid.rows && grid.inside[k] ? String(grid.level[k]) : '.')
    }
    rows.push(row)
  }
  const put = (fwd: number, right: number, ch: string) => {
    const j = f1 - Math.round(fwd / step)
    const i = Math.round(right / step) - r0
    if (rows[j]?.[i] !== undefined) rows[j][i] = ch
  }
  for (const s of segments) {
    const n = Math.ceil(Math.hypot(s.b.fwd - s.a.fwd, s.b.right - s.a.right) / (step / 3)) + 1
    for (let t = 0; t <= n; t++) put(s.a.fwd + ((s.b.fwd - s.a.fwd) * t) / n, s.a.right + ((s.b.right - s.a.right) * t) / n, '#')
  }
  for (const m of marks) put(m.fwd, m.right, m.ch)
  return [
    `Mapa ocen, krok ${step} m. Góra = przód (kierunek układu), prawo = prawa strona słuchacza.`,
    'Cyfry 1–4 = poziom oceny w tym punkcie, . = poza mapą, # = ściana.',
    ...marks.map((m) => `${m.ch} = ${m.what} (fwd ${r(m.fwd, 2)}, right ${r(m.right, 2)})`),
    '',
    ...rows.map((row) => row.join('')),
  ].join('\n')
}

// ---------- polecenia ----------

export function createApi(env: Env) {
  const commands: Command[] = []
  let section = ''
  const def = (name: string, args: string, summary: string, run: Command['run'], details?: string) =>
    commands.push({ name, section, args, summary, run, details })
  /** Zmiana stanu: jeden krok historii (atmos.undo() cofa całe polecenie). */
  const change = <A extends unknown[], R>(fn: (...a: A) => R) => (...a: A) => asOneStep(() => fn(...a))

  // --- ogólne ---
  section = 'ogólne'
  def('help', '(polecenie|grupa|temat?)', 'Ten opis; z argumentem szczegóły polecenia, grupy lub tematu.', (topic?: string) => help(topic))
  def('status', '()', 'Co jest już ustawione i jakie polecenie wywołać dalej.', status)
  def('state', '()', 'Cały projekt w metrach: plan, pomieszczenie, telewizor, słuchacz, ściany, meble, osoby, opcje, miarki.', state)
  def('convert', '(punkt)', 'Punkt w każdym układzie naraz: {x,y} m planu, {fwd,right} m od słuchacza, px obrazu.', (v: unknown) => out(toPx(v), true))
  def('distance', '(a, b)', "Odległość [m] między punktami; a i b: id głośnika, 'listener', 'tv', {person: id} albo punkt.", (a: unknown, b: unknown) => {
    const [pa, pb] = [refPx(a), refPx(b)]
    const k = needScale(S())
    return { distance: r(Math.hypot(pb.x - pa.x, pb.y - pa.y) / k), from: out(pa), to: out(pb) }
  }, 'Odległość w rzucie (2D). Dla głośników sufitowych to odległość ich rzutu na podłogę; odległość 3D od uszu podaje atmos.speakers.list().')
  def('undo', '()', 'Cofa ostatnią zmianę (każde polecenie API to jeden krok).', () => { undo(); return status() })
  def('redo', '()', 'Ponawia cofniętą zmianę.', () => { redo(); return status() })

  // --- projekt i plan ---
  section = 'projekt i plan'
  def('project.open', '(źródło)', 'Wczytuje projekt .atmos.json: tekst JSON, obiekt, File/Blob, URL (przeglądarka) albo ścieżka (Node).', async (source: unknown) => {
    const project = await env.openProject(source)
    asOneStep(() => S().openProject(project))
    return status()
  })
  def('project.save', '(cel?)', 'Zapisuje projekt: w przeglądarce pobiera plik (cel = nazwa), w Node zapisuje pod ścieżką.', async (target?: string) => {
    const p = S()
    needPlan(p)
    const where = await env.saveProject(await serializeProject(p), target, p)
    S().markExported()
    return { saved: where }
  }, 'Plik zawiera plan i wszystkie ustawienia, więc operator otworzy go w aplikacji tak samo jak własny eksport.')
  def('project.export', '()', 'Zwraca projekt jako tekst JSON (z obrazem planu w base64; bywa duży).', async () => serializeProject({ ...S(), plan: needPlan(S()) }))
  def('project.share', '()', 'Tylko przeglądarka: wysyła projekt BEZ obrazu planu na serwer MCP i zwraca {code, expires, mcpUrl}.', async () => {
    if (!env.shareProject) return fail('project.share działa tylko w planerze w przeglądarce, który ma ustawiony serwer MCP. W Node agent czyta plik projektu wprost.')
    needScale(S())
    return env.shareProject(S())
  }, 'To samo co „Zaplanuj z AI” w interfejsie. Kod podaje się agentowi połączonemu z serwerem MCP (np. ChatGPT); każdy, kto zna kod, może odczytać projekt, dopóki nie wygaśnie. ' +
    'Wysyłane są wymiary, ściany, meble, osoby z imionami i głośniki; obraz planu i nazwa pliku zostają u operatora. Wywołuj tylko za zgodą operatora.')
  def('project.receive', '(kod, {replace?})', 'Tylko przeglądarka: wczytuje wynik agenta z serwera MCP; zwraca {applied, ...status}.', async (code: string, o?: { replace?: unknown }) => {
    if (!env.receiveProject) return fail('project.receive działa tylko w planerze w przeglądarce, który ma ustawiony serwer MCP.')
    if (typeof code !== 'string') return fail('project.receive: podaj kod wyniku.')
    const applied = await env.receiveProject(code, o?.replace === true)
    return { applied, ...status() }
  }, "applied 'changes': wynik powstał z bieżącego projektu, więc zmieniły się same ustawienia (jeden krok historii, undo cofa). " +
    "'project': wynik otwarto jako nowy projekt bez obrazu planu. Gdy zastąpiłby inny otwarty projekt, polecenie zgłasza błąd, chyba że podasz {replace: true}.")
  def('project.revert', '()', 'Przywraca stan z ostatnio wczytanego lub zapisanego pliku.', () => { revertToFile(); return status() })
  def('project.close', '()', 'Usuwa bieżący projekt (jak „Usuń i wczytaj nowy”). Nie da się cofnąć – najpierw project.save().', () => { S().restart(); return status() })
  def('plan.load', '(źródło, {page}?)', 'Wczytuje nowy plan: File/Blob, URL lub data URL obrazu albo PDF. Tylko przeglądarka.', async (source: unknown, o?: { page?: number }) => {
    if (!env.loadPlan) return fail('Wczytywanie planu działa tylko w przeglądarce. W Node otwórz gotowy projekt: atmos.project.open(ścieżka).')
    const { plan, fileName } = await env.loadPlan(source, o?.page)
    asOneStep(() => S().setPlan(plan, fileName))
    return { ...status(), pages: plan.pages, widthPx: plan.width, heightPx: plan.height }
  }, 'Nowy plan zastępuje bieżący projekt (ustawienia wracają do domyślnych, zostaje wysokość sufitu, uszu i rozmiar TV).')
  def('plan.blank', '()', 'Nowy projekt bez rzutu: pusty arkusz 20 × 20 m z gotową skalą, na którym rysujesz ściany (walls.add). Działa też w Node.', () => {
    asOneStep(() => S().startBlank())
    return { ...status(), widthPx: S().plan!.width, heightPx: S().plan!.height }
  }, 'Dla operatora, który nie ma planu; rzut (plan.load) jest dokładniejszy. Zastępuje bieżący projekt tak jak plan.load, więc najpierw project.save(). ' +
    'Skala jest stała (scale.set nie działa), {x,y} liczysz w metrach od lewego górnego rogu arkusza. Rysuj w środku arkusza, np. pokój 5 × 4 m: ' +
    'atmos.walls.add([{x:7,y:8},{x:12,y:8},{x:12,y:12},{x:7,y:12}], {closed: true}).')
  def('plan.info', '()', 'Rozmiar planu w pikselach i metrach oraz skala.', () => {
    const p = S()
    const plan = needPlan(p)
    const k = pxPerM(p)
    return { fileName: p.fileName, blank: Boolean(plan.blank), widthPx: plan.width, heightPx: plan.height, pxPerM: k && r(k, 4), widthM: k && r(plan.width / k), heightM: k && r(plan.height / k) }
  })
  def('plan.save', '(ścieżka)', 'Tylko Node: zapisuje obraz planu (PNG/JPEG) na dysk, żeby go obejrzeć.', async (target: string) => {
    if (!env.savePlan) return fail('plan.save działa tylko w Node. W przeglądarce zrób zrzut ekranu.')
    return { saved: await env.savePlan({ ...S(), plan: needPlan(S()) }, target) }
  })

  // --- pomieszczenie ---
  section = 'pomieszczenie, skala, telewizor i słuchacz'
  def('room.set', '({ceiling?, ear?})', 'Wysokość pomieszczenia (1,8–8 m) i uszu siedzącej osoby (0,6–1,6 m; Dolby: 1,2).', change((o: { ceiling?: number; ear?: number }) => {
    if (!isObj(o)) fail('Podaj obiekt, np. {ceiling: 2.7}.')
    const next: Partial<Project> = {}
    if (o.ceiling !== undefined) next.ceiling = range(o.ceiling, 1.8, 8, 'ceiling')
    if (o.ear !== undefined) next.ear = range(o.ear, 0.6, 1.6, 'ear')
    S().patch(next)
    return state().room
  }), 'Głośniki trzymają kąty Dolby, więc zmiana wysokości przesuwa w rzucie głośniki sufitowe.')
  def('scale.set', '(a, b, cm) | ({pxPerM})', 'Skala: odcinek a–b na planie {px,py} o długości cm albo wprost piksele na metr.', change((a: unknown, b?: unknown, cm?: number) => {
    const p = S()
    if (needPlan(p).blank) fail('scale.set: pusty arkusz ma stałą skalę. Wymiary pokoju podaj w metrach przez atmos.walls.add(...).')
    if (isObj(a) && isNum(a.pxPerM) && b === undefined) {
      const k = range(a.pxPerM, 0.01, 100000, 'pxPerM')
      p.setRuler({ a: { x: 0, y: 0 }, b: { x: k, y: 0 } }, 100)
    } else {
      const px = (v: unknown) => (isObj(v) && isNum(v.px) && isNum(v.py) ? { x: v.px, y: v.py } : fail('scale.set: końce odcinka podaj w pikselach planu, {px, py}.'))
      const [pa, pb] = [px(a), px(b)]
      if (Math.hypot(pb.x - pa.x, pb.y - pa.y) < 1) fail('scale.set: odcinek jest za krótki.')
      p.setRuler({ a: pa, b: pb }, range(cm, 0.1, 10000, 'cm'))
    }
    return { pxPerM: r(pxPerM(S())!, 4) }
  }), 'Zmiana skali przywraca zalecane ustawienie głośników (odległości w metrach się zmieniły).')
  def('tv.set', "(tv, listener, {axis?})", 'Środek telewizora i główne miejsce odsłuchu, czyli środek głowy widza; oś układu jest prostopadła do ściany z telewizorem (pion albo poziom rzutu).', change((tv: unknown, listener: unknown, o?: { axis?: unknown }) => {
    const axis = o?.axis ?? 'room'
    if (axis !== 'room' && axis !== 'tv') return fail("tv.set: axis to 'room' (domyślnie, oś w pionie albo poziomie rzutu) albo 'tv' (dokładnie na telewizor).")
    const [a, b] = [toPx(tv, 'punkt telewizora'), toPx(listener, 'punkt słuchacza')]
    if (Math.hypot(a.x - b.x, a.y - b.y) < 1) fail('Telewizor i słuchacz nie mogą być w tym samym miejscu.')
    S().setView(a, b, axis)
    if (S().step === 'tv') stepTo('design')
    return { tv: state().tv, listener: state().listener, heading: state().heading }
  }), 'Jak w interfejsie (dwa kliknięcia: telewizor, potem miejsce): oś układu to kierunek miejsce→telewizor zaokrąglony do pionu albo poziomu ' +
    'obrazu planu, więc zestaw stoi symetrycznie względem ścian, także gdy telewizor nie wisi na wprost kanapy (ściany pokoju muszą być na rzucie pionowe i poziome). Telewizor i miejsce zostają dokładnie tam, gdzie je podano; ' +
    "kąt między głosem z C a ekranem ocenia część dialog, a odchyłkę osi od telewizora uwaga off-tv (heading.toTvDeg w state()). {axis: 'tv'} kieruje układ dokładnie na telewizor (jak layout.alignToTv). " +
    `Zeruje obrót układu i przywraca zalecane ustawienie głośników. ${POINT_HELP} Uwaga: {fwd,right} liczy się od starego miejsca odsłuchu.`)
  def('tv.move', '(punkt)', 'Przesuwa telewizor bez zmiany miejsca i ustawienia głośników względem miejsca.', change((v: unknown) => {
    needListener(S())
    S().moveView({ tv: toPx(v, 'punkt telewizora') })
    return { tv: state().tv, heading: state().heading }
  }), `Jak przeciąganie telewizora w kroku tv. Oś idąca równo z rzutem przestawia się, gdy telewizor trafi na inną ścianę; wtedy głośniki obracają się razem z nią. ${POINT_HELP}`)
  def('tv.size', '(cale)', 'Przekątna telewizora (20–200″); tylko do rysowania ekranu.', change((inches: number) => {
    S().patch({ tvInches: range(inches, 20, 200, 'cale') })
    return { inches: S().tvInches }
  }))
  def('listener.move', '(punkt)', 'Przesuwa główne miejsce; głośniki jadą razem z nim (telewizor tylko z opcją tvFollows).', change((v: unknown) => {
    S().moveListener(toPx(v, 'punkt słuchacza'))
    return { listener: state().listener, tv: state().tv }
  }), `Głośniki są zapisane względem słuchacza, więc zachowują kąty i odległości. ${POINT_HELP}`)

  // --- ściany ---
  section = 'ściany'
  def('walls.list', '()', 'Ściany: punkty w metrach i długości.', () => state().walls)
  def('walls.add', '(punkty[], {closed?})', 'Dodaje linię łamaną ściany (min. 2 punkty); closed: true zamyka ją w wielokąt.', change((points: unknown[], o?: { closed?: boolean }) => {
    if (!Array.isArray(points) || points.length < 2) fail('walls.add: podaj tablicę co najmniej 2 punktów.')
    const pts = points.map((v) => toPx(v, 'punkt ściany'))
    if (o?.closed) pts.push(pts[0])
    const id = Math.max(0, ...S().walls.map((w) => w.id)) + 1
    S().patch({ walls: [...S().walls, { id, points: pts }], activeWall: null })
    return state().walls.find((w) => w.id === id)
  }), `Ściany nie muszą się zamykać: w przejściach zostaw przerwę (osobne linie). ${POINT_HELP}`)
  def('walls.remove', '(id)', 'Usuwa linię ściany.', change((id: number) => {
    if (!S().walls.some((w) => w.id === id)) fail(`Nie ma ściany ${id}.`)
    S().removeWall(id)
    return state().walls
  }))
  def('walls.move', '(id, odcinek, punkt)', 'Przesuwa odcinek ściany prostopadle do niego, tak żeby przechodził przez punkt; sąsiednie ściany się dopasowują.', change((id: number, index: number, v: unknown) => {
    const wall = S().walls.find((w) => w.id === id) ?? fail(`Nie ma ściany ${id}.`)
    const [a, b] = [wall.points[index], wall.points[index + 1]]
    if (!Number.isInteger(index) || !a || !b) return fail(`walls.move: odcinek to liczba 0–${wall.points.length - 2}.`)
    const [to, n] = [toPx(v, 'punkt na nowej linii ściany'), wallNormal(a, b)]
    S().moveWall(id, index, (to.x - a.x) * n.x + (to.y - a.y) * n.y)
    return { wall: state().walls.find((w) => w.id === id), area: state().room.area }
  }), `Odcinek n łączy points[n] i points[n+1] z walls.list() (od 0). Powierzchnia pokoju: state().room.area [m²], null, gdy ściany się nie zamykają. Głośniki zostają na miejscu; dosuwa je speakers.fit(). ${POINT_HELP}`)
  def('walls.clear', '()', 'Usuwa wszystkie ściany.', change(() => { S().patch({ walls: [], activeWall: null, hoverWall: null }); return [] }))
  def('walls.distances', '(punkt)', 'Odległości prostopadłe od punktu do najbliższej ściany i najbliższej w innym kierunku.', (v: unknown) => {
    const p = S()
    const k = needScale(p)
    const at = planToLocal(toPx(v), needListener(p), systemHeading(p), k)
    return wallDistances(at, wallSegments(p)).map((w) => ({ distance: r(w.distance), foot: out(localPx(w.foot)) }))
  })

  // --- meble ---
  section = 'meble'
  const furnitureOf = (id: number) => S().furniture.find((f) => f.id === id) ?? fail(`Nie ma mebla ${id}.`)
  const oneFurniture = (id: number) => furnitureOut().find((f) => f.id === id)
  const sizeOf = (o: { width?: unknown; depth?: unknown }) => ({
    ...(o.width === undefined ? {} : { width: range(o.width, FURNITURE_MIN, FURNITURE_MAX, 'width') }),
    ...(o.depth === undefined ? {} : { depth: range(o.depth, FURNITURE_MIN, FURNITURE_MAX, 'depth') }),
  })
  def('furniture.list', '()', 'Meble: środek, wymiary [m] i odstępy boków od ścian.', furnitureOut,
    'Prostokąty równoległe do krawędzi planu: width wzdłuż osi x, depth wzdłuż osi y. walls: odstęp od boku (left, right, top, bottom na planie) do ściany naprzeciw; boku bez ściany nie ma na liście. ' +
    'Meble nie wpływają na oceny: pokazują tylko, gdzie nie ma miejsca na głośnik lub fotel.')
  def('furniture.add', '(punkt?, {name?, width?, depth?})', `Dodaje mebel (do ${MAX_FURNITURE}); punkt = środek, bez niego środek pokoju; domyślnie 1 × 1 m.`, change((v?: unknown, o?: { name?: unknown; width?: unknown; depth?: unknown }) => {
    needScale(S())
    if (S().furniture.length >= MAX_FURNITURE) fail(`Najwyżej ${MAX_FURNITURE} mebli.`)
    const size = sizeOf(o ?? {})
    S().addFurniture(v === undefined || v === null ? undefined : toPx(v, 'środek mebla'))
    const { id } = S().furniture.at(-1)!
    // Najpierw wymiary wokół podanego środka: nowy mebel nie trzyma się jeszcze żadnej ściany.
    const k = needScale(S())
    S().updateFurniture(id, {
      ...(size.width === undefined ? {} : { width: size.width * k }), ...(size.depth === undefined ? {} : { depth: size.depth * k }),
      ...(typeof o?.name === 'string' ? { name: o.name.slice(0, NAME_LENGTH) } : {}),
    })
    return oneFurniture(id)
  }), POINT_HELP)
  def('furniture.move', '(id, punkt)', 'Przesuwa mebel; punkt = nowy środek.', change((id: number, v: unknown) => {
    furnitureOf(id)
    S().updateFurniture(id, { at: toPx(v, 'środek mebla') })
    return oneFurniture(id)
  }), POINT_HELP)
  def('furniture.resize', '(id, {width?, depth?})', `Zmienia wymiary mebla (${FURNITURE_MIN}–${FURNITURE_MAX} m). Bok stojący przy ścianie przy niej zostaje, poza tym zostaje środek.`, change((id: number, o: { width?: unknown; depth?: unknown }) => {
    furnitureOf(id)
    if (!isObj(o)) fail('furniture.resize: podaj obiekt, np. {width: 2.2, depth: 0.9}.')
    S().resizeFurniture(id, sizeOf(o))
    return oneFurniture(id)
  }))
  def('furniture.rename', '(id, nazwa)', `Zmienia nazwę (do ${NAME_LENGTH} znaków; pusta = „Mebel N”).`, change((id: number, name: string) => {
    furnitureOf(id)
    S().updateFurniture(id, { name: String(name ?? '').slice(0, NAME_LENGTH) })
    return oneFurniture(id)
  }))
  def('furniture.remove', '(id)', 'Usuwa mebel.', change((id: number) => {
    furnitureOf(id)
    S().removeFurniture(id)
    return furnitureOut()
  }))

  // --- układ i głośniki ---
  section = 'układ i głośniki'
  def('layouts', '()', 'Dostępne układy z głośnikami, zakresami kątów Dolby i tym, co daje sam system (system).', () => LAYOUTS.map((l) => ({
    id: l.id, name: l.name, description: l.description, system: systemOut(l), receiver: l.receiver ?? null,
    speakers: l.speakers.map((s) => ({
      id: s.id, name: s.name, kind: s.kind, side: s.side,
      ...(s.kind === 'bed' ? { azimuth: s.azimuth } : s.kind === 'top' ? { elevation: s.elevation } : s.kind === 'reflected' ? { host: s.host } : {}),
    })),
  })), 'receiver: tylko układ hybrydowy (głośniki w suficie razem z Atmos Enabled) – co wybrać w amplitunerze dla głośników górnych, nazwy Denon i Marantz; w pozostałych null. ' +
    'Amplituner musi wiedzieć, która para jest w suficie, a która odbija dźwięk.')
  def('compare', '(ids?)', 'Ocena zalecanego ustawienia każdego układu w tym pokoju, bez zmiany projektu.', (ids?: string[]) => {
    const p = S()
    needListener(p)
    needScale(p)
    const list = ids ?? LAYOUTS.map((l) => l.id)
    return list.map((id) => {
      const layout = getLayout(id) ?? fail(`Nieznany układ "${id}".`)
      return withoutTrace(() => {
        S().selectLayout(layout.id)
        const e = evaluation(S())
        return { layout: layout.id, name: layout.name, summary: e.summary, sweetSpot: e.sweetSpot, warnings: e.warnings, system: e.system }
      })
    })
  }, 'summary mówi, jak dobrze każdy układ gra W SWOJEJ skali: 4 w układzie 2.1 i 4 w 5.1.4 to nie to samo. Układy między sobą porównuj polem system (coverage: front, around, above, grade 0–2; rp22Level), a dopiero podobne przez summary. ' +
    'Ustawienie zalecane = kąty idealne, równe odległości (jak do telewizora), dosunięte do ścian. Ręczne poprawki mogą dać wynik lepszy niż tu. Oceny są dla trybu projektu (options mode); w trybie stereo wszystkie układy grają tylko L i R, więc wypadają podobnie.')
  def('layout.select', '(id, {keep?})', 'Wybiera układ i ustawia głośniki w pozycji zalecanej (dosuniętej do ścian); {keep: true} zachowuje ich ustawienie.', change((id: string, o?: { keep?: unknown }) => {
    const p = S()
    needListener(p)
    needScale(p)
    const layout = getLayout(id) ?? fail(`Nieznany układ "${id}". Dostępne: ${LAYOUTS.map((l) => l.id).join(', ')}.`)
    if (o?.keep !== undefined && typeof o.keep !== 'boolean') fail('layout.select: keep to true albo false.')
    if (o?.keep) S().switchLayout(layout.id)
    else S().selectLayout(layout.id)
    showDesign()
    return speakersOut()
  }), 'Domyślnie wszystkie głośniki wracają do ustawienia zalecanego. Z {keep: true} (tak działa wybór systemu w interfejsie) głośniki wspólne dla obu układów zostają na miejscu (nieruszone biorą wzorzec nowego układu, np. Ls 115° w 5.1 → 90° w 7.1; przesunięte poza nowy zakres stają na jego granicy), ' +
    'te z wcześniej wybranego układu wracają tam, gdzie stały, a pozycję zalecaną dostają tylko nowe. Pamięć o nieobecnych głośnikach nie zapisuje się w pliku i znika po speakers.reset oraz po wyborze bez keep.')
  def('layout.rotate', '(kroki, {tv?})', 'Obraca cały układ o kroki × 45° (dodatnie = zgodnie z ruchem wskazówek zegara na planie); {tv: true} razem z telewizorem.', change((steps: number, o?: { tv?: unknown }) => {
    if (!Number.isInteger(steps)) fail('layout.rotate: podaj liczbę całkowitą kroków po 45°.')
    if (o?.tv !== undefined && typeof o.tv !== 'boolean') fail('layout.rotate: tv to true albo false.')
    S().rotateSystem(steps, o?.tv === true)
    return state().heading
  }), 'Domyślnie telewizor zostaje na miejscu, a rotationSteps mówi, o ile układ jest od niego odwrócony. Z {tv: true} (tak działa „Obróć zestaw” w interfejsie, co 90°) ' +
    'telewizor obraca się razem z układem wokół głównego miejsca: rotationSteps się nie zmienia, a kąt głosu do ekranu zostaje ten sam. Telewizor może wtedy wypaść za ścianą – sprawdź state().tv i popraw przez tv.set.')
  def('layout.alignToTv', '()', 'Kieruje układ dokładnie na telewizor (zeruje obrót); oś przestaje iść równo z rzutem, jeśli miejsce nie jest na wprost ekranu.', change(() => { S().alignToTv(); return state().heading }))
  def('layout.alignToRoom', '()', 'Ustawia oś układu w pionie albo poziomie rzutu, w stronę telewizora (zeruje obrót), tak jak tv.set.', change(() => { S().alignToRoom(); return state().heading }),
    'Do projektów z osią skierowaną dokładnie na telewizor albo obróconą. Głośniki zachowują kąty i odległości względem miejsca; pozycje zalecane przywraca ponowne layout.select(id).')
  def('speakers.list', '()', 'Głośniki: pozycja, kąt Dolby i zakres, odległość 3D od uszu, opóźnienie, poziom, odległości od ścian.', speakersOut,
    'Sufitowe mają dwa wymiary: anglePlane="side" oznacza kąt w rzucie bocznym, nie pełną elewację 3D. lateralAlignment podaje linię przedniego L/R, signed rightM i idealRightM [m], deviationM = rightM − idealRightM (dodatnie w prawo), oraz idealAt = przecięcie obu wzorców. toleranceM=null: karty Dolby nie podają liczbowej tolerancji odejścia od linii L/R. Poprawny kąt boczny nie potwierdza poprawnego rozstawu.\n' +
    'idealAngle = kąt wzorcowy, deviationDeg = angle − idealAngle; range obejmuje już dopuszczalne odstępstwa, nie wolno go rozszerzać. Dla C range pozostaje [0,0]; możliwość odsunięcia do 22° to wyjątek planera, nie tolerancja Dolby.\n' +
    'distance: od uszu słuchacza (3D). delayMs i trimDb: wartości startowe do amplitunera. angle: azymut (bed) albo elewacja (top) bez znaku strony. walls: do dwóch najbliższych ścian prostopadle.\n' +
    "Atmos Enabled (kind 'reflected'): at = przetwornik; distance = droga głośnik → sufit → uszy (tę wpisz w amplitunerze, tak zaleca Dolby); " +
    'angle = elewacja punktu odbicia w rzucie bocznym; reflection.height = przetwornik nad podłogą [m], reflection.ratioDb = o ile odbicie ' +
    'przewyższa w głównym miejscu dźwięk prosto z głośnika, reflection.ceilingPoint = punkt odbicia na suficie (tam sufit musi być twardy, bez paneli akustycznych).')
  def('speakers.move', '(id, cel)', 'Przesuwa głośnik; cel: punkt, {azimuth?, distance?} (bed) albo {elevation?, lateral?} (top).', change(moveSpeaker),
    'Kąt wzorcowy odczytasz z idealAngle w speakers.list() lub ideal w layouts(). min/max to granice uwzględniające już tolerancję, a nie sam wzorzec. Jeśli układ się nie mieści, sprawdź inny, np. 5.1.2 zamiast 5.1.4. angleSnap dotyczy tylko myszy: speakers.move zawsze zachowuje precyzję wewnątrz zakresu. ' +
    `Kąty są blokowane do zakresu Dolby jak przy przeciąganiu myszą: wynik mówi, czy cel został przycięty (clamped). Przy symetrii (domyślnie) para lustrzana i linia sufitowych przesuwają się razem – patrz alsoMoved. azimuth i lateral bez znaku: stronę wyznacza głośnik. Wyjątek: C można odsunąć od osi do 22° w każdą stronę, żeby stanął przed telewizorem wiszącym z boku (azimuth ze znakiem, dodatni = w prawo; najprościej speakers.move('C', atmos.state().tv.at)); Dolby podaje dla C 0°, więc odsunięcie zmniejsza sweetSpot, a powyżej 10° daje uwagę center-off-axis. Moduł Atmos Enabled przyjmuje tylko punkt i zostaje najwyżej ${ENABLED.hostMax} m od swojego głośnika (host); przy options enabledIntegrated (domyślnie) stoi na nim na stałe (clamped), a przesunięcie hosta przenosi moduł – też w alsoMoved. ${POINT_HELP}`)
  def('speakers.place', '({id: cel, ...})', 'Kilka ruchów naraz (po kolei, jeden krok historii).', change((targets: Record<string, unknown>) => {
    if (!isObj(targets)) fail('speakers.place: podaj obiekt {id: cel}.')
    return Object.entries(targets).map(([id, t]) => {
      const res = moveSpeaker(id, t)
      return { id, clamped: res.clamped, clampedBy: res.clampedBy, alsoMoved: res.alsoMoved }
    })
  }), 'Przy symetrii późniejszy ruch nadpisuje lustrzane odbicie wcześniejszego, więc podawaj jeden głośnik z pary albo wyłącz symetrię.')
  def('speakers.height', '(metry, id?)', 'Wysokość przetwornika głośników Atmos Enabled nad podłogą; bez id – wszystkich.', change((height: number, id?: string) => {
    const p = S()
    const layout = needLayout(p)
    if (!layout.speakers.some((s) => s.kind === 'reflected')) fail(`Układ ${layout.id} nie ma głośników Atmos Enabled. Takie ma: ${LAYOUTS.filter((l) => l.speakers.some((s) => s.kind === 'reflected')).map((l) => l.id).join(', ')}.`)
    const h = range(height, 0.3, p.ceiling - 0.3, 'height')
    if (id !== undefined && layout.speakers.find((s) => s.id === id)?.kind !== 'reflected')
      fail(`"${id}" nie jest głośnikiem Atmos Enabled. Takie są: ${layout.speakers.filter((s) => s.kind === 'reflected').map((s) => s.id).join(', ')}.`)
    S().setModuleHeight(h, id ?? null)
    return speakersOut().filter((s) => s.kind === 'reflected')
  }), `Dolby: przetwornik na wysokości uszu albo trochę wyżej, ale nie wyżej niż połowa ściany (uwaga enabled-too-high). Wyżej = mniej dźwięku prosto w uszy, więc mocniejsze wrażenie dźwięku z góry (część oceny reflection). Przy symetrii z id zmienia też parę. Moduł stoi na głośniku host albo najwyżej ${ENABLED.hostMax} m od niego; speakers.move przesuwa go w tym promieniu, a przesunięcie głośnika host przenosi moduł.`)
  def('speakers.reset', '()', 'Przywraca ustawienie zalecane.', change(() => { needLayout(S()); S().resetSpeakers(); return speakersOut() }))
  def('speakers.fit', '()', 'Dosuwa głośniki do ścian bez wychodzenia poza kąty Dolby.', change(() => { needLayout(S()); S().fitSpeakers(); return speakersOut() }))
  def('speakers.snap', '(id)', 'Ustawia dokładnie kąt wzorcowy (idealAngle), zachowując promień bed lub rozstaw boczny top.', change((id: string) => {
    const p = S()
    const layout = needLayout(p)
    const def = layout.speakers.find((s) => s.id === id)
    if (!def || (def.kind !== 'bed' && def.kind !== 'top')) fail('speakers.snap: podaj id głośnika na wysokości uszu lub sufitowego z speakers.list().')
    const h = heightAboveEars(p.ceiling, p.ear)
    const pos = placementToLocal(p.placements[id], h)
    return moveSpeaker(id, snapIdeal(def!, pos.fwd, pos.right, h, 360))
  }), 'Działa niezależnie od angleSnap. Dla sufitowych zmienia tylko kąt boczny; oba wymiary ustawia speakers.alignTop(id). Przy symetrii przesuwa też parę lustrzaną. Sprawdź kolizje ze ścianami; wzorzec nie gwarantuje miejsca na montaż.')
  def('speakers.alignTop', '(id)', 'Ustawia sufitowy na przecięciu wzorca kąta bocznego i linii faktycznego przedniego L/R.', change((id: string) => {
    const p = S()
    const layout = needLayout(p)
    const def = layout.speakers.find((s) => s.id === id)
    if (!def || def.kind !== 'top') fail('speakers.alignTop: podaj id głośnika sufitowego z speakers.list().')
    const ref = topReferenceOf(def!, p.placements, heightAboveEars(p.ceiling, p.ear))
    if (!ref) fail('Brak przedniego L/R, względem którego można ustawić sufitowy.')
    return moveSpeaker(id, { fwd: ref!.fwd, right: ref!.right })
  }), 'Wzorzec boczny zależy od aktualnego L/R po tej samej stronie, również przy asymetrii. Zachowuje zasady symetrii projektu i zwraca alsoMoved. Nie obchodzi ograniczeń technicznych i nie omija ścian: sprawdź clamped, behindWall, lateralAlignment oraz evaluate(). Wzorzec za ścianą oznacza potrzebę innego wariantu, np. 5.1.2.')
  def('options.get', '()', 'Opcje projektu.', options)
  def('options.set', '({symmetric?, calibrated?, tvFollows?, showMeasures?, showPeople?, enabledIntegrated?, angleSnap?, mode?})', 'Zmienia opcje projektu.', change((o: Record<string, unknown>) => {
    if (!isObj(o)) fail('options.set: podaj obiekt.')
    for (const [k, v] of Object.entries(o)) {
      if (k === 'mode') {
        if (!MODES.includes(v as Mode)) fail(`Opcja mode: podaj ${MODES.map((m) => `'${m}'`).join(' albo ')}.`)
        continue
      }
      if (!(OPTION_KEYS as readonly string[]).includes(k)) fail(`Nieznana opcja "${k}". Opcje: ${OPTION_KEYS.join(', ')}, mode.`)
      if (typeof v !== 'boolean') fail(`Opcja ${k}: podaj true albo false.`)
    }
    const { enabledIntegrated, ...rest } = o
    S().patch(rest)
    if (typeof enabledIntegrated === 'boolean') S().setEnabledIntegrated(enabledIntegrated)
    return options()
  }), 'symmetric: ruchy lustrzane L–P; calibrated: amplituner wyrównał czas i poziom w głównym miejscu (wpływa na oceny); tvFollows: listener.move przesuwa też telewizor; ' +
    'angleSnap (domyślnie true): przyciąganie myszą do kąta wzorcowego w pobliżu ±2°, a sufitowych również niezależnie do linii L/R. Zasięg chwytania myszy nie jest tolerancją montażową Dolby. false pozwala ustawiać precyzyjnie, nadal wewnątrz zakresu kąta. Nie zmienia speakers.move ani istniejących pozycji; do kąta wzorcowego służy speakers.snap(id), do obu wymiarów sufitowego speakers.alignTop(id). ' +
    'enabledIntegrated (domyślnie true): przetworniki Atmos Enabled wbudowane w głośniki – stoją na nich i nie da się ich odsunąć; false = moduły nakładane, które speakers.move przesuwa do 0,9 m od głośnika; ' +
    "mode: 'film' (domyślnie; filmy i gry, wszystkie głośniki, liczy się ekran) albo 'stereo' (muzyka; grają tylko L, R i SW, ocena sceny między L i R). Zmienia oceny, mapę i uwagi, nie pozycje głośników.")

  // --- osoby ---
  section = 'osoby'
  def('people.list', '()', 'Dodatkowe osoby na planie.', () => state().people)
  def('people.add', '(punkt?, imię?)', `Dodaje osobę (do ${MAX_PEOPLE}); bez punktu siada obok głównego miejsca.`, change((v?: unknown, name?: string) => {
    const p = S()
    needListener(p)
    needScale(p)
    if (p.people.length >= MAX_PEOPLE) fail(`Najwyżej ${MAX_PEOPLE} osób.`)
    if (v === undefined || v === null) S().addPerson()
    else {
      const id = Math.max(0, ...p.people.map((o) => o.id)) + 1
      S().patch({ people: [...p.people, { id, name: '', at: toPx(v, 'miejsce osoby') }] })
    }
    const added = S().people.at(-1)!
    if (typeof name === 'string') S().updatePerson(added.id, { name: name.slice(0, NAME_LENGTH) })
    S().patch({ showPeople: true })
    return state().people.find((o) => o.id === added.id)
  }))
  def('people.move', '(id, punkt)', 'Przesuwa osobę.', change((id: number, v: unknown) => {
    if (!S().people.some((o) => o.id === id)) fail(`Nie ma osoby ${id}.`)
    S().updatePerson(id, { at: toPx(v, 'miejsce osoby') })
    return state().people.find((o) => o.id === id)
  }))
  def('people.rename', '(id, imię)', `Zmienia imię (do ${NAME_LENGTH} znaków; puste = „Osoba N”).`, change((id: number, name: string) => {
    if (!S().people.some((o) => o.id === id)) fail(`Nie ma osoby ${id}.`)
    S().updatePerson(id, { name: String(name ?? '').slice(0, NAME_LENGTH) })
    return state().people.find((o) => o.id === id)
  }))
  def('people.remove', '(id)', 'Usuwa osobę.', change((id: number) => {
    if (!S().people.some((o) => o.id === id)) fail(`Nie ma osoby ${id}.`)
    S().removePerson(id)
    return state().people
  }))

  // --- miarki ---
  section = 'miarki'
  def('measures.list', '()', 'Miarki widoczne na planie z długościami.', measuresOut)
  def('measures.add', '(a, b)', "Dodaje miarkę widoczną dla operatora; końce: id głośnika (podąża za nim), punkt albo {wall: punkt} – ściana najbliższa punktu, koniec naprzeciw drugiego końca.", change((a: unknown, b: unknown) => {
    const p = S()
    needScale(p)
    if (isWallRef(a) && isWallRef(b)) fail('measures.add: najwyżej jeden koniec może być {wall: punkt}.')
    const end = (v: unknown) => (isWallRef(v) ? null : anchorOf(v))
    const [ea, eb] = [end(a), end(b)]
    const at = (x: Anchor | null) => (x ? ('speaker' in x ? speakerPoints(S())[x.speaker] : x.point) : undefined)
    const aa = ea ?? anchorOf(a, at(eb))
    const ab = eb ?? anchorOf(b, at(ea))
    p.addMeasure(aa, ab)
    S().patch({ showMeasures: true })
    return measuresOut().at(-1)
  }), 'Miarka prawie prostopadła do ściany albo prawie pozioma/pionowa zostaje wyprostowana jak w interfejsie. Do samych obliczeń wystarczy atmos.distance(a, b).')
  def('measures.remove', '(id)', 'Usuwa miarkę.', change((id: number) => {
    if (!S().measures.some((m) => m.id === id)) fail(`Nie ma miarki ${id}.`)
    S().removeMeasure(id)
    return measuresOut()
  }))

  // --- ocena ---
  section = 'ocena'
  def('evaluate', '()', 'Oceny głównego miejsca i osób (poziom, części, powód, podpowiedź), obszar najlepszego obrazu i uwagi.', () => evaluation(S()),
    "summary to szybkie porównanie wariantów: worst (najsłabsze miejsce), mean, liczba miejsc na każdym poziomie. Poziomy są porządkowe (4 najlepszy), nie procentowe. Opis modelu: atmos.help('model'). " +
    "seats[].ring to otoczenie z tego miejsca (RP22, parametr 5), osobna skala bez wpływu na level: largestGapDeg (największy kąt w poziomie między sąsiednimi głośnikami), rp22Level (≤50° → 4, ≤60° → 3, ≤80° → 2, więcej → 1) " +
    "i gaps (fromDeg/toDeg względem kierunku patrzenia na ekran, dodatnie w prawo; between, direction). null za ścianą i w trybie stereo.")
  def('probe', '(punkt)', 'Ocena w dowolnym punkcie (jak dymek po najechaniu na mapę).', (v: unknown) => {
    const p = S()
    const layout = needLayout(p)
    const at = planToLocal(toPx(v), needListener(p), systemHeading(p), needScale(p))
    const segments = wallSegments(p)
    const blocked = isBlocked(at, segments)
    const on = playing(layout, sourcesOf(p), p.mode)
    const q = createEvaluator(on.layout, on.sources, p.calibrated, tvLocal(p))(at.fwd, at.right)
    return { at: out(localPx(at)), blocked, ...(blocked ? {} : qualityOut(q)), ring: blocked ? null : ringOut(seatRing(on.layout, on.sources, at.fwd, at.right)) }
  })
  def('map', '({step?})', 'Mapa ocen jako tekst (cyfry 1–4) ze ścianami, głośnikami i osobami; step 0,05–1 m, domyślnie 0,25.', asciiMap)
  def('draw', '({map?})', 'Rzut z głośnikami, ocenami miejsc i mapą jako tekst SVG; {map: false} bez mapy.', (o?: { map?: unknown }) => {
    if (o?.map !== undefined && typeof o.map !== 'boolean') fail('draw: map to true albo false.')
    needScale(S())
    return drawProject(S(), { map: o?.map !== false })
  }, 'Do pokazania operatorowi. Rysuje ściany, meble, telewizor, głośniki i osoby w obrocie widoku operatora (viewRotation). Obrazu wczytanego planu nie zawiera.')
  def('preview', '(fn)', 'Wykonuje fn(atmos) i cofa wszystkie zmiany bez śladu; zwraca wynik fn. Do sprawdzania wariantów.', (fn: (a: unknown) => unknown) => {
    if (typeof fn !== 'function') fail('preview: podaj funkcję, np. atmos.preview(a => { a.speakers.move(...); return a.evaluate().summary }).')
    return withoutTrace(() => {
      const res = fn(api)
      if (res instanceof Promise) fail('preview: funkcja musi być synchroniczna.')
      return res
    })
  })

  // --- interfejs ---
  section = 'interfejs'
  def('ui.goto', `(krok)`, `Przełącza krok kreatora widoczny dla operatora: ${STEPS.join(', ')}.`, change((name: Step | 'height') => {
    const step = name === 'height' ? 'walls' : name
    if (!STEPS.includes(step)) fail(`Nieznany krok "${step}". Kroki: ${STEPS.join(', ')}.`)
    stepTo(step)
    return { step: S().step }
  }), 'Krok, dla którego brakuje danych, jest cofany do ostatniego możliwego. Wysokość pokoju ustawia się w kroku walls; dawna nazwa height też do niego prowadzi. Na pustym arkuszu (plan.blank) nie ma kroku scale.')
  def('view.rotate', '(kroki)', 'Obraca widok rzutu u operatora o kroki × 90° (dodatnie = zgodnie z ruchem wskazówek zegara); zwraca {viewRotation}.', change((steps: number) => {
    if (!Number.isInteger(steps)) fail('view.rotate: podaj liczbę całkowitą kroków po 90°.')
    S().rotateView(steps)
    return { viewRotation: S().viewRotation }
  }), 'Tylko widok (np. telewizor u góry ekranu): nie zmienia pozycji, ocen, osi układu ani współrzędnych w API ({x,y} nadal liczone od lewego górnego rogu obrazu planu). ' +
    'viewRotation 0–3 to ćwiartki; zapisuje się w pliku projektu, ale nie jest krokiem historii (undo go nie cofa).')

  // ---------- help ----------
  const sections = [...new Set(commands.map((c) => c.section))]
  const line = (c: Command) => `  atmos.${c.name}${c.args} – ${c.summary}`
  function help(topic?: string): string {
    if (topic === undefined) {
      return [
        `Atmos Planer – API dla agentów AI (wersja kontraktu ${API_VERSION}, środowisko: ${env.kind}).`,
        'Wszystko, co operator robi myszą, zrobisz tu poleceniem. Jednostki: metry i stopnie; wyniki to zwykłe obiekty JSON.',
        'Każde polecenie zmieniające projekt to jeden krok historii (atmos.undo()). Błędy rzucają AtmosError z podpowiedzią.',
        `Tematy: ${Object.keys(TOPICS).map((t) => `atmos.help('${t}')`).join(', ')}. Szczegóły polecenia: atmos.help('speakers.move').`,
        '',
        ...sections.flatMap((g) => [`${g}:`, ...commands.filter((c) => c.section === g).map(line)]),
      ].join('\n')
    }
    if (topic in TOPICS) return TOPICS[topic]
    const c = commands.find((x) => x.name === topic || x.name === topic.replace(/^atmos\./, ''))
    if (c) return [line(c).trim(), ...(c.details ? ['', c.details] : [])].join('\n')
    const inGroup = commands.filter((x) => x.name.startsWith(`${topic}.`))
    if (inGroup.length) return inGroup.map(line).join('\n')
    return `Nie znam "${topic}". Wywołaj atmos.help(), żeby zobaczyć listę.`
  }

  // ---------- obiekt atmos ----------
  const api: Record<string, unknown> = { version: API_VERSION }
  for (const c of commands) {
    const parts = c.name.split('.')
    let node = api
    for (const key of parts.slice(0, -1)) node = (node[key] ??= {}) as Record<string, unknown>
    node[parts.at(-1)!] = c.run
  }
  Object.defineProperty(api, 'commands', { value: commands.map((c) => c.name), enumerable: false })
  return api as AtmosApi
}

/** Luźny typ: argumenty sprawdzamy w czasie działania, bo wywołują je agenci z konsoli. */
export type AtmosApi = Record<string, any> & { version: string; commands: string[]; help: (topic?: string) => string }
