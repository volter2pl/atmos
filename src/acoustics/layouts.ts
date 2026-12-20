/**
 * Definicje układów głośników. Wszystkie kąty pochodzą z kart Dolby w /notes:
 *  - 5.1.4: sell-sheet-5.1.4-mounted.pdf
 *  - 5.1.2: 5_1_2_overhead_speakers_setup.pdf
 *
 * Nowy układ = nowy wpis w LAYOUTS; reszta aplikacji nie wymaga zmian.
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
}
/** Głośnik sufitowy: kąt w rzucie bocznym; 0° = przód, 90° = nad głową, 180° = tył. */
export interface TopDef extends Base {
  kind: 'top'
  elevation: AngleRange
}
/** Subwoofer: Dolby nie podaje kątów, bas nie jest kierunkowy. */
export interface SubDef extends Base {
  kind: 'sub'
}
export type SpeakerDef = BedDef | TopDef | SubDef

export interface Layout {
  id: string
  name: string
  description: string
  speakers: SpeakerDef[]
  /** Sąsiednie pary przednie, między którymi powstaje pozorne źródło (dialogi, muzyka). */
  frontPairs: [string, string][]
  /** Pozostałe sąsiednie pary: otoczenie i sufit. */
  ambientPairs: [string, string][]
}

const FRONT: AngleRange = { min: 22, ideal: 26, max: 30 }
const SURROUND: AngleRange = { min: 110, ideal: 115, max: 120 }

const BED_5_1: SpeakerDef[] = [
  { kind: 'bed', id: 'C', label: 'C', name: 'Centralny', side: 0, azimuth: { min: 0, ideal: 0, max: 0 } },
  { kind: 'bed', id: 'L', label: 'L', name: 'Przedni lewy', side: -1, mirror: 'R', azimuth: FRONT },
  { kind: 'bed', id: 'R', label: 'R', name: 'Przedni prawy', side: 1, mirror: 'L', azimuth: FRONT },
  { kind: 'bed', id: 'Ls', label: 'Ls', name: 'Surround lewy', side: -1, mirror: 'Rs', azimuth: SURROUND },
  { kind: 'bed', id: 'Rs', label: 'Rs', name: 'Surround prawy', side: 1, mirror: 'Ls', azimuth: SURROUND },
  { kind: 'sub', id: 'SW', label: 'SW', name: 'Subwoofer', side: 0 },
]

const topPair = (code: string, name: string, elevation: AngleRange): SpeakerDef[] => [
  { kind: 'top', id: `${code}L`, label: `${code}L`, name: `${name} lewy`, side: -1, mirror: `${code}R`, elevation },
  { kind: 'top', id: `${code}R`, label: `${code}R`, name: `${name} prawy`, side: 1, mirror: `${code}L`, elevation },
]

const FRONT_PAIRS: [string, string][] = [['L', 'C'], ['C', 'R']]
const SURROUND_PAIRS: [string, string][] = [['L', 'Ls'], ['R', 'Rs'], ['Ls', 'Rs']]

export const LAYOUTS: Layout[] = [
  {
    id: '5.1.2',
    name: '5.1.2 – głośniki sufitowe',
    description: '5 głośników na wysokości uszu, subwoofer, 2 w suficie nad słuchaczem',
    speakers: [...BED_5_1, ...topPair('TM', 'Sufitowy środkowy', { min: 65, ideal: 80, max: 100 })],
    frontPairs: FRONT_PAIRS,
    ambientPairs: [...SURROUND_PAIRS, ['TML', 'TMR']],
  },
  {
    id: '5.1.4',
    name: '5.1.4 – głośniki sufitowe',
    description: '5 głośników na wysokości uszu, subwoofer, 4 w suficie: 2 z przodu i 2 z tyłu',
    speakers: [
      ...BED_5_1,
      ...topPair('TF', 'Sufitowy przedni', { min: 30, ideal: 45, max: 55 }),
      ...topPair('TR', 'Sufitowy tylny', { min: 125, ideal: 135, max: 150 }),
    ],
    frontPairs: FRONT_PAIRS,
    ambientPairs: [...SURROUND_PAIRS, ['TFL', 'TFR'], ['TRL', 'TRR'], ['TFL', 'TRL'], ['TFR', 'TRR']],
  },
]

export const getLayout = (id: string) => LAYOUTS.find((l) => l.id === id)
