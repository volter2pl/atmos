# Model geometryczny i akustyczny

Program pomaga ustawić głośniki względem kanapy. Nie zastępuje pomiaru mikrofonem.

## 1. Zgodność z Dolby (geometria)

Kąty pochodzą z kart Dolby w `notes/` (`sell-sheet-5.1.4-mounted.pdf`, `5_1_2_overhead_speakers_setup.pdf`) i są zapisane w `src/acoustics/layouts.ts`.

| Głośniki | Układ | Zakres | Start |
|---|---|---|---|
| C | oba | 0° | 0° |
| L / R | oba | 22–30° | 26° |
| Ls / Rs | oba | 110–120° | 115° |
| TFL / TFR | 5.1.4 | 30–55° | 45° |
| TRL / TRR | 5.1.4 | 125–150° | 135° |
| TML / TMR | 5.1.2 | 65–100° | 80° |

- Azymut mierzymy od osi słuchacz → głośnik centralny. Kąt głośników sufitowych mierzymy w rzucie bocznym, tak jak na rysunku Dolby.
- Głośniki sufitowe startują w jednej linii z L/R. Karty pokazują to na rysunku, ale nie podają tolerancji, więc przesunięcie na boki jest dozwolone i tylko sygnalizowane.
- Starsze [wytyczne instalacyjne Dolby][dolby] podają dla surroundów w 5.1.4 zakres 90–110°. Obowiązują karty z `notes/`.
- Z wytycznych instalacyjnych: uszy na 1,2 m, głośniki poziomu słuchacza na tej samej wysokości i najlepiej równo odległe (albo wyrównane opóźnieniem), głośniki sufitowe co najmniej 2 × wyżej niż uszy, montaż w dół dla dyspersji ok. 45° od osi.
- Subwoofer nie ma kątów i nie wchodzi do oceny.

## 2. Jakość w punkcie (akustyka)

Dla każdego punktu na wysokości uszu liczymy dźwięk bezpośredni z każdego głośnika:

- czas `t = d / 343 m/s`,
- poziom `L = −20·log10(d)` (6 dB na podwojenie odległości),
- kierunek względem osi patrzenia na głośnik centralny.

Przy włączonej opcji „Amplituner skalibrowany” czasy i poziomy są wyrównane w punkcie odsłuchu, jak zaleca Dolby. Poza tym punktem różnice wracają i to one ograniczają obszar.

### Ocena miejsca: cztery poziomy

Pełny przegląd źródeł: [badanie-miejsca-odsluchu.md](badanie-miejsca-odsluchu.md).

Nie podajemy procentów. Nie znaleźliśmy testu odsłuchowego, który wiązałby przesunięcie słuchacza z oceną w układzie 5.1.2 lub 5.1.4 przy filmie. Zamiast tego osobno oceniamy części dźwięku, a **ocenę miejsca wyznacza najsłabsza z nich**. Mapa i lista osób używają tej samej funkcji.

| Część | Co liczymy | Bardzo dobrze | Dobrze | Słabiej | Podstawa |
|---|---|---|---|---|---|
| Dialogi przy ekranie | kąt między C a środkiem telewizora | ≤ 11° | ≤ 20° | > 20° | Komiyama 1989: granica dla mowy u słuchaczy wprawnych i niewprawnych, za [Stenzel i in.][stenzel] |
| Dźwięk z przodu | różnica poziomów L, C, R | ≤ 4 dB | ≤ 5 dB | ≤ 6 dB | [RP22][rp22], parametr 4 |
| Otoczenie | różnica poziomów Ls, Rs | ≤ 4 dB | ≤ 6 dB | ≤ 10 dB | RP22, parametr 6 |
| Sufit | różnica poziomów głośników sufitowych | ≤ 5 dB | ≤ 8 dB | ≤ 12 dB | RP22, parametr 10 |

Powyżej ostatniego progu głośników: **dominuje bliski głośnik**.

**Założenia projektowe, nie wynik badań:**

- nazwy poziomów i ich przypisanie do Performance Level 3, 2 i 1 z RP22,
- reguła najsłabszej części,
- obniżenie oceny otoczenia lub sufitu o jeden poziom, gdy lewy głośnik słychać z prawej (lub odwrotnie) albo surround pod kątem mniejszym niż 80° od przodu; sama zasada zachowania stron pochodzi z RP22 (5.6.1 i 5.8.1),
- uwaga o przesuniętych dźwiękach z przodu od 0,7 ms różnicy czasu,
- bez kalibracji otoczenie i sufit porównujemy także z głośnikami przednimi, bo RP22 zakłada wyrównane poziomy.

**„Bardzo dobrze” nie oznacza zgodności z RP22.** Standard ma 21 parametrów, a układy 5.1.2 i 5.1.4 nie spełniają niektórych z nich nawet w środku, np. kąta między surroundami. Bierzemy z niego tylko progi różnic poziomów.

**Porównanie z testami odsłuchowymi.** W [Peters i in. 2013][peters] (5.0, promień 4,2 m) miejsce 1,3 m w bok dostało średnio 82 punkty na 100, a 2,6 m w bok 56. Nasz model daje tam „dobrze” i „dominuje bliski głośnik”. W [Conetta i in. 2014][conetta] (5.0, promień 2 m) przesunięcie o 1 m obniżyło ocenę o maksymalnie 30%, u nas „słabiej”. To głównie muzyka, bez obrazu i sufitu, więc nie jest to walidacja. Przesunięcia w przód i w tył model opisuje słabo.

