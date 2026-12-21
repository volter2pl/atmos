import { idealAngle, placementToLocal, toDeg, toRad, topReference, wrapDeg, type Local, type Placements } from './geometry'
import { SURROUND, type Layout, type SpeakerDef } from './layouts'
import { imageSource, reflectionAt, REFLECTION_DB } from './reflection'

/**
 * Ocena odsłuchu w punkcie. Opis, źródła i ograniczenia: docs/akustyka.md.
 * Liczymy dźwięk bezpośredni (czas dotarcia, poziom 1/r, kierunek) – to on decyduje o lokalizacji.
 */
export const SPEED_OF_SOUND = 343 // m/s, 20 °C
/** Powyżej ok. 1 ms źródło słychać z bliższego głośnika (prawo pierwszej fali). */
export const PRECEDENCE_MS = 1
/** Od tej różnicy czasu uprzedzamy o przesuniętych dźwiękach z przodu – założenie: nieco przed PRECEDENCE_MS. */
export const SHIFT_NOTICE_MS = 0.7
/** Granica obszaru stereo według Bauera. */
export const LEVEL_LIMIT_DB = 3
/** Rozmycie lokalizacji: płaszczyzna pozioma / pośrodkowa (Blauert). */
export const BLUR_BED_DEG = 10
export const BLUR_TOP_DEG = 20

/** 4 = bardzo dobrze, 3 = dobrze, 2 = słabiej, 1 = dominuje bliski głośnik. */
export type Level = 1 | 2 | 3 | 4
export type PartId = 'dialog' | 'stage' | 'screen' | 'surround' | 'top' | 'reflection'
/**
 * Największa różnica poziomów między głośnikami grupy [dB] dla poziomów 4, 3 i 2.
 * Progi: CEDIA/CTA-RP22, parametry 4, 6 i 10 (Performance Level 3, 2 i 1). Przypisanie do naszych nazw to założenie.
 */
export const SPREAD_DB = { screen: [4, 5, 6], surround: [4, 6, 10], top: [5, 8, 12] } as const
/** Kąt między głosem z C a obrazem akceptowany dla mowy: słuchacze wprawni / niewprawni (Komiyama 1989). */
export const DIALOG_DEG = [11, 20] as const
/** Surround tylny pod mniejszym kątem słychać już z przodu – założenie: 90° minus rozmycie lokalizacji. */
export const SURROUND_FRONT_DEG = 80
/**
 * Surround boczny może stać najwyżej tyle przed miejscem [m] (RP22 5.6.1: strefa boczna sięga do 500 mm przed pierwszy rząd).
 * Dalej słychać go z przodu. Mierzymy wzdłuż osi zestawu, jak rzędy w RP22.
 */
export const SIDE_FORWARD_M = 0.5
/**
 * Przesunięcie źródła pozornego między dwoma głośnikami, jako ułamek drogi od środka do głośnika (Wittek i Theile 2002):
 * 7,5% na dB i 13% na 0,1 ms; oba wpływy się sumują. Zależność jest liniowa do ok. 75%, dalej przycinamy ją do 100%.
 */
export const PHANTOM_PER_DB = 0.075
export const PHANTOM_PER_MS = 1.3
export const phantomShift = (levelDb: number, leadMs: number) =>
  Math.max(-1, Math.min(1, levelDb * PHANTOM_PER_DB + leadMs * PHANTOM_PER_MS))

/**
 * Scena stereo (muzyka). Badań o tym, jakie przesunięcie wokalu słuchacze akceptują bez obrazu, nie znaleźliśmy, więc progi to
 * założenia. Oba są ułamkiem drogi od środka sceny do głośnika: 1/3 to rozmycie lokalizacji (10°) przy zalecanej scenie 60°,
 * 3/4 to granica liniowości z pracy Witteka i Theilego. Wspólna miara jest konieczna: próg w stopniach obok progu w ułamku
 * schodziłyby się daleko od głośników, gdzie cała połowa sceny ma kilkanaście stopni.
 */
export const STAGE_CENTER = 1 / 3
export const STAGE_SHIFT = 0.75
/** Najwęższa scena, jaką dopuszcza ITU-R BS.1116-3: odległość do 1,7 rozstawu L–R, czyli 2·asin(1/3,4) [°]. Węższą tylko opisujemy, bez wpływu na poziom. */
export const STAGE_MIN_DEG = 34
/** Kąt między L i R zalecany dla muzyki (RP22 5.5.1, EBU Tech 3276, ITU-R BS.1116-3) [°] */
export const STAGE_IDEAL_DEG = 60

