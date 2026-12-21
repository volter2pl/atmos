# Model geometryczny i akustyczny

Program pomaga ustawić głośniki względem kanapy. Nie zastępuje pomiaru mikrofonem.

To opis techniczny. Prostszy, z przykładem do policzenia i listą ograniczeń: [Jak oceniamy „Film i gry”](film-i-gry.md).

## 1. Zgodność z Dolby (geometria)

Kąty pochodzą z kart Dolby w `notes/` (`sell-sheet-5.1.4-mounted.pdf`, `5_1_2_overhead_speakers_setup.pdf`, `5_1_4_atmos_enabled_speaker_setup.pdf`, `5_1_4_hybrid_overhead_dolby_atmos_enabled_speaker_setup.pdf`, `2_1_virtual_speakers.pdf`, `7_1_2_overhead_speaker_setup.pdf`) i są zapisane w `src/acoustics/layouts.ts`.

| Głośniki | Układ | Zakres | Start |
|---|---|---|---|
| C | wszystkie poza 2.1 | 0° (można odsunąć do 22°, patrz niżej) | 0° |
| L / R | wszystkie | 22–30° | 26° |
| Ls / Rs | 5.1.x | 110–120° | 115° |
| Ls / Rs | 7.1.2 | 90–110° | 90° |
| SBL / SBR | 7.1.2 | 135–150° | 135° |
| TFL / TFR | 5.1.4, 5.1.4 hybrydowy | 30–55° | 45° |
| TRL / TRR | 5.1.4 | 125–150° | 135° |
| TML / TMR | 5.1.2, 7.1.2 | 65–100° | 80° |
| FDL / FDR | 5.1.4 Enabled | bez kątów: na L/R albo do 0,9 m od nich | na głośniku |
| SDL / SDR | 5.1.4 Enabled, 5.1.4 hybrydowy | bez kątów: na Ls/Rs albo do 0,9 m od nich | na głośniku |

- Kolumna „Start” to **kąt wzorcowy planera** (`ideal`), a „Zakres” obejmuje już dopuszczalne odstępstwa montażowe. Dla głośników na wysokości uszu wzorzec to linia przerywana z rysunku karty, która biegnie od miejsca do głośnika. Karta podpisuje liczbami tylko granice zakresu, więc kąt linii zmierzyliśmy na obrazie z PDF, od przecięcia linii 0° i 90°: L/R 25,7°, Ls/Rs 115,2° na karcie 5.1.2 oraz 90,0° i 135,7° na karcie 7.1.2. Zaokrąglamy do 26°, 115°, 90° i 135°; przy tylnych to też podpis przy linii i wartość nominalna ITU-R BS.2051.
- **Punkt miejsca to głowa** (środek między uszami), nie środek siedziska. Kąty, czasy i poziomy liczy się tam, gdzie słychać: RP22 mierzy odległości od środka głowy, Dolby podaje uszy na wysokości 1,2 m, a na rysunkach z boku kąty sufitowych wychodzą z głowy. Na kartach głowa wyprostowanego słuchacza jest nad środkiem siedziska, więc oba punkty się pokrywają. Kto opiera głowę o oparcie, ma ją zwykle 20–30 cm dalej od ekranu niż środek siedziska. Dla surroundu 1,5 m obok 25 cm zmienia kąt z 90° na ok. 80°, a tylny 135° na ok. 127°, czyli poza kartę. Dla L/R 3 m dalej to ok. 2°. Interfejs i help API proszą o zaznaczenie głowy.
- Zacieniowany obszar na planie pokazuje zakres kąta. Dla sufitowych jest to wyłącznie kąt w **rzucie bocznym** (`elevation`), nie pełna elewacja 3D. Drugi wymiar to rozstaw lewa–prawa: linia od faktycznego przedniego L/R po tej samej stronie. Przecięcie obu linii jest pozycją wzorcową; rozstaw może być asymetryczny, jeśli L i R stoją asymetrycznie.
- Opcja „Przyciągaj do wzorca” działa niezależnie dla kąta (w pobliżu ±2°) i linii L/R (zasięg myszy 10 pikseli ekranu). To zasięgi chwytania, nie tolerancje Dolby. Wyłączenie pozwala ustawiać dokładniej, ale nie rozszerza zakresu kąta. API `speakers.move` zachowuje precyzję niezależnie od tej opcji; `speakers.snap` ustawia sam kąt, a `speakers.alignTop` oba wymiary sufitowego.
- Karty Dolby nie określają liczbowej tolerancji odejścia w bok od linii L/R. Raportujemy odchylenie w metrach (`lateralAlignment.deviationM`) i brak takiej tolerancji (`toleranceM: null`). Próg uwagi `tops-misaligned` (30 cm) jest założeniem planera; brak uwagi nie potwierdza ustawienia na linii. Poprawny kąt boczny nie potwierdza poprawnego rozstawu.
- Jeżeli cztery głośniki sufitowe nie mieszczą się w tych granicach, należy sprawdzić 5.1.2 w jego własnej geometrii. Wyrównane poziomy nie potwierdzają poprawnej lokalizacji obiektów; większa liczba głośników nie jest celem samym w sobie.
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
- obniżenie oceny otoczenia lub sufitu o jeden poziom, gdy lewy głośnik słychać z prawej (lub odwrotnie; surround tylny dopiero ponad 10° za kierunkiem „prosto do tyłu”, część 8) albo surround słyszany z przodu: boczny, gdy stoi ponad 0,5 m przed miejscem wzdłuż osi zestawu (strefa surroundów bocznych w RP22 5.6.1 sięga do 500 mm przed pierwszy rząd), a tylny, gdy widać go pod kątem mniejszym niż 80° (90° minus rozmycie lokalizacji); sama zasada zachowania stron pochodzi z RP22 (5.6.1 i 5.8.1), a użycie granicy strefy jako progu oceny to założenie,
- uwaga o przesuniętych dźwiękach z przodu od 0,7 ms różnicy czasu,
- bez kalibracji otoczenie i sufit porównujemy także z głośnikami przednimi, bo RP22 zakłada wyrównane poziomy.

