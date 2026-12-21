/**
 * Tematy atmos.help('...'). Opisy poleceń są przy ich definicjach w api.ts, tu tylko to, co dotyczy wielu poleceń naraz.
 * Tematy są częścią kontraktu: można je rozszerzać, ale nie usuwać.
 */
export const TOPICS: Record<string, string> = {
  start: `Typowe zadanie: dobrać głośniki do pokoju z projektu operatora.

1. atmos.project.open(...)   – albo operator już go wczytał; atmos.status() pokaże, czego brakuje.
                               Bez rzutu: atmos.plan.blank(), a potem atmos.walls.add(...) z wymiarami pokoju w metrach.
2. atmos.state()             – pokój w metrach: sufit, telewizor, słuchacz, ściany (wallBounds), osoby.
3. atmos.compare()           – każdy dostępny układ w zalecanym ustawieniu; nic nie zmienia.
4. atmos.layout.select(id)   – wybierz najlepszy (lub ten, o który prosi operator).
5. atmos.evaluate()          – oceny miejsc, uwagi (warnings) i obszar najlepszego obrazu.
6. atmos.speakers.move(...)  – popraw ustawienie; sprawdzaj wariant przez atmos.preview(a => ...).
7. atmos.map()               – szybki podgląd mapy ocen jako tekst.
8. atmos.project.save()      – oddaj operatorowi plik projektu z wynikiem.

Czego API nie wie: gdzie są drzwi i okna, jeśli nie ma ich na ścianach; gdzie stoją meble, których operator nie dodał (state().furniture); jakie głośniki operator ma lub chce kupić.
Dopytaj operatora, zanim zaproponujesz miejsce, którego nie widać w danych (np. ściana za kanapą bez zaznaczenia).
Plan możesz obejrzeć: w przeglądarce zrzutem ekranu, w Node przez atmos.plan.save('plan.png').`,

  coords: `Jednostki: metry, stopnie, decybele, milisekundy. Każdy punkt wejściowy możesz podać na trzy sposoby:

  {x, y}        metry na planie: od lewego górnego rogu obrazu, x w prawo, y w dół (wymaga skali)
  {fwd, right}  metry względem głównego miejsca: fwd = przed siebie (w stronę układu/telewizora), right = w prawo
                (wymaga skali i miejsca odsłuchu)
  {px, py}      piksele obrazu planu (zawsze dostępne, np. do skali)

Wyniki podają {x, y} i {fwd, right}, gdy są znane; atmos.convert(punkt) dodaje piksele.
Głośniki: up = wysokość nad uszami. Kierunki na planie (heading.deg): 0° = w prawo, 90° = w dół, zgodnie ze wskazówkami zegara.
Kąty głośników są w konwencji Dolby, bez znaku strony: azymut od osi patrzenia (L 22–30°, Ls 110–120°…),
elewacja sufitowych w rzucie bocznym (0° = przód, 90° = nad głową, 180° = tył); dla Atmos Enabled to elewacja punktu odbicia.
Pozycje głośników są zapisane względem słuchacza: przesunięcie lub obrót słuchacza przenosi cały układ.
Oś układu (heading) po tv.set jest w pionie albo poziomie rzutu (prostopadle do ściany z telewizorem), nie dokładnie na telewizor; heading.toTvDeg w state() to dokładny kierunek na TV.
Obrót widoku (view.rotate, viewRotation) zmienia tylko obraz u operatora: {x,y} i {px,py} nadal liczą się od lewego górnego rogu obrazu planu.`,

  model: `Ocena miejsca (evaluate, probe, map) – ten sam model co w interfejsie; źródła: docs/akustyka.md.

Poziomy (porządkowe, nie procenty):
  4 Bardzo dobrze, 3 Dobrze, 2 Słabiej, 1 Dominuje bliski głośnik.
Ocena miejsca = najsłabsza z części:
  dialog    kąt między głosem z C a obrazem [deg]: ≤11° → 4, ≤20° → 3, więcej → 2
  screen    różnica poziomów L/C/R [dB]
  surround  różnica poziomów surroundów [dB]; issue 'side' (ze złej strony) lub 'front' (słychać z przodu) obniża o 1
  top       różnica poziomów sufitowych i Atmos Enabled [dB]; issue 'side' obniża o 1
  reflection  tylko Atmos Enabled: o ile odbicie od sufitu przewyższa dźwięk prosto z głośnika [dB], dla najsłabszego
            modułu (speaker): ≥6 → 4, ≥3 → 3, ≥0 → 2, mniej → 1 (głośnik słychać z jego wysokości)
Progi różnic: CEDIA/CTA-RP22. calibrated = amplituner wyrównał czas i poziom w głównym miejscu; bez tego
różnice odległości liczą się mocniej. margin > 0 = wewnątrz obszaru najdokładniejszego obrazu (sweetSpot).

Model liczy tylko dźwięk bezpośredni: bez odbić, mebli, rezonansów i basu (subwoofer nie wpływa na ocenę).
Wyjątek: Atmos Enabled. Sufit działa jak lustro (źródło pozorne nad sufitem), przetwornik pochylony 20° od pionu
w stronę głównego miejsca, kierunkowość = minimum wymagane przez Dolby (10 dB mniej w stronę słuchacza).
Kąty Dolby są twardym ograniczeniem: ruch poza zakres jest przycinany (speakers.move zwraca clamped).
Wyjątek: C można odsunąć od osi do 22°, żeby stanął przed telewizorem wiszącym z boku. Kąty pozostałych głośników liczą się wtedy
nadal od osi układu, a odchylenie C od 0° zmniejsza margin.
Uwagi (warnings[].code): off-tv, center-off-axis, low-ceiling, tops-misaligned, tops-off-axis, behind-wall, near-wall, listener-near-wall,
  enabled-ceiling, enabled-near-seat, enabled-too-high (te trzy tylko dla Atmos Enabled).`,

  cli: `Node (bez przeglądarki), z katalogu repozytorium:

  npm run -s atmos -- projekt.atmos.json                 interaktywna konsola z obiektem atmos
  npm run -s atmos -- projekt.atmos.json -e "KOD"        wykonuje KOD i wypisuje wynik jako JSON
  npm run -s atmos -- projekt.atmos.json -e - < skrypt.js
  npm run -s atmos -- projekt.atmos.json -e "KOD" -o wynik.atmos.json   zapisuje projekt po wykonaniu

KOD to jedno wyrażenie (jego wynik trafia na wyjście) albo treść funkcji async z jawnym return,
np. -e "atmos.layout.select('5.1.4'); return atmos.evaluate().summary". Obietnice są czekane (await).
W Node nie wczytasz planu PDF ani obrazu (plan.load); otwórz projekt wyeksportowany z aplikacji
albo zacznij od pustego arkusza: atmos.plan.blank().`,
}
