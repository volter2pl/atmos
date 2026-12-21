/**
 * Definicje układów głośników. Wszystkie kąty pochodzą z kart Dolby w /notes:
 *  - 5.1.4: sell-sheet-5.1.4-mounted.pdf
 *  - 5.1.2: 5_1_2_overhead_speakers_setup.pdf
 *  - 5.1.4 z głośnikami Dolby Atmos Enabled: 5_1_4_atmos_enabled_speaker_setup.pdf
 *  - 2.1: 2_1_virtual_speakers.pdf
 *  - 5.1.4 hybrydowy, sufitowe z przodu i Atmos Enabled z tyłu: 5_1_4_hybrid_overhead_dolby_atmos_enabled_speaker_setup.pdf
 *  - 7.1.2: 7_1_2_overhead_speaker_setup.pdf
 *
 * Nowy układ = nowy wpis na końcu LAYOUTS; reszta aplikacji nie wymaga zmian. Kolejność widzą agenci (layouts, compare),
 * a interfejs układa systemy od najmniejszego (bySize w coverage.ts).
 */
export interface AngleRange {
  min: number
  ideal: number
  max: number
}

interface Base {
  id: string
  /** Etykieta na planie */
  label: string
  name: string
  side: -1 | 0 | 1
  /** Id głośnika po drugiej stronie osi */
  mirror?: string
}
/** Głośnik na wysokości uszu: azymut od osi patrzenia (wartość bezwzględna). */
export interface BedDef extends Base {
  kind: 'bed'
  azimuth: AngleRange
  /**
   * Surround tylny (Surround Back w RP22 5.6.1): ma stać za wszystkimi miejscami, żeby nikt nie słyszał „tyłu” z boku.
   * Surroundy boczne (Ls/Rs) tej flagi nie mają.
   */
  back?: boolean
  /**
   * Tylko głośnik centralny: o ile stopni od osi można go odsunąć, żeby stanął przed telewizorem wiszącym z boku.
   * Dolby podaje 0°, więc odsunięcie obniża dokładność obrazu (model.ts) i daje uwagę center-off-axis.
   */
  offset?: number
}
/** Głośnik sufitowy: kąt w rzucie bocznym; 0° = przód, 90° = nad głową, 180° = tył. */
export interface TopDef extends Base {
  kind: 'top'
  elevation: AngleRange
}
/**
 * Głośnik Dolby Atmos Enabled: przetwornik skierowany w górę, dźwięk dociera do słuchacza po odbiciu od sufitu.
 * Stoi na głośniku `host` albo obok niego; Dolby nie podaje dla niego kątów, tylko miejsce (karta 5.1.4 Enabled).
 * Fizyka odbicia: src/acoustics/reflection.ts.
 */
export interface ReflectedDef extends Base {
  kind: 'reflected'
  host: string
}
/** Subwoofer: Dolby nie podaje kątów, bas nie jest kierunkowy. */
export interface SubDef extends Base {
  kind: 'sub'
}
export type SpeakerDef = BedDef | TopDef | ReflectedDef | SubDef

export interface Layout {
  id: string
  name: string
  description: string
  speakers: SpeakerDef[]
  /** Co wybrać w amplitunerze dla głośników górnych (nazwy Denon i Marantz); tylko układy, które łączą różne rodzaje. */
  receiver?: string
  /** Sąsiednie pary przednie, między którymi powstaje pozorne źródło (dialogi, muzyka). */
  frontPairs: [string, string][]
  /** Tylko z playing(): układ gra jak zwykłe stereo, więc oceniamy scenę między L i R zamiast dialogów przy ekranie. */
  stereo?: boolean
}

/** Czego słuchamy. 'film': grają wszystkie głośniki, liczy się ekran. 'stereo': tylko L, R i subwoofer, jak w trybie Stereo amplitunera. */
export type Mode = 'film' | 'stereo'
export const MODES: Mode[] = ['film', 'stereo']
export const MODE_NAME: Record<Mode, string> = { film: 'Film i gry', stereo: 'Muzyka stereo' }
const STEREO_IDS = ['L', 'R', 'SW']