**„Bardzo dobrze” nie oznacza zgodności z RP22.** Standard ma 21 parametrów, a układy 5.1.2 i 5.1.4 nie spełniają niektórych z nich nawet w środku, np. kąta między surroundami. Bierzemy z niego tylko progi różnic poziomów.

**Porównanie z testami odsłuchowymi.** W [Peters i in. 2013][peters] (5.0, promień 4,2 m) miejsce 1,3 m w bok dostało średnio 82 punkty na 100, a 2,6 m w bok 56. Nasz model daje tam „dobrze” i „dominuje bliski głośnik”. W [Conetta i in. 2014][conetta] (5.0, promień 2 m) przesunięcie o 1 m obniżyło ocenę o maksymalnie 30%, a nasz model daje „słabiej” (różnica surroundów 8,5 dB). Wcześniej, z progiem 80° także dla surroundów bocznych, dawał tam „dominuje bliski głośnik” i był surowszy od słuchaczy; granica strefy z RP22 lepiej zgadza się z tym wynikiem. To głównie muzyka, bez obrazu i sufitu, więc nie jest to walidacja. Przesunięcia w przód i w tył model opisuje słabo.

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

**Podpowiedź.** Gdy wyznacza ją odbicie, program sprawdza podniesienie wszystkich modułów co 5 cm, najwyżej do połowy ściany. Przy suficie 2,6 m i uszach 1,2 m granica to 1,3 m, więc zapas jest mały. Jeśli to nie pomaga, a najsłabszy moduł stoi na surroundzie, sprawdza odsunięcie surroundów razem z modułami.

**Założenia i ograniczenia:**

- sufit płaski i gładki; skosy, belki, oświetlenie i wentylacja nie są modelowane (według Dolby oprawy i kratki nie przeszkadzają wyraźnie),
- przetwornik celuje w główne miejsce; kierunkowość jest jedna dla całego pasma wskazówek wysokości, bez zależności od częstotliwości i bez rozpraszania na suficie,
- nie liczymy wpływu filtra wysokości Dolby, który według Dolby nakłada wskazówki wysokości także na przeciek, ani odbić od ścian,
- progi Lee oraz Wallisa i Lee zmierzono dla dwóch głośników jeden nad drugim przed słuchaczem, z górnym głośnikiem opóźnionym i ściszonym. U nas sytuacja jest odwrotna: górne (odbite) źródło jest główne, a dolne przychodzi wcześniej. Stosujemy te progi symetrycznie, bo efekt pierwszeństwa nie działał tam istotnie. To założenie.

### Układ hybrydowy: sufitowe z przodu, odbijające z tyłu

Układ `5.1.4-hybrid-rear-enabled` (karta `notes/5_1_4_hybrid_overhead_dolby_atmos_enabled_speaker_setup.pdf`) ma TFL i TFR w suficie oraz SDL i SDR na surroundach. Dolby wprost dopuszcza takie połączenie: gdy głośniki sufitowe są z przodu, z tyłu mogą grać Atmos Enabled, i odwrotnie ([wytyczne 2018][dolby18], „Combination: Overhead and Dolby Atmos enabled speakers” i rysunek 15). Układu odwrotnego (rysunek 16, karta `5_1_4_hybrid_overhead.pdf`) jeszcze nie obsługujemy.

Obie pary liczymy wzorami dla ich rodzaju. Nowe jest to, że trzeba je zgrać ze sobą:

| Co | Głośniki w suficie | Atmos Enabled | Wspólnie |
|---|---|---|---|
| Miejsce | kąty z karty, 30–55° | na surroundach albo do 0,9 m od nich | – |
| Czas i poziom | droga prosta, 1/r | źródło pozorne, 1/r, kierunkowość, strata na suficie | wyrównane w głównym miejscu |
| Ocena | – | „Odbicie od sufitu” (R) tylko dla SDL i SDR | „Sufit”: różnica poziomów wszystkich czterech, RP22 parametr 10 |

**Zgranie w amplitunerze.** Przy głośnikach w odległości 3 m, suficie 2,6 m i uszach 1,2 m sufitowy jest 2,38 m od uszu, a droga odbicia ma 4,10 m. Para sufitowa musi więc czekać 5,0 ms i grać o 6,8 dB ciszej niż odbijająca, przy tej samej skuteczności głośników (rachunek w `hybrid.test.ts`). Bez kalibracji ta różnica zostaje. Dolby ostrzega, że automatyczna kalibracja potrafi źle ustawić odległość głośników Enabled ([wytyczne 2018][dolby18], „Setting distance”). Gdyby zmierzyła dźwięk prosto z głośnika zamiast odbicia, tutaj pomyliłaby się o 1,1 m, czyli 3,2 ms (nasz rachunek). W układzie z samymi Enabled błąd dotyczyłby wszystkich głośników górnych podobnie, a w hybrydzie rozsuwa przód i tył. Dlatego przy tabeli amplitunera jest osobne przypomnienie.

**Rodzaj głośników.** Każda para musi być w amplitunerze ustawiona osobno. Denon AVR-X3900H ma układ „Top Front” + „Surround Dolby” ([instrukcja][denon-x39], tabela „4-channel height speakers”). Inne modele i marki mogą używać innych nazw albo nie mieć tego połączenia; trzeba to sprawdzić przed zakupem.

**Słaby punkt: odległość surroundów.** R zależy od odległości modułu, a surroundy stoją w salonie często bliżej niż L i R. Główne miejsce, sufit 2,6 m, przetwornik na wysokości uszu:

| Odległość Ls/Rs | R | Ocena odbicia |
|---|---|---|
| 1,0 m | 0,1 dB | słabiej |
| 1,5 m | 2,9 dB | słabiej, tuż przy progu |
| 2,0 m | 4,3 dB | dobrze |
| 3,0 m | 5,2 dB | dobrze |

**Skąd słychać tył.** Odbicie z surroundów (115°, 3 m) ma w rzucie bocznym 114°, a sufitowe tylne w 5.1.4 stoją pod kątem 135°. Dźwięk „z góry z tyłu” przychodzi więc bliżej boku i miejsca nad głową. Kąt między parą przednią a tylną wynosi 69° zamiast 90°. RP22 (parametr 9) dopuszcza na poziomie 2 najwyżej 80°, ale to nie jest przewaga hybrydy: mniejszy kąt bierze się z tego, że tył jest mniej z tyłu. Tego parametru nie oceniamy.