**Kilka osób.** Każde miejsce oceniamy osobno i pokazujemy od najsłabszego. Nie liczymy średniej, bo ukrywałaby złe miejsce. Podpowiedź powstaje przez sprawdzenie zmiany w tym samym modelu: kalibracja, odsunięcie surroundów (o ile nie wyjdą za ścianę), a na końcu przesunięcie miejsca.

### Najdokładniejszy obraz dźwięku

To węższy obszar niż „bardzo dobrze”. Wewnątrz linii wszystkie warunki są spełnione naraz:

| Warunek | Próg | Podstawa |
|---|---|---|
| Różnica czasu L–C i C–R | < 1 ms | powyżej ok. 1 ms dźwięk lokalizuje się w głośniku, który słychać pierwszy ([De Sena i in. 2020][taslp]) |
| Odchyłka poziomu od średniej | ≤ 3 dB | kryterium 3 dB Bauera, przytoczone w [Merchel i Groth 2009][merchel]; u Bauera dotyczy dwóch głośników, tu stosujemy je do całego układu |
| Wyjście poza kąty Dolby | ≤ 10° poziomo, ≤ 20° sufit | rozmycie lokalizacji według Blauerta, za artykułem przeglądowym w IEEE Signal Processing Magazine (maj 2017) |

Kontrola: dla odległości 2–4 m obszar ma 0,7–1,4 m szerokości, czyli promień do 0,7 m. [EBU Tech 3276][ebu] podaje promień obszaru odsłuchu zwykle nie większy niż 0,8 m, a [ITU-R BS.1116-3][bs1116] dla stereo do 0,7 m.

## 3. Czego model nie obejmuje

Odbić, pogłosu, basu i rezonansów pomieszczenia, kierunkowości konkretnych głośników, przeszkód ani treści filmu. Bas może różnić się między miejscami o ponad 20 dB (RP22, rozdz. 7), a kalibracja z wielu pozycji tego nie wyrówna ([Toole 2015][toole]).

Ściany zaznaczone przez użytkownika nie zmieniają oceny dźwięku. Służą do:

- ostrzeżenia, gdy ściana przecina linię słuchacz–głośnik,
- przycięcia mapy do miejsc widocznych z punktu odsłuchu; osób za ścianą nie oceniamy,
- pomiaru odległości prostopadłej do ścian,
- dosunięcia głośników do pokoju z zachowaniem kątów Dolby (środek głośnika 15 cm od ściany – założenie projektowe),
- wskazówki EBU Tech 3276: głośniki ≥ 1 m od ścian, słuchacz ≥ 1,5 m od ściany bocznej i tylnej. To zalecenie dla studiów.

Pogłos zmniejsza różnice poziomów między miejscami, więc kryterium poziomu jest raczej ostrożne.

## Źródła

- [CEDIA/CTA-RP22, Immersive Audio Design Recommended Practice, v1.2][rp22]
- [Peters, Braasch, McAdams, Canadian Acoustics 41(3), 2013][peters]
- [Conetta i in., JAES 2014][conetta]
- [Stenzel i in., Limits of Perceived Audio-Visual Spatial Coherence][stenzel]; wyniki Komiyamy znamy tylko z tej pracy
- [ITU-R BS.1116-3][bs1116]
- [Toole, JAES 2015][toole]
- [Dolby: karty układów głośników](https://www.dolby.com/about/support/guide/dolby-atmos-speaker-setup)
- [Dolby Atmos Home Theater Installation Guidelines][dolby]
- [EBU Tech 3276, Listening conditions][ebu]
- [De Sena i in., IEEE/ACM TASLP vol. 28, 2020][taslp]
- [Merchel, Groth, AES 126th Convention, 2009][merchel]

[rp22]: https://cedia.org/site/assets/files/6057/cedia-cta_rp22_v1_2_sept_2023.pdf
[peters]: https://nilspeters.info/papers/2013-canacoust.pdf
[conetta]: https://personalpages.surrey.ac.uk/p.jackson/pub/jaes14/ConettaEtAl_JAES14a_Preprint.pdf
[stenzel]: https://pmc.ncbi.nlm.nih.gov/articles/PMC6538976/
[bs1116]: https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1116-3-201502-I!!PDF-E.pdf
[toole]: https://www.linkwitzlab.com/Toole-Room%20calibration.pdf
[dolby]: https://displaydaily.com/wp-content/uploads/2014/10/dolby-atmos-home-theater-installation-guidelines.pdf
[ebu]: https://tech.ebu.ch/docs/tech/tech3276.pdf
[taslp]: https://arxiv.org/pdf/1907.11425
[merchel]: https://tu-dresden.de/ing/elektrotechnik/ias/aha/ressourcen/dateien/professur/publikationen/Merchel2009g_-_Analysis_and_Implementation_of_a_Stereophonic_Play_Back_System_for_Adjusting_the_-Sweet_Spot201d_to_the_Listeners_Position.pdf
