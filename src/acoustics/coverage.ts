import type { Layout, SpeakerDef } from './layouts'

/**
 * Co daje sam system, niezależnie od ustawienia i miejsca: skąd naprawdę może dobiegać dźwięk.
 * Ocena miejsca (model.ts) mówi, jak dobrze ustawiono TEN system, więc nie porównuje systemów ze sobą.
 * Do tego służy ta druga skala. Źródła i założenia: docs/akustyka.md, część 5.
 */

/** Kategoria wybiera kolor mapy: ocen z różnych kategorii nie wolno porównywać wprost. */
export type Category = 'front' | 'surround' | 'immersive'
export const CATEGORY_NAME: Record<Category, string> = { front: 'tylko przód', surround: 'dookoła', immersive: 'dookoła i z góry' }

/** 0 = brak głośników, 1 = częściowo, 2 = w pełni */
export type Grade = 0 | 1 | 2
export type AreaId = 'front' | 'around' | 'above'
export const AREAS: AreaId[] = ['front', 'around', 'above']
export const AREA_NAME: Record<AreaId, string> = { front: 'Przód', around: 'Wokół', above: 'Góra' }
export const GRADE_NAME: Record<Grade, string> = { 0: 'brak głośników', 1: 'częściowo', 2: 'w pełni' }

export interface Coverage {
  category: Category
  areas: Record<AreaId, { grade: Grade; text: string }>
  /** Głośniki bez subwoofera */
  speakers: number
  /** Największy kąt w poziomie bez żadnego głośnika, dla kątów zalecanych [°] */
  largestGap: number
  /** Najmniejsza możliwa największa przerwa, gdy pary stoją symetrycznie gdziekolwiek w zakresach karty [°] */
  reachableGap: number
  /** Najwyższy poziom RP22 (1–4), na jaki pozwala sam skład systemu (parametry 2 i 8); 0 = poniżej skali */
  rp22Level: 0 | 1 | 2 | 4
}

/** Najmniejsza liczba głośników dla poziomów RP22: parametr 2 (poziomy 3 i 4 mają to samo minimum). */
export const RP22_SPEAKERS = { 1: 5, 2: 11, 4: 15 } as const
/** Od tego kąta między sąsiednimi głośnikami uznajemy przerwę za lukę. RP22, parametr 5, poziom 2; użycie dla całego kręgu to założenie. */
export const GAP_DEG = 80
/** Od tylu głośników sufitowych dźwięk porusza się nad głową także przód–tył (RP22 5.8.2: co najmniej 4). */
export const FULL_TOPS = 4

export const hasCenter = (layout: Layout) => layout.speakers.some((s) => s.kind === 'bed' && s.side === 0)

/**
 * Kolejność systemów w interfejsie, od najmniejszego: głośniki na wysokości uszu, potem głośniki górne, a przy tej samej
 * liczbie najpierw te, które mają mniej prawdziwych głośników w suficie. Nie zależy od kolejności dodawania do LAYOUTS.
 */
export function bySize(a: Layout, b: Layout): number {
  const count = (l: Layout, ...kinds: SpeakerDef['kind'][]) => l.speakers.filter((s) => kinds.includes(s.kind)).length
  return count(a, 'bed') - count(b, 'bed') || count(a, 'top', 'reflected') - count(b, 'top', 'reflected') || count(a, 'top') - count(b, 'top')
}

/** Największa przerwa w kręgu głośników na wysokości uszu [°]; kąty ze znakiem strony. */
function gapOf(angles: number[]): number {
  const ring = [...angles].sort((a, b) => a - b)
  return Math.max(...ring.map((a, i) => (i ? a - ring[i - 1] : a + 360 - ring[ring.length - 1])))
}

/**
 * Najlepsza największa przerwa w zakresach karty: przegląd co 1° po parach ustawionych symetrycznie (zakresy mają
 * po kilkanaście stopni, a par jest kilka). Odsunięcie C w stronę telewizora pomijamy: C zostaje na 0°.
 */
function reachableGapOf(beds: { side: number; range: { min: number; max: number } }[]): number {
  const fixed = beds.filter((b) => b.side === 0).map(() => 0)
  const pairs = beds.filter((b) => b.side > 0).map((b) => b.range)
  let best = Infinity
  const walk = (i: number, chosen: number[]) => {
    if (i === pairs.length) { best = Math.min(best, gapOf([...fixed, ...chosen.flatMap((a) => [a, -a])])); return }
    const { min, max } = pairs[i]
    for (let a = min; a <= max; a++) walk(i + 1, [...chosen, a])
    if ((max - min) % 1) walk(i + 1, [...chosen, max])
  }
  walk(0, [])
  return best
}