**Zasięg.** „Góra: częściowo”, choć głośniki górne są cztery. RP22 dopuszcza odbijające tylko na poziomach 1 i 2 (parametr 8), a sam Dolby opisuje ich dźwięk jako nieco bardziej rozproszony. Ocena miejsca wynosi zwykle „Dobrze”, tak jak w układzie z samymi Enabled, bo wyznacza ją najsłabsza część. Lepsza para przednia jej nie podnosi.

**Czego nie wiemy i nie liczymy:**

- **Barwa.** RP22 (3.1.3) uznaje zgodność barwy za ważną, gdy dźwięk przechodzi między głośnikami, a Dolby zaleca głośniki sufitowe dobrane barwą do głównych. Moduły Enabled nie są pełnopasmowe i celowo zmieniają barwę filtrem wysokości, więc przelot z przodu do tyłu może zmieniać brzmienie. Nie znaleźliśmy testu odsłuchowego, który porównywałby głośnik sufitowy z odbijającym w jednym układzie, więc nie zgadujemy progu i nie obniżamy oceny.
- **Czy tył jest dobrym miejscem na słabszą parę.** [Mironovs i Lee (AES 144, 2018)][mironovs] stwierdzili, że położenie źródeł za głową słyszymy z większym rozrzutem niż z przodu. Przemawia to za prawdziwymi głośnikami z przodu, ale badano zwykłe głośniki, a nie odbicia. To poszlaka, nie wynik modelu.
- **Kierunkowość głośnika sufitowego.** Jak w pozostałych układach zakładamy, że gra tak samo we wszystkie strony. Uwaga `tops-off-axis` podpowiada, kiedy skierować go na kanapę.
- **Podział basu.** Dolby każe ustawić go według możliwości każdego głośnika i danych producenta; nie podajemy częstotliwości.

## 4. System 2.1 (bez głośnika centralnego)

Układ `2.1` (karta `notes/2_1_virtual_speakers.pdf`) to L i R pod kątem 22–30° i subwoofer. Boki, tył i górę amplituner może tylko symulować.

### Głos jako źródło pozorne

Bez głośnika centralnego głos grają jednakowo L i R, a słuchacz słyszy go pośrodku. Tylko na osi. Z boku bliższy głośnik gra wcześniej i głośniej, więc głos się do niego przesuwa. [Wittek i Theile (AES 112, 2002)][wittek] podają przesunięcie jako ułamek drogi od środka do głośnika:

`A = 7,5% · ΔL [dB] + 13% · Δt [0,1 ms]`, przycięte do ±100%

Wpływy poziomu i czasu się sumują, a wynik nie zależy od kąta między głośnikami. Zależność jest liniowa do ok. 75%. Bliżej głośnika wyniki badań się rozchodzą, więc liniowe przedłużenie do 100% to **uproszczenie**. Kierunek głosu to środek między kierunkami na L i R przesunięty o `A` połowy kąta między nimi. Stosowanie tego wzoru poza osią, gdzie ΔL i Δt biorą się z odległości, to nasze **założenie**.

Kąt między tak policzonym głosem a telewizorem wchodzi do części „Dialogi przy ekranie” z tymi samymi progami 11° i 20°. Przy L i R w odległości 3 m wychodzi:

| W bok od osi | Głos obok obrazu | Ocena |
|---|---|---|
| 0 | 0° | bardzo dobrze |
| 10 cm | 9° | bardzo dobrze |
| 20 cm | 18° | dobrze |
| 30 cm i dalej | 25–26° (głos w bliższym głośniku) | słabiej |

Gdy `A` sięga 100%, głos słychać tylko z jednego głośnika i stereo się rozpada. Ocena wynosi wtedy najwyżej „słabiej”, także z tyłu pokoju, skąd ten głośnik widać blisko obrazu (**założenie**).

Obszar najdokładniejszego obrazu ma tu dodatkowy warunek: przesunięcie głosu do 10° (to samo rozmycie lokalizacji co dla kątów). Wychodzi pas o szerokości ok. 0,2 m.

**Czy to się zgadza z badaniami.** W teście [Zielińskiego, Rumseya i Becha][zielinski] wersje bez kanału centralnego traciły poza środkiem najwięcej, a dodanie obrazu pogarszało ich ocenę. Według autorów przyczyną była najpewniej niezgodność dźwięku z obrazem. Kierunek jest więc potwierdzony, ale samych szerokości pasa nie sprawdziliśmy testem odsłuchowym. [ITU-R BS.1116-3][bs1116] dopuszcza w stereo miejsca do 0,7 m od środka, więc nasza ocena jest surowsza. Mówi jednak tylko o głosie przy ekranie, a nie o całej jakości.

### Czego w 2.1 nie oceniamy

- **Wirtualizacji.** Dolby nie publikuje algorytmu. Systemy z kasowaniem przesłuchu, które działają podobnie, wymagają głowy niemal w jednym miejscu: ok. ±5 cm w bok według [Rose i in. 2002][rose] (znamy tylko streszczenie). Dlatego program nie liczy symulowanych kierunków jako pokrycia.
- **Mapy poza zasięgiem głośników.** Dwa głośniki nie otaczają słuchacza, więc tylną krawędź mapy stawiamy tam, gdzie stałyby surroundy (115°). To zasięg rysunku, bez wpływu na ocenę.

## 5. Dwie skale: ocena miejsca i zasięg systemu

Jedna skala nie wystarcza. Gdyby 2.1 tracił punkty za brak surroundów, nigdy nie dostałby „bardzo dobrze”, choćby stał idealnie. Gdyby pokazać tylko wysoką ocenę, 2.1 wyglądałby jak 5.1.4. To dwa pytania, więc są dwie odpowiedzi:

| | Jak słychać | Co daje system |
|---|---|---|
| Pytanie | czy ten system dobrze gra na tym miejscu? | skąd dźwięk w ogóle może dobiegać? |
| Zależy od | ustawienia, miejsca, kalibracji | tylko od składu systemu |
| Najwyższy wynik w 2.1 | możliwy | niemożliwy |