const FRONT: AngleRange = { min: 22, ideal: 26, max: 30 }
export const SURROUND: AngleRange = { min: 110, ideal: 115, max: 120 }
/**
 * 7.1: surroundy boczne i tylne (karta 7.1.2; oba zakresy mieszczą się w ITU-R BS.2051 dla 0+7+0: 85–110° i 120–150°).
 * Wzorzec to linia przerywana na karcie, tak jak 26° dla L/R i 115° dla Ls/Rs w 5.1 (pomiar rysunku: 90,0° i 135,7°;
 * 90° i 135° to też wartości nominalne BS.2051). Pomiar i skutki: docs/akustyka.md, część 8.
 */
export const SIDE_SURROUND: AngleRange = { min: 90, ideal: 90, max: 110 }
export const BACK_SURROUND: AngleRange = { min: 135, ideal: 135, max: 150 }

const BED_5_1: SpeakerDef[] = [
  { kind: 'bed', id: 'C', label: 'C', name: 'Centralny', side: 0, azimuth: { min: 0, ideal: 0, max: 0 }, offset: FRONT.min },
  { kind: 'bed', id: 'L', label: 'L', name: 'Przedni lewy', side: -1, mirror: 'R', azimuth: FRONT },
  { kind: 'bed', id: 'R', label: 'R', name: 'Przedni prawy', side: 1, mirror: 'L', azimuth: FRONT },
  { kind: 'bed', id: 'Ls', label: 'Ls', name: 'Surround lewy', side: -1, mirror: 'Rs', azimuth: SURROUND },
  { kind: 'bed', id: 'Rs', label: 'Rs', name: 'Surround prawy', side: 1, mirror: 'Ls', azimuth: SURROUND },
  { kind: 'sub', id: 'SW', label: 'SW', name: 'Subwoofer', side: 0 },
]

/** 7.1: Ls/Rs przechodzą na boki, a z tyłu dochodzi para SBL/SBR (nazwy jak w amplitunerach: Surround Back). */
const BED_7_1: SpeakerDef[] = [
  ...BED_5_1.map((s) => (s.kind === 'bed' && (s.id === 'Ls' || s.id === 'Rs') ? { ...s, azimuth: SIDE_SURROUND } : s)),
  { kind: 'bed', id: 'SBL', label: 'SBL', name: 'Surround tylny lewy', side: -1, mirror: 'SBR', azimuth: BACK_SURROUND, back: true },
  { kind: 'bed', id: 'SBR', label: 'SBR', name: 'Surround tylny prawy', side: 1, mirror: 'SBL', azimuth: BACK_SURROUND, back: true },
]

const topPair = (code: string, name: string, elevation: AngleRange): SpeakerDef[] => [
  { kind: 'top', id: `${code}L`, label: `${code}L`, name: `${name} lewy`, side: -1, mirror: `${code}R`, elevation },
  { kind: 'top', id: `${code}R`, label: `${code}R`, name: `${name} prawy`, side: 1, mirror: `${code}L`, elevation },
]

/** Para Atmos Enabled na głośnikach `host`L/R; oznaczenia jak w amplitunerach (Front/Surround Dolby). */
const enabledPair = (code: string, name: string, hostL: string, hostR: string): SpeakerDef[] => [
  { kind: 'reflected', id: `${code}L`, label: `${code}L`, name: `${name} lewy`, side: -1, mirror: `${code}R`, host: hostL },
  { kind: 'reflected', id: `${code}R`, label: `${code}R`, name: `${name} prawy`, side: 1, mirror: `${code}L`, host: hostR },
]

const TOP_FRONT = topPair('TF', 'Sufitowy przedni', { min: 30, ideal: 45, max: 55 })
/** Karty 5.1.2 i 7.1.2 podają dla pary środkowej te same kąty. */
const TOP_MIDDLE = topPair('TM', 'Sufitowy środkowy', { min: 65, ideal: 80, max: 100 })
const SURROUND_ENABLED = enabledPair('SD', 'Atmos Enabled surround', 'Ls', 'Rs')
const FRONT_PAIRS: [string, string][] = [['L', 'C'], ['C', 'R']]

