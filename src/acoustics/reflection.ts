import type { Local } from './geometry'

/**
 * Fizyka głośników Dolby Atmos Enabled (dźwięk odbity od sufitu). Opis, źródła i założenia: docs/akustyka.md, rozdz. 3.
 *
 * Sufit traktujemy jak lustro (odbicie zwierciadlane): dźwięk odbity dociera do słuchacza tak, jakby wychodził
 * ze źródła pozornego – głośnika odbitego symetrycznie względem płaszczyzny sufitu. Źródło pozorne nie zależy
 * od miejsca słuchacza, więc czas, poziom i kierunek odbicia liczymy jak dla zwykłego głośnika w tym punkcie.
 *
 * Część dźwięku trafia do słuchacza prosto z głośnika („przeciek”). W płaszczyźnie pionowej efekt pierwszeństwa
 * jest słaby (Lee 2011, Wallis i Lee 2016), więc o kierunku decyduje różnica poziomów odbicia i przecieku.
 */

/** Pochylenie przetwornika od pionu w stronę słuchacza: 18–22°, nominalnie 20° (patent Dolby US 10 728 692). */
export const TILT_DEG = 20
/**
 * Minimalne tłumienie przecieku wymagane przez Dolby: odpowiedź na osi przetwornika względem odpowiedzi w kierunku
 * słuchacza (70° od osi) ≥ 5 dB przy 5 kHz i ≥ 10 dB przy 10 kHz (US 10 728 692). Bierzemy 10 dB, bo wskazówki
 * wysokości leżą powyżej ok. 5 kHz (filtr Dolby: szczyt przy 7 kHz, wcięcie przy 12 kHz). Certyfikowany głośnik może
 * tłumić mocniej – wtedy model jest ostrożny.
 */
export const DIRECT_REJECTION_DB = 10
export const DIRECT_AXIS_DEG = 70
/** Strata na odbiciu od płyty gipsowo-kartonowej przy 4 kHz: α ≈ 0,09 → 10·log10(1 − α) ≈ −0,4 dB (tabele pochłaniania). */
export const CEILING_LOSS_DB = 0.4
/**
 * O ile odbicie musi przewyższać przeciek, żeby dostać poziom 4, 3 i 2 [dB].
 * 6 dB: obraz całkowicie w górnym źródle (Lee, AES 131st Convention 2011: 6–7 dB dla opóźnień do 5 ms). 3 dB: odbicie wyraźnie przeważa
 * (założenie: połowa progu). 0 dB: odbicie głośniejsze od przecieku, obraz bliżej sufitu niż głośnika (założenie,
 * zgodne z uśrednianiem kierunków w płaszczyźnie pośrodkowej – Dizon i Litovsky 2004). Niżej dominuje bliski głośnik.
 */
export const REFLECTION_DB = [6, 3, 0] as const

/** Zalecenia Dolby (Installation Guidelines 2018 i biała księga Dolby Atmos Enabled Speaker Technology 2016). */
export const ENABLED = {
  /** Sufit płaski i odbijający: projektowo 2,3–3,66 m, działa do 4,3 m (bardziej rozmyty dźwięk) */
  ceilingMin: 2.3,
  ceilingIdeal: 3.66,
  ceilingMax: 4.3,
  /** Co najmniej 0,9 m od słuchaczy, najlepiej 1,5 m lub więcej */
  listenerMin: 0.9,
  listenerIdeal: 1.5,
  /** Moduł na głośniku albo najwyżej 0,9 m od niego */
  hostMax: 0.9,
  /** Nie wyżej niż połowa wysokości ściany */
  maxWallFraction: 0.5,
} as const

const RAD = Math.PI / 180
const DIRECTIVITY_K = DIRECT_REJECTION_DB / (1 - Math.cos(DIRECT_AXIS_DEG * RAD))

/**
 * Kierunkowość przetwornika [dB względem osi]. Założenie: osiowo symetryczna, gładka funkcja (1 − cos θ) dopasowana
 * do minimalnego wymagania Dolby (−10 dB przy 70°). Daje ok. −1,7 dB przy 27° i −20 dB do tyłu (110°).
 */
export const directivityDb = (offAxisRad: number) => -DIRECTIVITY_K * (1 - Math.cos(offAxisRad))

/** Źródło pozorne: głośnik odbity względem sufitu. h = wysokość sufitu nad uszami. */
export const imageSource = (pos: Local, h: number): Local => ({ ...pos, up: 2 * h - pos.up })

/** Wysokość sufitu nad uszami odtworzona z głośnika i jego obrazu. */
export const ceilingOf = (pos: Local, image: Local) => (pos.up + image.up) / 2

/** Oś przetwornika: pochylona o TILT_DEG od pionu w stronę głównego miejsca (tak ustawia się głośnik). */
function axisOf(pos: Local): [number, number, number] {
  const l = Math.hypot(pos.fwd, pos.right)
  const s = Math.sin(TILT_DEG * RAD)
  return l < 1e-9 ? [0, 0, 1] : [(-pos.fwd / l) * s, (-pos.right / l) * s, Math.cos(TILT_DEG * RAD)]
}
const angle = (a: [number, number, number], b: [number, number, number]) => {
  const n = Math.hypot(...b)
  return n < 1e-9 ? 0 : Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / n)))
}

export interface ReflectionAt {
  /** Droga głośnik → sufit → uszy [m] */
  path: number
  /** Poziom odbicia: 1/r, kierunkowość i strata na suficie [dB] */
  reflectedDb: number
  /** Poziom przecieku prosto z głośnika [dB] */
  directDb: number
  /** Przewaga odbicia nad przeciekiem [dB]; o kierunku decyduje ta wartość */
  ratioDb: number
  /** Punkt odbicia na suficie (rzut na podłogę) */
  ceilingPoint: { fwd: number; right: number }
  /** Kąt od osi przetwornika do promienia, który po odbiciu trafia w uszy [°] */
  offAxisDeg: number
}

/** Odbicie od sufitu w punkcie (fwd, right) na wysokości uszu. */
export function reflectionAt(pos: Local, image: Local, fwd = 0, right = 0): ReflectionAt {
  const axis = axisOf(pos)
  const df = fwd - pos.fwd
  const dr = right - pos.right
  // Promień od głośnika do uszu odbitych w suficie (2h nad uszami) biegnie do punktu odbicia;
  // ma tę samą długość co promień od źródła pozornego do uszu.
  const toCeiling: [number, number, number] = [df, dr, image.up]
  const toEar: [number, number, number] = [df, dr, -pos.up]
  const path = Math.max(0.3, Math.hypot(...toCeiling))
  const direct = Math.max(0.3, Math.hypot(...toEar))
  const offAxis = angle(axis, toCeiling)
  const reflectedDb = directivityDb(offAxis) - 20 * Math.log10(path) - CEILING_LOSS_DB
  const directDb = directivityDb(angle(axis, toEar)) - 20 * Math.log10(direct)
  // Punkt odbicia dzieli drogę poziomą w stosunku wysokości: głośnik → sufit (h − up) i sufit → uszy (h).
  const h = ceilingOf(pos, image)
  const t = (h - pos.up) / Math.max(1e-9, image.up)
  return {
    path, reflectedDb, directDb, ratioDb: reflectedDb - directDb,
    ceilingPoint: { fwd: pos.fwd + df * t, right: pos.right + dr * t },
    offAxisDeg: offAxis / RAD,
  }
}