export interface Part {
  level: Level
  /** Różnica poziomów w grupie [dB]; dla dialogów kąt między głosem a obrazem, dla sceny przesunięcie jej środka [°] */
  value: number
  /** Najgłośniejszy głośnik grupy */
  loudest?: SpeakerDef
  /** Głośnik, od którego zależy wartość (dla odbicia: ten z najmniejszą przewagą odbicia) */
  speaker?: SpeakerDef
  /** Głośnik słychać z niewłaściwej strony albo z przodu; obniża ocenę o jeden poziom (założenie) */
  issue?: 'side' | 'front' | 'narrow'
  /** Scena stereo: kąt między L i R widziany z miejsca [°]; issue 'narrow' = scena wąska (nie zmienia poziomu) */
  width?: number
  /** Dialogi: głos to źródło pozorne między L i R (system bez głośnika centralnego); speaker = głośnik, do którego ucieka */
  phantom?: boolean
  /** Źródło pozorne przeszło całkiem do głośnika `speaker` */
  collapsed?: boolean
}

export interface Quality {
  /** Poziom najsłabszej części */
  level: Level
  parts: Partial<Record<PartId, Part>>
  /** > 0 wewnątrz obszaru najdokładniejszego obrazu; 0 na granicy */
  margin: number
  frontDelayMs: number
}

export interface Source {
  def: SpeakerDef
  /** Fizyczne miejsce głośnika (dla Atmos Enabled: przetwornika) */
  pos: Local
  /** Atmos Enabled: źródło pozorne – głośnik odbity w suficie; z tego kierunku przychodzi odbicie */
  image?: Local
}

/** Źródła dźwięku dla ustawienia; h = wysokość sufitu nad uszami. */
export function toSources(layout: Layout, placements: Placements, h: number): Source[] {
  return layout.speakers
    .filter((def) => placements[def.id])
    .map((def) => {
      const pos = placementToLocal(placements[def.id], h)
      return def.kind === 'reflected' ? { def, pos, image: imageSource(pos, h) } : { def, pos }
    })
}

/** Skąd słuchacz słyszy głośnik: dla Atmos Enabled ze źródła pozornego w suficie. */
export const heardFrom = (s: Source) => s.image ?? s.pos

/** Poziom głośnika w punkcie [dB]: 1/r, a dla Atmos Enabled także kierunkowość i strata na suficie. */
export const levelAt = (s: Source, fwd = 0, right = 0) =>
  s.image ? reflectionAt(s.pos, s.image, fwd, right).reflectedDb : -20 * Math.log10(Math.max(0.3, distance3(s.pos, fwd, right)))

const excess = (v: number, min: number, max: number) => Math.max(0, min - v, v - max)

/**
 * Głośnik słychać ze złej strony. Surround tylny stoi za miejscami (RP22 5.6.1), więc z miejsca obok jego linii słychać go
 * prawie dokładnie z tyłu: liczy się wtedy kąt po drugiej stronie, porównany z rozmyciem lokalizacji. Inne głośniki: sam znak.
 */
function crossed({ def, pos }: Source, fwd: number, right: number) {
  const across = -def.side * (pos.right - right)
  if (across <= 0) return false
  return !(def.kind === 'bed' && def.back) || toDeg(Math.atan2(across, Math.abs(pos.fwd - fwd))) > BLUR_BED_DEG
}

export const distance3 = (s: Local, fwd = 0, right = 0) => Math.hypot(s.fwd - fwd, s.right - right, s.up)

const spreadLevel = (db: number, [l4, l3, l2]: readonly [number, number, number]): Level =>
  db <= l4 ? 4 : db <= l3 ? 3 : db <= l2 ? 2 : 1

/**
 * Zwraca szybką funkcję oceny (fwd, right) -> Quality dla zadanego ustawienia głośników.
 * tv: środek ekranu w układzie słuchacza; bez niego nie oceniamy zgodności dialogów z obrazem.
 */
