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
                               Oceny (summary) są w skali danego układu; co daje sam układ, mówi pole system.
4. atmos.layout.select(id)   – wybierz najlepszy (lub ten, o który prosi operator). Nie wybieraj po samym summary.
5. atmos.evaluate()          – oceny miejsc, uwagi (warnings) i obszar najlepszego obrazu.
6. atmos.speakers.move(...)  – popraw ustawienie; sprawdzaj wariant przez atmos.preview(a => ...).
7. atmos.map()               – szybki podgląd mapy ocen jako tekst.
8. atmos.project.save()      – oddaj operatorowi plik projektu z wynikiem.

Cel: dobry odsłuch dla WSZYSTKICH osób na planie. Główne miejsce jest punktem odniesienia dla kątów i odległości głośników,
a nie ważniejszym słuchaczem. Najpierw podnoś najsłabsze miejsce (summary.worst), potem średnią (summary.mean); nie poprawiaj
jednego miejsca kosztem innych. Przy tych samych ocenach wybierz ustawienie prostsze w montażu, z mniejszą liczbą uwag (warnings).
Jeśli operator powie, że zależy mu na jednym miejscu, jego zdanie jest ważniejsze.

Czego API nie wie: gdzie są drzwi i okna, jeśli nie ma ich na ścianach; gdzie stoją meble, których operator nie dodał (state().furniture); jakie głośniki operator ma lub chce kupić.
Dopytaj operatora, zanim zaproponujesz miejsce, którego nie widać w danych (np. ściana za kanapą bez zaznaczenia).
Plan możesz obejrzeć: w przeglądarce zrzutem ekranu, w Node przez atmos.plan.save('plan.png').`,

  coords: `Jednostki: metry, stopnie, decybele, milisekundy. Każdy punkt wejściowy możesz podać na trzy sposoby:

  {x, y}        metry na planie: od lewego górnego rogu obrazu, x w prawo, y w dół (wymaga skali)
  {fwd, right}  metry względem głównego miejsca: fwd = przed siebie (w stronę układu/telewizora), right = w prawo
                (wymaga skali i miejsca odsłuchu)
  {px, py}      piksele obrazu planu (zawsze dostępne, np. do skali)

Wyniki podają {x, y} i {fwd, right}, gdy są znane; atmos.convert(punkt) dodaje piksele.
Główne miejsce i miejsca osób to środek głowy (uszy) w zwykłej pozycji, nie środek siedziska: przy głowie opartej o oparcie
punkt leży ok. 20–30 cm bliżej oparcia, a to zmienia kąt surroundu 1,5 m obok o ok. 10°.
Głośniki: up = wysokość nad uszami. Kierunki na planie (heading.deg): 0° = w prawo, 90° = w dół, zgodnie ze wskazówkami zegara.
Kąty głośników są w konwencji Dolby, bez znaku strony: azymut od osi patrzenia (L 22–30°, Ls 110–120° w 5.1 i 90–110° w 7.1…),
elewacja sufitowych w rzucie bocznym (0° = przód, 90° = nad głową, 180° = tył); dla Atmos Enabled to elewacja punktu odbicia.
Pozycje głośników są zapisane względem słuchacza: przesunięcie lub obrót słuchacza przenosi cały układ.
Oś układu (heading) po tv.set jest w pionie albo poziomie rzutu (prostopadle do ściany z telewizorem), nie dokładnie na telewizor; heading.toTvDeg w state() to dokładny kierunek na TV.
Obrót widoku (view.rotate, viewRotation) zmienia tylko obraz u operatora: {x,y} i {px,py} nadal liczą się od lewego górnego rogu obrazu planu.`,

  model: `Ocena miejsca (evaluate, probe, map) – ten sam model co w interfejsie; źródła: docs/akustyka.md.

Poziomy (porządkowe, nie procenty):
  4 Bardzo dobrze, 3 Dobrze, 2 Słabiej, 1 Dominuje bliski głośnik.
Ocena miejsca = najsłabsza z części:
  dialog    kąt między głosem z C a obrazem [deg]: ≤11° → 4, ≤20° → 3, więcej → 2
            bez C (układ 2.1, phantom: true) głos to źródło pozorne między L i R: ucieka do bliższego głośnika (speaker)
            o 7,5% drogi na dB i 13% na 0,1 ms, więc już ok. 25 cm od osi jest 2;
            collapsed: true = głos słychać tylko z jednego głośnika (najwyżej 2)
  stage     tylko tryb stereo, zamiast dialog: o ile stopni środek sceny (wokal) przesuwa się do bliższego głośnika (speaker);
            do 1/3 drogi do głośnika → 4, do 3/4 → 3, dalej → 2; collapsed: true = tylko z jednego głośnika;
            widthDeg = kąt między L i R z tego miejsca, issue 'narrow' = poniżej 34°, bez wpływu na poziom. Progi to założenia.
            W tym trybie poziom mówi, gdzie słychać wokal (rating: 'Wokal pośrodku'…), a nie czy muzyka brzmi dobrze; unikać trzeba tylko 1.
  screen    różnica poziomów L/C/R [dB]
  surround  różnica poziomów surroundów [dB]; issue 'side' (ze złej strony; SBL/SBR dopiero >10° za kierunkiem do tyłu)
            lub 'front' (słychać z przodu: boczny stoi ponad 0,5 m przed miejscem – strefa RP22; tylny poniżej 80°) obniża o 1
  top       różnica poziomów sufitowych i Atmos Enabled [dB]; issue 'side' obniża o 1
  reflection  tylko Atmos Enabled: o ile odbicie od sufitu przewyższa dźwięk prosto z głośnika [dB], dla najsłabszego
            modułu (speaker): ≥6 → 4, ≥3 → 3, ≥0 → 2, mniej → 1 (głośnik słychać z jego wysokości)