**Zasięg** (`src/acoustics/coverage.ts`) ma trzy części po trzy stopnie:

| Część | Brak | Częściowo | W pełni | Podstawa |
|---|---|---|---|---|
| Przód | – | głos pozorny między L i R | głośnik centralny | część 4 |
| Wokół | brak surroundów | przerwa ponad 80° nawet w zakresach karty | w zakresach karty da się zejść do 80° | [RP22][rp22], parametr 5, poziom 2 |
| Góra | brak | 2 sufitowe, Atmos Enabled albo układ hybrydowy | co najmniej 4 sufitowe | RP22 5.8.2 i parametr 8 |

RP22 stosuje próg 80° do sąsiednich surroundów. Użycie go dla całego kręgu to **założenie**. Zgadza się z aneksem E: 5.1.4 ma lukę między ekranem a surroundami, a 7.1.4 to „minimum pełnego otoczenia”.

**Poziom RP22 dla składu systemu.** Parametr 2 wymaga co najmniej 5 głośników na poziom 1, 11 na poziom 2 i 15 na poziomy 3 i 4 (bez subwoofera). Głośniki odbijające są dopuszczone najwyżej na poziomie 2. Dzięki temu duże systemy tej samej kategorii też się różnią: 5.1.4 daje poziom 1, 7.1.4 poziom 2, a 11.1.8 spełnia wymaganie poziomów 3 i 4. To warunek konieczny, a nie ocena pokoju.

**Kolor mapy** oznacza kategorię: fiolet to tylko przód, zieleń to dookoła, a błękit dookoła i z góry. Ostrzega, że map nie wolno porównywać kolor do koloru. Sam kolor nie wystarcza, bo 5.1.2 i 11.1.8 są w tej samej kategorii, a kolejności kategorii z odcienia nie widać. Dlatego zasięg pokazujemy też na kafelkach wyboru systemu.

**Czy więcej głośników słychać.** [Eaton i Lee (2022)][eaton] porównali 2.0, 5.0, 5.1.4 (bez subwoofera) i 22.2 na nagraniach muzyki klasycznej, dla słuchacza w środku. Stereo wypadło zwykle istotnie gorzej od surroundu, z wyjątkami w poczuciu obecności. Między 5.0 a układem z czterema głośnikami górnymi na ogół nie było istotnej różnicy. Autorzy zaznaczają, że w filmie, z dźwiękami umieszczonymi nad głową, może być inaczej. Dlatego nie zamieniamy zasięgu na procenty ani punkty.

**Głośniki boczne** nie mają osobnej kategorii, ale zmniejszają największą przerwę. Ocena „Wokół” mówi, co system potrafi, więc liczymy ją dla najlepszego symetrycznego ustawienia w zakresach karty (przegląd co 1°, `reachableGap`). Pole `largestGapDeg` i opis podają przerwę przy kątach wzorcowych. Układy 5.1.x mają za słuchaczem 130° bez głośnika, a w zakresach karty co najmniej 120°, więc zostają „częściowo”. W 7.1.2 przy wzorcach przerwa między tylnymi ma 90°, ale z tylnymi bliżej 150° wszystkie przerwy mają 60° (część 8). Dlatego 7.1.2 ma „w pełni”, a opis podpowiada to przesunięcie. Zgadza się to z aneksem E RP22, który nazywa 7.1.x minimum pełnego otoczenia.

## 6. Tryb „Muzyka stereo”

Części 2–5 opisują tryb „Film i gry”. W trybie „Muzyka stereo” grają tylko L, R i subwoofer, tak jak w trybie Stereo amplitunera, także w większym układzie. Pozostałe głośniki są na planie wyszarzone, a mapa ma kolor „tylko przód”. Tryb zmienia ocenę, a nie ustawienie głośników. Dla dwukanałowego sygnału analogowego i PCM (np. CD) Denon ma domyślnie właśnie Stereo; Dolby Surround, DTS Neural:X, Auro-Matic i Multi Ch Stereo trzeba wybrać ([instrukcja AVR-X3900H][denon-x39], tabela „Types of input signals, and corresponding sound modes”). Dwukanałowy Dolby Digital, Dolby Digital Plus i TrueHD domyślnie rozkłada Dolby Surround. Upmixu (rozkładania stereo na wszystkie głośniki) nie liczymy, bo zależy od algorytmu. Kod: `playing` w `src/acoustics/layouts.ts`.

### Część „Scena stereo”

Zastępuje „Dialogi przy ekranie”. Punktem odniesienia jest środek między kierunkami na L i R, widziany z danego miejsca, a nie ekran. Przesunięcie wokalu liczymy wzorem z części 4.

| Poziom | Warunek | Pasmo przy L/R w 3 m | Podstawa |
|---|---|---|---|
| Wokal pośrodku (4) | ≤ 1/3 drogi od środka do głośnika | ok. ±10 cm (52°), ±8 cm (60°) | rozmycie lokalizacji 10° przy zalecanej scenie 60° (2 × 30°); użycie jako progu to **założenie** |
| Wokal trochę z boku (3) | ≤ 75% drogi do głośnika | ok. ±21 cm (52°), ±19 cm (60°) | granica liniowości u [Witteka i Theilego][wittek]; jako próg jakości to **założenie** |
| Wokal przy bliższym głośniku (2) | > 75%; od 100% wokal tylko z jednego głośnika | dalej | **założenie**, tak samo jak dla 2.1 w filmie |

Oba progi są w tej samej mierze, ułamku drogi do głośnika, więc strefy tworzą lejek i zachowują proporcje w każdej odległości. Linia najdokładniejszej sceny używa tego samego progu 1/3 (w filmie zostaje 10°).

Najniższy poziom, „Dominuje bliski głośnik”, daje dopiero część „Dźwięk z przodu” (różnica L–R ponad 6 dB). Tylko on znaczy „lepiej tu nie siadać”. Pozostałe mówią, gdzie słychać wokal, a nie czy muzyka brzmi dobrze, dlatego mają inne nazwy niż w filmie.