export function createEvaluator(layout: Layout, sources: Source[], calibrated: boolean, tv: { fwd: number; right: number } | null = null) {
  const active = sources.filter((s) => s.def.kind !== 'sub')
  const index = new Map(active.map((s, i) => [s.def.id, i]))
  const front = layout.frontPairs.map(([a, b]) => [index.get(a)!, index.get(b)!] as const)
  const screen = [...new Set(front.flat())]
  const ids = (test: (s: Source, i: number) => boolean) => active.flatMap((s, i) => (test(s, i) ? [i] : []))
  const surround = ids((s, i) => s.def.kind === 'bed' && !screen.includes(i))
  const top = ids((s) => s.def.kind === 'top' || s.def.kind === 'reflected')
  const reflected = ids((s) => s.image !== undefined)
  const heard = active.map(heardFrom)
  const ref = heard.map((p) => Math.max(0.3, distance3(p)))
  const refLevel = active.map((s) => levelAt(s))
  const centerIdx = index.get('C')
  const [li, ri] = [index.get('L')!, index.get('R')!]
  // Bez głośnika centralnego osią odniesienia jest środek odcinka L–R.
  const center = centerIdx !== undefined ? active[centerIdx].pos
    : { fwd: (active[li].pos.fwd + active[ri].pos.fwd) / 2, right: (active[li].pos.right + active[ri].pos.right) / 2, up: 0 }

  return (fwd: number, right: number): Quality => {
    const n = active.length
    const time = new Array<number>(n)
    const level = new Array<number>(n)
    let mean = 0
    for (let i = 0; i < n; i++) {
      // Dla Atmos Enabled droga przez sufit: odległość do źródła pozornego.
      const d = Math.max(0.3, distance3(heard[i], fwd, right))
      // Kalibracja amplitunera wyrównuje czas i poziom, ale tylko w punkcie odsłuchu.
      time[i] = ((d - (calibrated ? ref[i] : 0)) / SPEED_OF_SOUND) * 1000
      level[i] = levelAt(active[i], fwd, right) - (calibrated ? refLevel[i] : 0)
      mean += level[i] / n
    }

    let frontDelayMs = 0
    for (const [a, b] of front) frontDelayMs = Math.max(frontDelayMs, Math.abs(time[b] - time[a]))
    let levelDevDb = 0
    for (let i = 0; i < n; i++) levelDevDb = Math.max(levelDevDb, Math.abs(level[i] - mean))

    // Kąty względem linii słuchacz -> miejsce centralnego na osi zestawu („center-front reference” Dolby). Centralny
    // odsunięty w stronę telewizora nie przekręca kątów pozostałych głośników; jego odchylenie liczymy osobno.
    const axis = Math.atan2(-right, center.fwd - fwd)
    const c = Math.cos(axis)
    const s = Math.sin(axis)
    let blurRatio = 0
    let surroundInFront = false
    for (let i = 0; i < n; i++) {
      const { def, pos } = active[i]
      const df = pos.fwd - fwd
      const dr = pos.right - right
      const f = df * c + dr * s
      const r = -df * s + dr * c
      if (def.kind === 'bed' && def.side !== 0) {
        const az = wrapDeg(toDeg(Math.atan2(r, f)) * def.side)
        blurRatio = Math.max(blurRatio, excess(az, def.azimuth.min, def.azimuth.max) / BLUR_BED_DEG)
        if (surround.includes(i) && (def.back ? Math.abs(az) < SURROUND_FRONT_DEG : pos.fwd - fwd > SIDE_FORWARD_M)) surroundInFront = true
      } else if (def.kind === 'bed') {
        blurRatio = Math.max(blurRatio, excess(toDeg(Math.atan2(r, f)), def.azimuth.min, def.azimuth.max) / BLUR_BED_DEG)
      } else if (def.kind === 'top') {
        // Atmos Enabled nie ma kątów Dolby, więc nie wchodzi do tego warunku.
        blurRatio = Math.max(blurRatio, excess(toDeg(Math.atan2(pos.up, f)), def.elevation.min, def.elevation.max) / BLUR_TOP_DEG)
      }
    }

    // Kierunek głosu [°]: głośnik centralny albo źródło pozorne między L i R, które ucieka do głośnika bliższego i głośniejszego.
    const bearing = (l: { fwd: number; right: number }) => toDeg(Math.atan2(l.right - right, l.fwd - fwd))
    let voice = bearing(center)
    let shift = 0
    let halfStage = 0
    if (centerIdx === undefined) {
      const [al, ar] = [bearing(active[li].pos), bearing(active[ri].pos)]
      const half = wrapDeg(ar - al) / 2
      halfStage = Math.abs(half)
      shift = phantomShift(level[ri] - level[li], time[li] - time[ri])
      voice = al + half * (1 + shift)
      blurRatio = Math.max(blurRatio, layout.stereo ? Math.abs(shift) / STAGE_CENTER : Math.abs(half * shift) / BLUR_BED_DEG)
    }

    const part = (group: number[], limits: readonly [number, number, number], checkSide = true, inFront = false): Part => {
      let hi = group[0]
      let lo = group[0]
      let wrongSide = false
      for (const i of group) {
        if (level[i] > level[hi]) hi = i
        if (level[i] < level[lo]) lo = i
        if (checkSide && crossed(active[i], fwd, right)) wrongSide = true
      }
      // RP22 zakłada wyrównane poziomy. Bez kalibracji porównujemy grupę także z głośnikami przednimi (założenie).
      if (!calibrated) for (const i of screen) {
        if (level[i] > level[hi]) hi = i
        if (level[i] < level[lo]) lo = i
      }
      const value = level[hi] - level[lo]
      const issue = wrongSide ? 'side' : inFront ? 'front' : undefined
      const raw = spreadLevel(value, limits)
      return { level: (issue ? Math.max(1, raw - 1) : raw) as Level, value, loudest: active[hi].def, issue }
    }
    // Strona liczy się dla otoczenia i sufitu; z przodu L i R wyznaczają tylko szerokość sceny.
    const parts: Quality['parts'] = { screen: part(screen, SPREAD_DB.screen, false) }
    if (surround.length) parts.surround = part(surround, SPREAD_DB.surround, true, surroundInFront)
    if (top.length) parts.top = part(top, SPREAD_DB.top)
    if (reflected.length) {
      // Najsłabszy moduł: najmniejsza przewaga odbicia nad dźwiękiem prosto z głośnika.
      let worst = reflected[0]
      let value = Infinity
      for (const i of reflected) {
        const v = reflectionAt(active[i].pos, active[i].image!, fwd, right).ratioDb
        if (v < value) [worst, value] = [i, v]
      }
      parts.reflection = { level: spreadLevel(-value, [-REFLECTION_DB[0], -REFLECTION_DB[1], -REFLECTION_DB[2]]), value, speaker: active[worst].def }
    }
    if (layout.stereo) {
      const value = halfStage * Math.abs(shift)
      parts.stage = {
        level: Math.abs(shift) > STAGE_SHIFT ? 2 : Math.abs(shift) <= STAGE_CENTER ? 4 : 3, value, width: 2 * halfStage, phantom: true,
        ...(2 * halfStage < STAGE_MIN_DEG ? { issue: 'narrow' as const } : {}),
        ...(Math.abs(shift) >= 1 ? { collapsed: true } : {}),
        ...(Math.abs(shift) > 0.05 ? { speaker: active[shift > 0 ? ri : li].def } : {}),
      }
    } else if (tv) {
      const value = Math.abs(wrapDeg(voice - bearing(tv)))
      parts.dialog = {
        // Głos w całości w jednym głośniku: stereo się tu rozpadło, choćby ten głośnik stał blisko obrazu (założenie).
        level: Math.abs(shift) >= 1 ? 2 : value <= DIALOG_DEG[0] ? 4 : value <= DIALOG_DEG[1] ? 3 : 2, value,
        ...(Math.abs(shift) >= 1 ? { collapsed: true } : {}),
        ...(centerIdx === undefined ? { phantom: true } : {}),
        ...(Math.abs(shift) > 0.05 ? { speaker: active[shift > 0 ? ri : li].def } : {}),
      }
    }
    return {
      level: Math.min(...Object.values(parts).map((q) => q.level)) as Level,
      parts,
      margin: Math.min(1 - frontDelayMs / PRECEDENCE_MS, 1 - levelDevDb / LEVEL_LIMIT_DB, 1 - blurRatio),
      frontDelayMs,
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
  /** Poziom 1–4; 0 poza mapą */
  level: Uint8Array
  margin: Float32Array
  /** 1, gdy węzeł leży wewnątrz wielokąta głośników na wysokości uszu */
  inside: Uint8Array
  validArea: number
  validWidth: number
  validDepth: number
}

/** Siatka ocen na obszarze wyznaczonym przez głośniki na wysokości uszu. */
export function computeGrid(layout: Layout, sources: Source[], calibrated: boolean, visible: (fwd: number, right: number) => boolean = () => true, tv: { fwd: number; right: number } | null = null, step = 0.05): QualityGrid {
  const evaluate = createEvaluator(layout, sources, calibrated, tv)
  const beds = sources.filter((s) => s.def.kind === 'bed').map((s) => s.pos)
  const hull = [...beds, ...(layout.speakers.some((s) => s.kind === 'bed' && s.azimuth.max > 90) ? [] : rearCorners(beds))]
    .sort((a, b) => Math.atan2(a.right, a.fwd) - Math.atan2(b.right, b.fwd))
  const fs = hull.map((p) => p.fwd)
  const rs = hull.map((p) => p.right)
  // Siatka wyrównana do punktu odsłuchu, żeby (0,0) był jej węzłem.
  const fwd0 = Math.floor(Math.min(...fs) / step) * step
  const right0 = Math.floor(Math.min(...rs) / step) * step
  const rows = Math.round((Math.ceil(Math.max(...fs) / step) * step - fwd0) / step) + 1
  const cols = Math.round((Math.ceil(Math.max(...rs) / step) * step - right0) / step) + 1
  const level = new Uint8Array(rows * cols)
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
      level[k] = q.level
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
    fwd0, right0, step, cols, rows, level, margin, inside,
    validArea: valid * step * step,
    validWidth: extent(0, 1) + extent(0, -1),
    validDepth: extent(1, 0) + extent(-1, 0),
  }
}

/**
 * System bez surroundów nie otacza słuchacza, więc jego głośniki nie wyznaczają obszaru mapy. Zamykamy go tam, gdzie stałyby
 * surroundy: mapa obejmuje tę samą część pokoju co w innych układach (tylko zasięg rysunku, bez wpływu na ocenę).
 */
function rearCorners(beds: Local[]): Local[] {
  const d = Math.max(...beds.map((p) => Math.hypot(p.fwd, p.right)))
  const a = toRad(SURROUND.ideal)
  return [-1, 1].map((side) => ({ fwd: d * Math.cos(a), right: side * d * Math.sin(a), up: 0 }))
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
  /** Kąt wzorcowy; range to zakres z uwzględnioną tolerancją montażową. */
  idealAngle: number | null
  /** Dla sufitowych: wzorzec obu osi i odchylenie boczne. Brak liczbowej tolerancji Dolby dla linii L/R. */
  topReference: (NonNullable<ReturnType<typeof topReference>> & { actualRight: number; deviation: number }) | null
  distance: number
  /** Opóźnienie i korekta poziomu do ustawienia w amplitunerze */
  delayMs: number
  trimDb: number
  /** Kąt od pionu, pod jakim głośnik sufitowy „widzi” słuchacza */
  offAxisDeg: number | null
  /** Atmos Enabled: odbicie w głównym miejscu */
  reflection: {
    /** Przewaga odbicia nad dźwiękiem prosto z głośnika [dB] */
    ratioDb: number
    /** Punkt odbicia na suficie (rzut na podłogę) – tu sufit musi odbijać dźwięk */
    ceilingPoint: { fwd: number; right: number }
    /** Wysokość przetwornika nad uszami [m] */
    up: number
  } | null
}

/**
 * Odczyty dla amplitunera w głównym miejscu. Atmos Enabled: odległość to droga głośnik → sufit → uszy (tak każe
 * ją wpisać Dolby), kąt to elewacja punktu odbicia w rzucie bocznym, a poziom uwzględnia kierunkowość.
 */
export function speakerReadouts(sources: Source[]): SpeakerReadout[] {
  const main = sources.filter((s) => s.def.kind !== 'sub')
  const far = Math.max(...main.map((s) => distance3(heardFrom(s))))
  const quietest = Math.min(...main.map((s) => levelAt(s)))
  return sources.map((s) => {
    const { def, pos } = s
    const heard = heardFrom(s)
    const distance = distance3(heard)
    const isSub = def.kind === 'sub'
    const refl = s.image ? reflectionAt(pos, s.image) : null
    const ref = topReference(def, sources.find((front) => front.def.id === (def.side < 0 ? 'L' : 'R'))?.pos.right, pos.up)
    return {
      def,
      angle:
        def.kind === 'bed' ? Math.abs(toDeg(Math.atan2(pos.right, pos.fwd)))
        : def.kind === 'top' || def.kind === 'reflected' ? toDeg(Math.atan2(heard.up, heard.fwd))
        : null,
      range:
        def.kind === 'bed' ? [def.azimuth.min, def.azimuth.max]
        : def.kind === 'top' ? [def.elevation.min, def.elevation.max]
        : null,
      idealAngle: idealAngle(def),
      topReference: ref && { ...ref, actualRight: pos.right, deviation: pos.right - ref.right },
      distance,
      delayMs: isSub ? 0 : ((far - distance) / SPEED_OF_SOUND) * 1000,
      trimDb: isSub ? 0 : quietest - levelAt(s),
      offAxisDeg: def.kind === 'top' ? toDeg(Math.atan2(Math.hypot(pos.fwd, pos.right), pos.up)) : null,
      reflection: refl && { ratioDb: refl.ratioDb, ceilingPoint: refl.ceilingPoint, up: pos.up },
    }
  })
}

/** Odchylenie kierunku układu od kierunku na telewizor [°]. */
export const headingError = (heading: number, toTv: number) => Math.abs(wrapDeg(toDeg(heading - toTv)))
export const rotateHeading = (base: number, steps: number) => base + toRad(45 * steps)