Tryb: atmos.options.set({mode: 'stereo'}) ocenia słuchanie muzyki stereo (grają tylko L, R i SW; telewizor, C, surroundy i sufit
się nie liczą), 'film' (domyślny) – filmy i gry. Głośniki stoją w obu trybach tak samo, więc przed oddaniem projektu sprawdź oba, jeśli operator słucha też muzyki.
Ocena jest w skali wybranego układu: 4 = tak dobrze, jak ten układ potrafi. Nie porównuj nią różnych układów.
Do tego jest pole system w evaluate(), compare() i layouts(): category (front | surround | immersive),
  coverage.front/around/above.grade (0 brak głośników, 1 częściowo, 2 w pełni), speakers (bez subwoofera),
  largestGapDeg (największy kąt w poziomie bez głośnika przy kątach wzorcowych), reachableGapDeg (to samo przy najlepszym
  symetrycznym ustawieniu w zakresach Dolby; od niego zależy coverage.around.grade), rp22Level (najwyższy poziom CEDIA/CTA-RP22 dla takiego składu, 0 = poniżej skali).
Wirtualizacji (symulowane boki i góra w 2.1) nie oceniamy: brak głośników to grade 0.
Otoczenie z konkretnego miejsca: seats[].ring w evaluate() i ring w probe() (RP22, parametr 5: największy kąt między
  sąsiednimi głośnikami widziany z tego miejsca). To osobna skala: level i mapa jej nie zawierają, bo mierzą równość odsłuchu.
Progi różnic: CEDIA/CTA-RP22. calibrated = amplituner wyrównał czas i poziom w głównym miejscu; bez tego
różnice odległości liczą się mocniej. margin > 0 = wewnątrz obszaru najdokładniejszego obrazu (sweetSpot).

Model liczy tylko dźwięk bezpośredni: bez odbić, mebli, rezonansów i basu (subwoofer nie wpływa na ocenę).
Wyjątek: Atmos Enabled. Sufit działa jak lustro (źródło pozorne nad sufitem), przetwornik pochylony 20° od pionu
w stronę głównego miejsca, kierunkowość = minimum wymagane przez Dolby (10 dB mniej w stronę słuchacza).
Układ hybrydowy (5.1.4-hybrid-rear-enabled: 2 sufitowe z przodu, 2 Atmos Enabled na surroundach): część top porównuje obie pary razem,
a reflection dotyczy tylko SDL/SDR. Zależy ona od odległości surroundów, więc przy bliskich (poniżej ok. 1,5 m) sprawdź też '5.1.4'.
Różnicy barwy między parami model nie liczy.
Kąt wzorcowy (ideal w layouts(), idealAngle w speakers.list()) to punkt startowy planera; nie każda wartość wzorcowa jest osobnym nakazem Dolby.
Zakres min/max (range w speakers.list()) obejmuje JUŻ dopuszczalne odstępstwa montażowe. Jego granice są twarde:
ruch poza zakres jest przycinany (speakers.move zwraca clamped). Wyłączenie angleSnap wyłącza tylko przyciąganie myszą,
nie rozszerza zakresu; precyzyjne speakers.move nie przyciąga, a speakers.snap(id) ustawia kąt wzorcowy.
Sufitowe mają dwa wymiary: anglePlane='side', angle/idealAngle/deviationDeg/range dotyczą rzutu BOCZNEGO (przód–tył).
lateralAlignment podaje osobno rightM, idealRightM i deviationM [m] względem linii faktycznego przedniego L/R po tej samej stronie.
idealAt to przecięcie obu wzorców, ustawiane przez speakers.alignTop(id). toleranceM=null: karty nie podają liczbowej tolerancji bocznej.
Poprawny kąt boczny nie dowodzi poprawnego rozstawu lewa–prawa. Zasięg snapa myszy i próg ostrzeżenia tops-misaligned (30 cm)
są ustawieniami interfejsu/planera, nie tolerancją Dolby. Brak tego ostrzeżenia nie oznacza, że głośnik stoi na linii L/R.
7.1.2 ma surroundy z boków (Ls/Rs 90–110°, inaczej niż 110–120° w 5.1) i z tyłu (SBL/SBR 135–150°). Tylne muszą stać za wszystkimi
miejscami (uwaga back-not-behind). Gdy kanapa stoi przy tylnej ścianie, grają tuż przy uszach i surround dostaje niską ocenę:
RP22 zaleca wtedy 5.1.x, więc porównaj z 5.1.2 (compare).
Jeśli 5.1.4 nie mieści się w pokoju w tych granicach, sprawdź 5.1.2 w jego własnej geometrii. Nie wymuszaj większej liczby
głośników kosztem pozycjonowania dźwięku ani budżetu. Dobra ocena poziomów nie dowodzi poprawnej lokalizacji obiektów.
Wyjątek: C można odsunąć od osi do 22°, żeby stanął przed telewizorem wiszącym z boku. Kąty pozostałych głośników liczą się wtedy
nadal od osi układu, a odchylenie C od 0° zmniejsza margin.
Uwagi (warnings[].code): off-tv, center-off-axis, low-ceiling, tops-misaligned, tops-off-axis, behind-wall, near-wall, listener-near-wall,
  enabled-ceiling, enabled-near-seat, enabled-too-high (te trzy tylko dla Atmos Enabled),
  stereo-angle, stereo-asymmetry (tylko w trybie stereo; tam nie ma uwag o telewizorze, C i suficie),
  back-not-behind (tylko 7.1.2: surround tylny nie stoi za wszystkimi miejscami).`,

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