**Kierunek głowy.** Model go nie zakłada: różnica dróg z L i R do głowy zależy od miejsca, a nie od tego, w którą stronę patrzysz, a kąt liczymy od środka sceny widzianego z tego miejsca. Dalej od głośników to samo odsunięcie w bok daje mniejszą różnicę czasu (≈ 2·x·sin(połowa kąta)/c), więc pas się rozszerza. Różnica poziomów jest z daleka mała i sama byłaby prawie niezauważalna; o położeniu wokalu decyduje czas. Pogłosu nie liczymy, a daleko od głośników w żywym pokoju rozmywa on scenę wszędzie, także na osi. Progów 11° i 20° (Komiyama) nie używamy, bo dotyczą zgodności mowy z obrazem. **Badania, które mówi, jakie przesunięcie wokalu słuchacze akceptują bez obrazu, nie znaleźliśmy.**

**Szerokość sceny.** [RP22][rp22] (5.5.1), [EBU Tech 3276][ebu] i [ITU-R BS.1116-3][bs1116] zalecają 60°. Zależności jakości od kąta nie znaleźliśmy, więc kąt w głównym miejscu daje tylko uwagę `stereo-angle` (poniżej 57°, tolerancja to założenie). Ustawienie 2 × 30° mieści się w zakresie Dolby. BS.1116-3 dopuszcza odległość słuchacza do 1,7 rozstawu głośników, czyli `2·asin(1/3,4)` ≈ 34°. Poniżej opis miejsca mówi, że scena jest wąska, ale poziomu to nie zmienia.

**Dlaczego pas jest węższy niż 0,7 m z normy.** BS.1116-3 podaje, że zalecany obszar odsłuchu *nie powinien przekraczać* promienia 0,7 m, i każe osobno badać wpływ miejsc poza środkiem. To granica obszaru testów, a nie obietnica tej samej sceny. [De Sena i in.][taslp] wyliczają, że przy 60° wokal przechodzi całkiem do głośnika 34 cm od osi (1 ms), a niepewność lokalizacji rośnie już przy 10 cm. U nas wychodzi 25 cm, bo dodajemy wpływ poziomu. Autorzy zaznaczają, że pogorszenie jest stopniowe.

### Czego nie liczymy, a o czym uprzedzamy

- **Ściany.** EBU i ITU wymagają odbić słabszych o co najmniej 10 dB (1–8 kHz, do 15 ms) i symetrii pokoju. Poziomu odbić nie da się policzyć bez pochłaniania ścian i kierunkowości głośników. Z rzutu sprawdzamy tylko odstęp 1 m (`near-wall`) i różnicę odległości L i R od ścian bocznych ponad 0,5 m (`stereo-asymmetry`; próg to założenie).
- **Bas.** W trybie Stereo gra też podłączony subwoofer ([Denon AVR-X1800H][denon]), ale przy przednich „Full Range” i ustawieniu „LFE” może milczeć.
- **Skręcenie głośników.** Mogłoby wyrównywać poziomy z boku, ale decyduje czas dotarcia. W próbnym rachunku (spadek 3–12 dB przy 60° od osi, L/R w 3 m, 60°) pas poszerzał się tylko o 1–5 cm. Wynik zależy od głośnika, więc go nie pokazujemy. Pracy Aartsa (AES 94, 1993) o głośnikach projektowanych pod ten efekt nie czytaliśmy.
- **Kalibracja w trybach Direct.** Yamaha R-N1000A w Pure Direct [wyłącza ustawienia YPAO][yamaha]. Denon AVR-X1800H w Direct i Pure Direct [nie pozwala ustawić MultEQ][denon-direct]; o odległościach i poziomach sprawdzone strony instrukcji nie mówią. Dlatego „Amplituner skalibrowany” zostaje opcją użytkownika.

Źródła tej części czytaliśmy we fragmentach pełnych tekstów, nie w streszczeniach.

## 7. Czego model nie obejmuje

Odbić (poza odbiciem od sufitu dla Atmos Enabled), pogłosu, basu i rezonansów pomieszczenia, kierunkowości konkretnych głośników, przeszkód ani treści filmu. Bas może różnić się między miejscami o ponad 20 dB (RP22, rozdz. 7), a kalibracja z wielu pozycji tego nie wyrówna ([Toole 2015][toole]).

Ściany zaznaczone przez użytkownika nie zmieniają oceny dźwięku. Służą do:

- ostrzeżenia, gdy ściana przecina linię słuchacz–głośnik,
- przycięcia mapy do miejsc widocznych z punktu odsłuchu; osób za ścianą nie oceniamy,
- pomiaru odległości prostopadłej do ścian,
- dosunięcia głośników do pokoju z zachowaniem kątów Dolby (środek głośnika 15 cm od ściany – założenie projektowe),
- wskazówki EBU Tech 3276: głośniki ≥ 1 m od ścian, słuchacz ≥ 1,5 m od ściany bocznej i tylnej. To zalecenie dla studiów.

Pogłos zmniejsza różnice poziomów między miejscami, więc kryterium poziomu jest raczej ostrożne.

## 8. Układ 7.1.2: surroundy z boków i z tyłu

Karta `notes/7_1_2_overhead_speaker_setup.pdf`. Od 5.1.2 różni się tylko głośnikami na wysokości uszu: Ls i Rs przechodzą na boki, a z tyłu dochodzą SBL i SBR. Oznaczenia pochodzą z amplitunerów („Surround Back”), Dolby pisze „left & right rear surround”. Para sufitowa TML/TMR ma te same kąty co w 5.1.2. Kod: `BED_7_1` w `src/acoustics/layouts.ts`, testy: `src/acoustics/surround71.test.ts`.

| Głośniki | 5.1.2 | 7.1.2 (karta Dolby) | ITU-R BS.2051-3, układ I (0+7+0) |
|---|---|---|---|
| Ls / Rs | 110–120°, wzorzec 115° | 90–110°, wzorzec 90° | 85–110°, nominalnie 90° |
| SBL / SBR | – | 135–150°, wzorzec 135° | 120–150°, nominalnie 135° |

Te same zakresy pokazuje rysunek układu 7.1 w [wytycznych Dolby 2018][dolby18] (s. 33). Zakresy Dolby mieszczą się w zakresach [ITU-R BS.2051][bs2051].

### Wzorce: linie przerywane z karty

