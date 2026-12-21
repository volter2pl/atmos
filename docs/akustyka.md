# Model geometryczny i akustyczny

Program pomaga ustawić głośniki względem kanapy. Nie zastępuje pomiaru mikrofonem.

## 1. Zgodność z Dolby (geometria)

Kąty pochodzą z kart Dolby w `notes/` (`sell-sheet-5.1.4-mounted.pdf`, `5_1_2_overhead_speakers_setup.pdf`, `5_1_4_atmos_enabled_speaker_setup.pdf`) i są zapisane w `src/acoustics/layouts.ts`.

| Głośniki | Układ | Zakres | Start |
|---|---|---|---|
| C | oba | 0° (można odsunąć do 22°, patrz niżej) | 0° |
| L / R | oba | 22–30° | 26° |
| Ls / Rs | oba | 110–120° | 115° |
| TFL / TFR | 5.1.4 | 30–55° | 45° |
| TRL / TRR | 5.1.4 | 125–150° | 135° |
| TML / TMR | 5.1.2 | 65–100° | 80° |
| FDL / FDR, SDL / SDR | 5.1.4 Enabled | bez kątów: na L/R i Ls/Rs albo do 0,9 m od nich | na głośniku |

- Azymut mierzymy od osi słuchacz → głośnik centralny. Oś układu jest prostopadła do ściany z telewizorem: to kierunek z miejsca na telewizor zaokrąglony do pionu albo poziomu rzutu. Dzięki temu głośniki stoją symetrycznie względem ścian, także gdy telewizor nie wisi dokładnie na wprost kanapy (**założenie**: na rzucie ściany pokoju odsłuchowego są pionowe i poziome; krzywy skan trzeba wyrównać przed wczytaniem). Zalecana odległość głośników to odległość od ściany z ekranem, mierzona wzdłuż osi. Odchylenie głosu od ekranu ocenia część „Dialogi przy ekranie”. Kąt głośników sufitowych mierzymy w rzucie bocznym, tak jak na rysunku Dolby.
- Głośnik centralny startuje na osi, ale można go odsunąć w bok do 22° (wewnętrzna granica L/R), żeby stanął przed telewizorem wiszącym z boku. To **nasze odstępstwo**: Dolby podaje 0°. Głos wraca wtedy do obrazu, ale przejścia między L, C i R są nierówne. Kąty pozostałych głośników nadal liczymy od osi układu, a odchylenie centralnego wchodzi do warunku „Wyjście poza kąty Dolby”. Powyżej 10° główne miejsce wypada z obszaru najdokładniejszego obrazu i pokazujemy uwagę `center-off-axis`.
- Uwaga `off-tv` pojawia się powyżej 11°, czyli od kąta, przy którym dialogi z centralnego na osi tracą najwyższą ocenę.
- Głośniki sufitowe startują w jednej linii z L/R. Karty pokazują to na rysunku, ale nie podają tolerancji, więc przesunięcie na boki jest dozwolone i tylko sygnalizowane.
- Starsze [wytyczne instalacyjne Dolby][dolby] podają dla surroundów w 5.1.4 zakres 90–110°. Obowiązują karty z `notes/`.
- Z wytycznych instalacyjnych: uszy na 1,2 m, głośniki poziomu słuchacza na tej samej wysokości i najlepiej równo odległe (albo wyrównane opóźnieniem), głośniki sufitowe co najmniej 2 × wyżej niż uszy, montaż w dół dla dyspersji ok. 45° od osi.
- Subwoofer nie ma kątów i nie wchodzi do oceny.

## 2. Jakość w punkcie (akustyka)

Dla każdego punktu na wysokości uszu liczymy dźwięk bezpośredni z każdego głośnika:

- czas `t = d / 343 m/s`,
- poziom `L = −20·log10(d)` (6 dB na podwojenie odległości),
- kierunek względem miejsca głośnika centralnego na osi układu.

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

## 3. Głośniki Dolby Atmos Enabled (odbicie od sufitu)