const speakersText = (n: number) => `${n} ${n === 1 ? 'głośnik' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'głośniki' : 'głośników'}`

export function coverageOf(layout: Layout): Coverage {
  const beds = layout.speakers.flatMap((s) => (s.kind === 'bed' ? [{ id: s.id, az: s.side * s.azimuth.ideal, side: s.side, range: s.azimuth }] : []))
  const front = new Set(layout.frontPairs.flat())
  const around = beds.filter((b) => !front.has(b.id)).length
  const tops = layout.speakers.filter((s) => s.kind === 'top').length
  const reflected = layout.speakers.filter((s) => s.kind === 'reflected').length
  const largestGap = gapOf(beds.map((b) => b.az))
  // Ocena dotyczy systemu, nie ustawienia: liczy się, czy karta pozwala zamknąć przerwy (7.1.2: 90° przy wzorcach, 60° przy 150°).
  const reachableGap = Math.min(largestGap, reachableGapOf(beds))
  const speakers = beds.length + tops + reflected
  const byCount = speakers >= RP22_SPEAKERS[4] ? 4 : speakers >= RP22_SPEAKERS[2] ? 2 : speakers >= RP22_SPEAKERS[1] ? 1 : 0

  return {
    category: !around ? 'front' : tops + reflected ? 'immersive' : 'surround',
    areas: {
      front: hasCenter(layout)
        ? { grade: 2, text: 'Głos gra prawdziwy głośnik centralny, więc nie ucieka na boki, gdy siedzisz z boku.' }
        : { grade: 1, text: 'Głos powstaje między L i R. Kto siedzi z boku, słyszy go z bliższego głośnika.' },
      around: !around
        ? { grade: 0, text: 'Brak głośników. Dźwięki z boków i z tyłu można tylko symulować z przodu.' }
        : {
          grade: reachableGap > GAP_DEG ? 1 : 2,
          text: `${speakersText(around)} z boków i z tyłu. Największa przerwa między głośnikami: ${Math.round(largestGap)}°.` +
            (largestGap > GAP_DEG && reachableGap <= GAP_DEG ? ` W zakresach Dolby da się ją zmniejszyć do ${Math.round(reachableGap)}°, np. stawiając surroundy tylne bliżej 150°.` : ''),
        },
      above: tops && reflected
        ? { grade: tops >= FULL_TOPS ? 2 : 1, text: `${speakersText(tops)} w suficie i ${reflected} Atmos Enabled. ${tops + reflected >= FULL_TOPS ? 'Dźwięk porusza się nad głową także między przodem a tyłem' : 'Dźwięk słychać z góry'}, ale odbicie od sufitu jest mniej wyraźne niż głośnik sufitowy.` }
        : tops
        ? { grade: tops >= FULL_TOPS ? 2 : 1, text: `${speakersText(tops)} w suficie. ${tops >= FULL_TOPS ? 'Dźwięk porusza się nad głową także między przodem a tyłem.' : 'Dźwięk słychać z góry, ale słabo porusza się między przodem a tyłem.'}` }
        : reflected
          ? { grade: 1, text: `${speakersText(reflected)} Atmos Enabled. Dźwięk z góry to odbicie od sufitu, mniej wyraźne niż z głośników sufitowych.` }
          : { grade: 0, text: 'Brak głośników. Dźwięk z góry można tylko symulować.' },
    },
    speakers,
    largestGap,
    reachableGap,
    // Głośniki odbijające dźwięk od sufitu RP22 dopuszcza najwyżej na poziomie 2 (parametr 8).
    rp22Level: reflected && byCount > 2 ? 2 : byCount,
  }
}

/** Miejsce systemu w RP22, jednym zdaniem. */
export function rp22Text({ speakers, rp22Level }: Coverage): string {
  if (rp22Level === 0) return `${speakersText(speakers)} (bez subwoofera). Standard CEDIA/CTA-RP22 zaczyna skalę od ${RP22_SPEAKERS[1]}.`
  const head = `${speakersText(speakers)} (bez subwoofera).`
  if (rp22Level === 4) return `${head} Tyle CEDIA/CTA-RP22 wymaga na najwyższych poziomach, 3 i 4.`
  const next = rp22Level === 1 ? RP22_SPEAKERS[2] : RP22_SPEAKERS[4]
  return `${head} Skład systemu pozwala na poziom ${rp22Level} z 4 według CEDIA/CTA-RP22; wyższy zaczyna się od ${next}${speakers >= next ? ' bez głośników odbijających' : ''}.`
}