Wzorzec to linia przerywana, którą karta prowadzi od miejsca do głośnika. Boczna biegnie poziomo, na 90,0°, a łuk do 110° pokazuje, o ile można ją odchylić do tyłu. Tylna wychodzi pod kątem 135,7° (pomiar rysunku, część 1), a łuk sięga 150°. Ta sama zasada daje wzorce 26° i 115° z karty 5.1.2, których planer używał od początku. Wzorzec ustawia głośnik na starcie, przyciąga go przy przeciąganiu i wyznacza przerwy w opisie „Co daje system”. Oceny miejsca nie zmienia, bo ta zależy od faktycznych kątów.

Oba wzorce leżą na granicach zakresów. Na karcie 5.1.2 linie są w środku zakresów, a tu Dolby rysuje głośniki na skraju i pokazuje, w którą stronę wolno je odsunąć. Skutek to przerwa 90° między tylnymi, opisana niżej. Surround boczny na 90° sąsiednie miejsca widzą lekko z przodu, ale ocena tego nie karze, dopóki stoi w strefie RP22 (niżej).

### Co daje druga para surroundów

W 5.1 dźwięk zza głowy powstaje jako źródło pozorne między Ls i Rs, a przerwa za słuchaczem ma 130°. [Theile i Plenge (1977)][theile] zmierzyli, że źródła pozorne z boku są niestabilne. Para głośników o rozwarciu 60° wokół kierunku 90° przy różnicy 6 dB przesuwa obraz o ponad 40°, a ta sama para z przodu o około 14°. Rozrzut między słuchaczami był przy tym bardzo duży. Wniosek autorów: kierunki z boku muszą grać prawdziwe głośniki. RP22 opisuje układy 5.1.2 i 5.1.4 jako „unstable rear image” (aneks E.2.2 i E.2.3).

W 7.1.2 boki i tył mają własne głośniki. Przy wzorcach przerwy wynoszą L–Ls 64°, Ls–SBL 45° i SBL–SBR 90°. Ostatnia przekracza próg RP22 dla sąsiednich surroundów na poziomie 2 (80°, parametr 5), ale karta pozwala ją zamknąć. Tylne na 150° i L na 30° dają ustawienie co 60°: ±30°, ±90°, ±150°. Spełnia ono nawet poziom 3 RP22 (60°), a jako sześć głośników dookoła zaproponowali je już Theile i Plenge. Dlatego „Wokół” ma w 7.1.2 ocenę „w pełni” (część 5), a opis podpowiada przesunięcie tylnych. Para za słuchaczem jest symetryczna względem głowy, tak jak L i R, więc źródło pozorne pośrodku jest stabilniejsze niż między głośnikami z boku. Progu dla takiej pary nie znaleźliśmy. Poziom RP22 dla składu systemu zostaje 1: głośników bez subwoofera jest 9, a poziom 2 wymaga 11.

### Ocena miejsca

Progi różnic się nie zmieniają. Część „Otoczenie” porównuje poziomy wszystkich czterech surroundów, bo RP22 (parametr 6) liczy różnicę między dowolnymi dwoma. Warunek kierunku z przodu (80°) działa jak w 5.1 i dotyczy każdego surroundu osobno. Warunek strony ma dla surroundów tylnych tolerancję, opisaną niżej.

**Surround boczny z sąsiednich miejsc.** RP22 (5.6.1) wyznacza strefę surroundów bocznych: po bokach obszaru odsłuchu, najwyżej 500 mm przed pierwszym rzędem. Dlatego surround boczny jest „z przodu” dopiero wtedy, gdy stoi ponad 0,5 m przed miejscem, mierząc wzdłuż osi zestawu. Wcześniej próg był kątowy (80° od kierunku na głośnik centralny) i przy wzorcu 90° karał każdą osobę ok. 0,5 m obok głównego miejsca. Patrzy ona na ekran, więc jest obrócona o ok. 10°, i dalszy surround widzi pod kątem 79°, choć ten stoi dokładnie obok niej. Takiego surroundu nie da się usłyszeć „z przodu” bardziej niż w miejscu, które RP22 dopuszcza. Zmiana dotyczy wszystkich układów. W 5.x poprawiła tylko skrajne miejsca (1,8 m w bok w 5.1.4 i porównanie z Conettą, część 2), bo surroundy na 110–120° rzadko stoją przed kimkolwiek. Dla surroundów tylnych zostaje próg 80°, a ich położenie za miejscami sprawdza uwaga `back-not-behind`.

**Kanapa przy tylnej ścianie.** Surroundy tylne trzeba wtedy dosunąć do ściany, więc grają tuż za głowami. W dużym pokoju 7.1.2 ocenia miejsca tak samo jak 5.1.2. Ustawienie zalecane, L/R 3 m od głównego miejsca, kalibracja w głównym miejscu, osoby obok na tej samej kanapie:

| Ściana za głównym miejscem | Układ | 0,3 m w bok | 0,6 m w bok | 0,9 m w bok |
|---|---|---|---|---|
| 3 m | 5.1.2 | bardzo dobrze | bardzo dobrze | dobrze |
| 3 m | 7.1.2 | bardzo dobrze | bardzo dobrze | dobrze |
| 0,9 m | 5.1.2 | bardzo dobrze | dobrze | słabiej |
| 0,9 m | 7.1.2 | bardzo dobrze | słabiej | dominuje bliski głośnik |
| 0,7 m | 5.1.2 | bardzo dobrze | słabiej | dominuje bliski głośnik |
| 0,7 m | 7.1.2 | dobrze | słabiej | dominuje bliski głośnik |

Przy ścianie 0,9 m za miejscem SBL i SBR stoją 0,75 m za uszami i 0,75 m od osi. Osoba 0,9 m w bok ma SBR 11° po złej stronie kierunku „prosto do tyłu”, a do tego głośniejszy od reszty. Zgadza się to z [RP22][rp22] (4.1.4): gdy kanapa musi stać przy tylnej ścianie, nie stosuje się surroundów tylnych, a 5.1 jest lepszy niż 7.1. Aneks E (E.2.4) pisze to samo o 7.1.4. Model dochodzi do tego sam, bez osobnego progu odległości od ściany.