Układ `5.1.4-enabled` (karta `notes/5_1_4_atmos_enabled_speaker_setup.pdf`) to 5.1 jak w pozostałych układach i cztery moduły skierowane w górę. Stoją na przednich L/R (FDL, FDR) i na surroundach (SDL, SDR). Oznaczenia pochodzą z amplitunerów („Front Dolby”, „Surround Dolby”). Kod: `src/acoustics/reflection.ts`.

### Zalecenia Dolby, które pilnujemy

| Zalecenie | Wartość | W programie | Źródło |
|---|---|---|---|
| Miejsce modułu | na głośniku L/R i Ls/Rs albo do 0,9 m od niego | twarde ograniczenie przy przeciąganiu; moduł jedzie razem z głośnikiem | [biała księga][enabled], [wytyczne 2018][dolby18] |
| Wysokość przetwornika | na wysokości uszu albo trochę wyżej, nie wyżej niż połowa ściany | start na wysokości uszu, pole „Wysokość głośników Atmos Enabled”, uwaga `enabled-too-high` | j.w. |
| Odległość od słuchaczy | co najmniej 0,9 m, najlepiej 1,5 m | uwaga `enabled-near-seat` (pomarańczowa poniżej 0,9 m); wynika też z modelu, patrz niżej | j.w. |
| Sufit | płaski, twardy; 2,3–3,66 m, działa do 4,3 m (bardziej rozmyty dźwięk) | uwaga `enabled-ceiling` | j.w. |
| Odległość w amplitunerze | głośnik → sufit + sufit → słuchacz | kolumna „Odległość” i pole `distance` w API | [wytyczne 2018][dolby18], „Setting distance” |
| Pierwsze odbicie od sufitu, panele akustyczne wymienić w miejscu odbicia | – | krzyżyk na planie i `reflection.ceilingPoint` | j.w. |

Zalecenie „głośniki sufitowe co najmniej 2 × wyżej niż uszy” (`low-ceiling`) dotyczy głośników w suficie, więc w tym układzie go nie pokazujemy.

### Model fizyczny

1. **Źródło pozorne.** Gładki sufit odbija dźwięk jak lustro. Odbicie dociera do słuchacza tak, jakby wychodziło z głośnika odbitego symetrycznie względem sufitu: `up' = 2h − up`, gdzie `h` to wysokość sufitu nad uszami, a `up` to wysokość przetwornika nad uszami. Długość drogi głośnik → sufit → uszy jest równa odległości od źródła pozornego, a punkt odbicia leży na odcinku źródło pozorne → uszy. Źródło pozorne nie zależy od miejsca słuchacza, więc czas, poziom 1/r i kierunek liczymy tymi samymi funkcjami co dla zwykłych głośników.
2. **Kierunkowość.** Przetwornik jest pochylony 20° od pionu w stronę głównego miejsca. Dolby dopuszcza 18–22°, nominalnie 20° ([US 10 728 692][pat692]; [US 9 648 440][pat440] podaje 20° jako typowe). Dolby wymaga, żeby w kierunku słuchacza (70° od osi) przetwornik grał co najmniej o 5 dB ciszej przy 5 kHz i o 10 dB przy 10 kHz ([US 10 728 692][pat692]). Przyjmujemy 10 dB, bo wskazówki wysokości leżą wyżej (filtr wysokości Dolby: szczyt ok. 7 kHz, wcięcie ok. 12 kHz, [US 9 648 440][pat440]). Między tymi punktami **zakładamy** gładką, osiowo symetryczną charakterystykę `D(θ) = −10 dB · (1 − cos θ) / (1 − cos 70°)`.
3. **Strata na suficie.** Płyta gipsowo-kartonowa przy 4 kHz ma α ≈ 0,09, więc `10·log10(1 − α) ≈ −0,4 dB` (typowe tabele pochłaniania). Panele akustyczne pochłaniają znacznie więcej. Dlatego Dolby każe je wymienić w miejscu odbicia.
4. **Przeciek.** Część dźwięku trafia do uszu prosto z głośnika. Liczymy go tak samo (1/r i kierunkowość, bez straty na suficie).

Wynikiem jest **przewaga odbicia nad przeciekiem** w danym punkcie:

`R = [D(θ_odb) − 20·log10(d_odb) − 0,4 dB] − [D(θ_bezp) − 20·log10(d_bezp)]`

Przykład (sprawdzony w `reflection.test.ts`): przetwornik na wysokości uszu 2,5 m przed słuchaczem, sufit 2,6 m, uszy 1,2 m: droga 3,75 m zamiast 2,5 m, promień odbity 21,8° od osi (−1,1 dB), przeciek 70° od osi (−10 dB), `R ≈ 5,0 dB`.

### Dlaczego liczy się różnica poziomów, a nie czasu

Przeciek przychodzi wcześniej niż odbicie, zwykle o 2–6 ms. W płaszczyźnie poziomej taki sygnał przejąłby lokalizację (efekt pierwszeństwa). W płaszczyźnie pionowej efekt pierwszeństwa jest słaby. Wallis i Lee ([JAES 64(10), 2016][wallis]) nie znaleźli istotnego wpływu różnicy czasu na próg lokalizacji między głośnikami ustawionymi jeden nad drugim i wnioskują, że efekt pierwszeństwa nie jest cechą lokalizacji w płaszczyźnie pośrodkowej. Dizon i Litovsky (2004, za [Ege i in. 2018][ege]) opisują w tej płaszczyźnie raczej uśrednianie kierunków. Wcześniejsza praca Wallisa i Lee (JAES 2015) znalazła jednak istotny wpływ różnicy czasu w zakresie 0–10 ms i wiązała go z filtrem grzebieniowym. Wynik nie jest więc jednoznaczny. Przyjmujemy, że w zakresie do 5 ms, w którym leżą nasze opóźnienia, decyduje różnica poziomów, tak jak u Lee (2011).

### Ocena: część „Odbicie od sufitu”

Liczymy `R` dla każdego modułu i bierzemy najmniejsze. Część wchodzi do reguły najsłabszej części tak jak pozostałe.

| Poziom | Warunek | Podstawa |
|---|---|---|
| Bardzo dobrze | R ≥ 6 dB | [Lee (2011, AES 131st Convention, paper 8556)][lee2011]: przy różnicy czasu do 5 ms obraz przenosi się w całości do jednego z głośników pary pionowej przy różnicy poziomów 6–7 dB, a drugi głośnik przestaje być słyszalny przy 9–10 dB. [Wallis i Lee 2016][wallis] podają 9–10,5 dB dla pasm 1–8 kHz. |
| Dobrze | R ≥ 3 dB | założenie: połowa progu; odbicie wyraźnie przeważa |
| Słabiej | R ≥ 0 dB | założenie: odbicie głośniejsze od przecieku, więc przy uśrednianiu kierunków obraz jest bliżej sufitu niż głośnika |
| Dominuje bliski głośnik | R < 0 dB | dźwięk „z góry” słychać z wysokości modułu |

Głośniki Atmos Enabled wchodzą też do części „Sufit” (różnice poziomów między głośnikami warstwy górnej, RP22 parametr 10). Poziom odbicia uwzględnia kierunkowość i stratę na suficie. Nie mają kątów Dolby, więc nie wchodzą do warunku kątów obszaru najdokładniejszego obrazu.

**Co z tego wynika i czy to się zgadza z Dolby.** Model sam odtwarza zalecenia, których nie wpisaliśmy do niego wprost:

- przy 0,9 m od modułu (minimum Dolby) wychodzi R ≈ −0,7 dB, czyli dominuje głośnik; przy 1,5 m ok. 3 dB; od 2,5 m ok. 5 dB (sufit 2,6 m),
- przy suficie 3,66 m i 2,5 m odległości R spada do ok. 3 dB, a przy 2,3 m rośnie do ok. 5 dB (Dolby: przy wyższym suficie „bardziej rozmyty” dźwięk),
- przetwornik 10–20 cm nad uszami poprawia R o 0,5–1 dB przy 3 m i o 1,2–2,4 dB przy 1,5 m (Dolby: „na wysokości uszu albo trochę wyżej”).