export const LAYOUTS: Layout[] = [
  {
    id: '5.1.2',
    name: '5.1.2 – głośniki sufitowe',
    description: '5 głośników na wysokości uszu, subwoofer, 2 w suficie nad słuchaczem',
    speakers: [...BED_5_1, ...TOP_MIDDLE],
    frontPairs: FRONT_PAIRS,
  },
  {
    id: '5.1.4',
    name: '5.1.4 – głośniki sufitowe',
    description: '5 głośników na wysokości uszu, subwoofer, 4 w suficie: 2 z przodu i 2 z tyłu',
    speakers: [
      ...BED_5_1,
      ...TOP_FRONT,
      ...topPair('TR', 'Sufitowy tylny', { min: 125, ideal: 135, max: 150 }),
    ],
    frontPairs: FRONT_PAIRS,
  },
  {
    id: '5.1.4-enabled',
    name: '5.1.4 – głośniki Dolby Atmos Enabled',
    description: '5 głośników na wysokości uszu, subwoofer, 4 moduły odbijające dźwięk od sufitu: na przednich L/R i na surroundach',
    speakers: [
      ...BED_5_1,
      ...enabledPair('FD', 'Atmos Enabled przedni', 'L', 'R'),
      ...SURROUND_ENABLED,
    ],
    frontPairs: FRONT_PAIRS,
  },
  {
    id: '2.1',
    name: '2.1 – głośniki wirtualne',
    description: '2 głośniki z przodu i subwoofer; bez centralnego, surroundów i sufitu – te kierunki amplituner może tylko symulować',
    speakers: BED_5_1.filter((s) => ['L', 'R', 'SW'].includes(s.id)),
    frontPairs: [['L', 'R']],
  },
  {
    // Id mówi, która para odbija dźwięk: Dolby ma też kartę odwrotną (Atmos Enabled z przodu, sufitowe z tyłu).
    id: '5.1.4-hybrid-rear-enabled',
    name: '5.1.4 – hybrydowy: sufitowe z przodu, Atmos Enabled z tyłu',
    description: '5 głośników na wysokości uszu, subwoofer, 2 głośniki w suficie z przodu i 2 moduły odbijające dźwięk od sufitu na surroundach',
    receiver: 'Top Front + Surround Dolby',
    speakers: [...BED_5_1, ...TOP_FRONT, ...SURROUND_ENABLED],
    frontPairs: FRONT_PAIRS,
  },
  {
    id: '7.1.2',
    name: '7.1.2 – głośniki sufitowe',
    description: '7 głośników na wysokości uszu: surroundy z boków i z tyłu, subwoofer, 2 w suficie nad słuchaczem. Tylne potrzebują miejsca za kanapą',
    speakers: [...BED_7_1, ...TOP_MIDDLE],
    frontPairs: FRONT_PAIRS,
  },
]

/** Ta część układu, która gra w danym trybie. Oceny, mapa i podpowiedzi biorą układ i źródła stąd; film nic nie zmienia. */
export function playing<S extends { def: SpeakerDef }>(layout: Layout, sources: S[], mode: Mode): { layout: Layout; sources: S[] } {
  if (mode === 'film') return { layout, sources }
  return {
    layout: { ...layout, speakers: layout.speakers.filter((s) => plays(s.id, mode)), frontPairs: [['L', 'R']], stereo: true },
    sources: sources.filter((s) => plays(s.def.id, mode)),
  }
}
export const plays = (id: string, mode: Mode) => mode === 'film' || STEREO_IDS.includes(id)

export const hasKind = (layout: Layout, kind: SpeakerDef['kind']) => layout.speakers.some((s) => s.kind === kind)

export const getLayout = (id: string) => LAYOUTS.find((l) => l.id === id)