**Strona surroundu tylnego.** Dla Ls i Rs zła strona to sam znak: lewy surround po prawej stronie słuchacza. Surround tylny stoi za miejscami, a RP22 (rysunek 5-11) rysuje jego strefę tuż za obszarem odsłuchu, po swojej połowie. Z miejsca blisko jego linii słychać go więc prawie dokładnie z tyłu. Dlatego dla SBL i SBR zła strona zaczyna się dopiero 10° za kierunkiem „prosto do tyłu”, czyli od rozmycia lokalizacji z części 2 (**założenie**). Przykład z prawdziwego projektu: fotel 2,1 m przed SBR i 8 cm na zewnątrz od jego linii ma go 2° za tym kierunkiem. Sam znak obniżyłby ocenę o poziom, choć tego błędu nie da się usłyszeć. Ls i Rs liczymy jak dotąd, więc wyniki 5.1 się nie zmieniły.

**Podpowiedź.** Gdy najgłośniejszym surroundem jest tylny i nie pomaga ani kalibracja, ani odsunięcie surroundów, ani przesunięcie miejsca, podpowiedź radzi układ bez surroundów tylnych, np. 5.1.2.

**Uwaga `back-not-behind`.** RP22 (5.6.1) stawia głośniki Surround Back za ostatnim rzędem, żeby nikt nie słyszał tyłu z boku ani z przodu. Sprawdzamy to wprost: surround tylny musi być dalej od ekranu niż każde ocenione miejsce. Warunek jest geometryczny. Obejmuje więc też surround widziany pod kątem 80–90°, za który ocena miejsca jeszcze nie obniża poziomu. W trybie „Muzyka stereo” uwagi nie ma, bo surroundy nie grają.

### Zmiana systemu

Ls i Rs są w obu systemach, ale mają inny zakres. Nieruszone przechodzą na wzorzec nowego systemu: 115° w 5.1 i 90° w 7.1. Przesunięte zostają na miejscu albo stają na najbliższej granicy zakresu, np. 112° z 5.1.2 daje 110° w 7.1.2. Po powrocie do 5.1.2 surround zostaje na 110°, bo to nadal zakres 5.1.

### Czego nie liczymy

- **Wysokość surroundów tylnych.** Dolby zaleca tę samą wysokość co głośniki przednie, a gdy się nie da, najwyżej 1,25 tej wysokości ([wytyczne 2018][dolby18], rozdz. 2). Model zakłada wszystkie głośniki na wysokości uszu.
- **Kąt między sąsiednimi surroundami w każdym miejscu.** RP22 (parametr 5) mierzy go z każdego miejsca. My liczymy przerwy tylko jako zasięg systemu. Ocena miejsca wychwytuje tylko skrajny przypadek: surround słyszany ze złej strony albo z przodu.
- **Kilka rzędów.** RP22 (5.6.2) uprzedza, że przy jednym surroundzie na stronę każdy rząd słyszy boki inaczej. Model ocenia każdą osobę osobno, więc to widać w ocenach, ale nie radzimy dodatkowych surroundów.
- **Surroundy dipolowe.** Dolby ich nie zaleca. Model zakłada zwykłe głośniki.

## 9. Otoczenie z każdego miejsca (pierścień)

Ocena miejsca i mapa mierzą, czy odsłuch jest **równy**: czy osoba poza środkiem słyszy głośniki w podobnych proporcjach i z właściwych stron. Nie mierzą, jak gęsto głośniki ją **otaczają**. Dlatego większy system może na mapie tylko stracić (więcej głośników do wyrównania, część bliżej ludzi), a zysk z dodatkowych kierunków jest niewidoczny. Ten zysk pokazuje osobna skala, liczona dla każdego miejsca. Kod: `src/acoustics/ring.ts`, testy: `src/acoustics/ring.test.ts`.

**Miara.** [RP22][rp22], parametr 5: największy kąt w poziomie między sąsiednimi głośnikami, mierzony z miejsca słuchacza. Progi: 50° (poziom 4), 60° (3), 80° (2); poziom 1 nie ma wymagania. Liczymy wszystkie głośniki na wysokości uszu, także przednie, bo luka między ekranem a surroundami to typowy problem 5.x (RP22, aneks E). Użycie progu dla całego kręgu to to samo **założenie** co w części 5. Kierunki podajemy względem patrzenia na ekran, czyli na miejsce głośnika centralnego na osi, tak jak w ocenie miejsca.

**Gdzie to widać.**
- Na planie: pierścień wokół osoby albo głównego miejsca, tylko po najechaniu myszą i przy przeciąganiu. Kreski pokazują kierunki głośników, przerwy ponad 80° są pogrubione na pomarańczowo, a liczba podaje największą przerwę. Legenda mapy objaśnia oba znaki. Mapa się nie zmienia.
- W API: `seats[].ring` w `evaluate()` i `ring` w `probe()`.
- W trybie „Muzyka stereo” pierścienia nie ma, bo grają tylko L i R.

**Przykłady** (ustawienie zalecane, głośniki 3 m od głównego miejsca):

| Miejsce | Układ | Największa przerwa | Poziom |
|---|---|---|---|
| główne | 5.1.2 | 130° z tyłu | 1 |
| główne | 7.1.2, wzorce | 90° z tyłu | 1 |
| główne | 7.1.2, L/R 30°, tylne 150° | 60° | 3 |
| 0,6 m w prawo | 7.1.2, wzorce | 88° z tyłu (z przodu po prawej 75°) | 1 |

**Blisko głośnika łuki są po jego stronie.** To nie błąd rysunku. Kto siedzi 0,6 m od Rs (7.1.2), widzi R pod kątem 17°, Rs pod kątem 129°, a SBR już z tyłu po lewej (−134°). Bliski głośnik „rozpycha” kąty sąsiadów, więc po obu jego stronach otwierają się przerwy: 112° i 97°. Dźwięk przesuwany przez tę stronę pokoju powstaje jako źródło pozorne w tak szerokim rozwarciu, a takie źródła z boku są niestabilne (Theile i Plenge, część 8). W praktyce wpada on do bliskiego głośnika. RP22 (5.6.2) opisuje ten sam efekt: przy miejscu blisko ściany i głośnika potrzeba więcej surroundów, żeby żaden nie dominował. Łuk oznacza więc kierunki bez głośnika w zasięgu 80°, a nie miejsca, z których nic nie słychać.