**Główne miejsce ma zwykle „Dobrze”, nie „Bardzo dobrze”.** Przy minimalnej kierunkowości dopuszczanej przez Dolby R w głównym miejscu wynosi 4–6 dB, a więc mniej niż 6 dB z badań Lee. To zgodne z opisem samego Dolby: dźwięk z głośników Enabled jest „nieco bardziej rozproszony” niż z głośników w suficie ([wytyczne 2018][dolby18]). Certyfikowany model może tłumić przeciek mocniej. Wtedy wynik jest ostrożny. Jeśli producent poda tłumienie w kierunku 70°, wystarczy zmienić `DIRECT_REJECTION_DB`.

**Podpowiedź.** Gdy wyznacza ją odbicie, program sprawdza podniesienie wszystkich modułów co 5 cm, najwyżej do połowy ściany. Przy suficie 2,6 m i uszach 1,2 m granica to 1,3 m, więc zapas jest mały.

**Założenia i ograniczenia:**

- sufit płaski i gładki; skosy, belki, oświetlenie i wentylacja nie są modelowane (według Dolby oprawy i kratki nie przeszkadzają wyraźnie),
- przetwornik celuje w główne miejsce; kierunkowość jest jedna dla całego pasma wskazówek wysokości, bez zależności od częstotliwości i bez rozpraszania na suficie,
- nie liczymy wpływu filtra wysokości Dolby, który według Dolby nakłada wskazówki wysokości także na przeciek, ani odbić od ścian,
- progi Lee oraz Wallisa i Lee zmierzono dla dwóch głośników jeden nad drugim przed słuchaczem, z górnym głośnikiem opóźnionym i ściszonym. U nas sytuacja jest odwrotna: górne (odbite) źródło jest główne, a dolne przychodzi wcześniej. Stosujemy te progi symetrycznie, bo efekt pierwszeństwa nie działał tam istotnie. To założenie.

## 4. Czego model nie obejmuje

Odbić (poza odbiciem od sufitu dla Atmos Enabled), pogłosu, basu i rezonansów pomieszczenia, kierunkowości konkretnych głośników, przeszkód ani treści filmu. Bas może różnić się między miejscami o ponad 20 dB (RP22, rozdz. 7), a kalibracja z wielu pozycji tego nie wyrówna ([Toole 2015][toole]).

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
- [Dolby Atmos Enabled Speaker Technology, Dolby 2016][enabled]
- [Dolby Atmos Home Theater Installation Guidelines, Dolby 2018][dolby18]
- [Patent Dolby US 10 728 692: Audio speakers having upward firing drivers for reflected sound rendering][pat692]
- [Patent Dolby US 9 648 440: Virtual height filter for reflected sound rendering using upward firing drivers][pat440]
- [Wallis, Lee: Vertical Stereophonic Localization in the Presence of Interchannel Crosstalk, JAES 64(10), s. 762–770, 2016][wallis]
- [Lee: The relationship between interchannel time and level differences in vertical sound localisation and masking, AES 131st Convention, paper 8556, 2011][lee2011]
- [Ege, van Opstal, van Wanrooij: Testing the Precedence Effect in the Median Plane, Scientific Reports 2018][ege]; wyniki Dizon i Litovsky (JASA 2004) znamy z tej pracy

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
[enabled]: https://professional.dolby.com/siteassets/tv/home/dolby-atmos/dolby-atmos-enabled-speaker-technology.pdf
[dolby18]: https://www.dolby.com/siteassets/technologies/dolby-atmos/atmos-installation-guidelines-121318_r3.1.pdf
[pat692]: https://patents.google.com/patent/US10728692B2/en
[pat440]: https://patents.google.com/patent/US9648440B2/en
[wallis]: https://www.researchgate.net/publication/309470501_Vertical_Stereophonic_Localization_in_the_Presence_of_Interchannel_Crosstalk_the_Analysis_of_Frequency-Dependent_Localization_Thresholds
[lee2011]: https://www.researchgate.net/publication/287642316_The_relationship_between_interchannel_time_and_level_differences_in_vertical_sound_localisation_and_masking
[ege]: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5989261/