Z miejsca obok przerwy się przesuwają. Po stronie bliższych głośników rosną, a po drugiej maleją. Pierścień pokazuje więc każdej osobie, z którego kierunku nie ma głośnika, niezależnie od tego, jak równo słyszy pozostałe.

**Czego nie mówi.** RP22 mierzy ten parametr w rzucie poziomym. Głośników górnych pierścień nie obejmuje (dla nich RP22 ma osobny parametr 9, którego nie liczymy). Nie mówi też, czy przerwa jest słyszalna w konkretnym filmie: zależy to od tego, czy miks umieszcza tam dźwięki.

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
- [Wittek, Theile: The Recording Angle – Based on Localisation Curves, AES 112th Convention, 2002][wittek]
- [Zieliński, Rumsey, Bech: porównanie algorytmów downmiksu, opis projektu Uniwersytetu Surrey][zielinski]; pełnej pracy (JAES 51(9), 2003) nie czytaliśmy
- [Rose, Nelson, Rafaely, Takeuchi, JASA 112(5), 2002][rose]; znamy tylko streszczenie
- [Eaton, Lee: Subjective evaluations of three-dimensional, surround and stereo loudspeaker reproductions, Acoust. Sci. & Tech. 43(2), 2022][eaton]
- [De Sena i in., IEEE/ACM TASLP vol. 28, 2020][taslp]
- [Merchel, Groth, AES 126th Convention, 2009][merchel]
- [Dolby Atmos Enabled Speaker Technology, Dolby 2016][enabled]
- [Dolby Atmos Home Theater Installation Guidelines, Dolby 2018][dolby18]
- [Denon AVR-X3900H, instrukcja obsługi][denon-x39]
- [Mironovs, Lee: On the accuracy and consistency of sound localisation at various azimuth and elevation angles, AES 144th Convention, 2018][mironovs]
- [Patent Dolby US 10 728 692: Audio speakers having upward firing drivers for reflected sound rendering][pat692]
- [Patent Dolby US 9 648 440: Virtual height filter for reflected sound rendering using upward firing drivers][pat440]
- [Wallis, Lee: Vertical Stereophonic Localization in the Presence of Interchannel Crosstalk, JAES 64(10), s. 762–770, 2016][wallis]
- [Lee: The relationship between interchannel time and level differences in vertical sound localisation and masking, AES 131st Convention, paper 8556, 2011][lee2011]
- [ITU-R BS.2051-3: Advanced sound system for programme production, 2022][bs2051]
- [Theile, Plenge: Localization of Lateral Phantom Sources, JAES 25(4), 1977, preprint][theile]
- [Ege, van Opstal, van Wanrooij: Testing the Precedence Effect in the Median Plane, Scientific Reports 2018][ege]; wyniki Dizon i Litovsky (JASA 2004) znamy z tej pracy

[rp22]: https://cedia.org/site/assets/files/6057/cedia-cta_rp22_v1_2_sept_2023.pdf
[peters]: https://nilspeters.info/papers/2013-canacoust.pdf
[conetta]: https://personalpages.surrey.ac.uk/p.jackson/pub/jaes14/ConettaEtAl_JAES14a_Preprint.pdf
[stenzel]: https://pmc.ncbi.nlm.nih.gov/articles/PMC6538976/
[bs1116]: https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1116-3-201502-I!!PDF-E.pdf
[toole]: https://www.linkwitzlab.com/Toole-Room%20calibration.pdf
[dolby]: https://displaydaily.com/wp-content/uploads/2014/10/dolby-atmos-home-theater-installation-guidelines.pdf
[wittek]: http://www.hauptmikrofon.de/HW/AES112_Wittek_Theile.pdf
[zielinski]: https://iosr.surrey.ac.uk/projects/quality/dmix.php
[rose]: https://doi.org/10.1121/1.1510532
[eaton]: https://www.jstage.jst.go.jp/article/ast/43/2/43_E2169/_pdf
[ebu]: https://tech.ebu.ch/docs/tech/tech3276.pdf
[taslp]: https://arxiv.org/pdf/1907.11425
[merchel]: https://tu-dresden.de/ing/elektrotechnik/ias/aha/ressourcen/dateien/professur/publikationen/Merchel2009g_-_Analysis_and_Implementation_of_a_Stereophonic_Play_Back_System_for_Adjusting_the_-Sweet_Spot201d_to_the_Listeners_Position.pdf
[enabled]: https://professional.dolby.com/siteassets/tv/home/dolby-atmos/dolby-atmos-enabled-speaker-technology.pdf
[dolby18]: https://www.dolby.com/siteassets/technologies/dolby-atmos/atmos-installation-guidelines-121318_r3.1.pdf
[pat692]: https://patents.google.com/patent/US10728692B2/en
[pat440]: https://patents.google.com/patent/US9648440B2/en
[wallis]: https://www.researchgate.net/publication/309470501_Vertical_Stereophonic_Localization_in_the_Presence_of_Interchannel_Crosstalk_the_Analysis_of_Frequency-Dependent_Localization_Thresholds
[mironovs]: https://pure.hud.ac.uk/ws/portalfiles/portal/14022787/AAM_AES_144_Mironovs_and_Lee.pdf
[lee2011]: https://www.researchgate.net/publication/287642316_The_relationship_between_interchannel_time_and_level_differences_in_vertical_sound_localisation_and_masking
[denon]: https://manuals.denon.com/AVRX1800H/EU/EN/DRDZSYyrtgycpw.php
[denon-x39]: https://www.denon.com/on/demandware.static/-/Library-Sites-denon_northamerica_shared/default/dw63870764/downloads/AVR-X3900H_NA_ENG_MANUAL.pdf
[denon-direct]: https://manuals.denon.com/AVRX1800H/EU/EN/GFNFSYuttunruh.php
[yamaha]: https://manual.yamaha.com/av/22/rn1000a/en-US/8393113355.html
[ege]: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5989261/
[bs2051]: https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.2051-3-202205-I!!PDF-E.pdf
[theile]: https://hauptmikrofon.de/theile/1977-1_Lateral-phantom-sources_JAES-1976.pdf
