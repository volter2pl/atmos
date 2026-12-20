# Badanie: jak słychać poza idealnym miejscem

Przegląd źródeł z grudnia 2026, na którym opiera się ocena miejsc w Atmos Planerze. Obowiązujące wzory i progi opisuje [akustyka.md](akustyka.md); ten dokument wyjaśnia, skąd się wzięły i czego nie wiemy.

„Poprzedni model” to ocena procentowa używana do grudnia 2026: 40% obraz przedni, 25% poziomy, 20% kąty Dolby, 15% otoczenie i sufit.

**Oznaczenia.** [P] przeczytany pełny tekst albo cały potrzebny rozdział. [S] znane tylko streszczenie lub opis w innej pracy.

## 1. Wnioski

1. **Rzetelnego procentu zanurzenia nie da się podać.** Nie znaleźliśmy testu odsłuchowego, który wiązałby przesunięcie z oceną w układzie 5.1.2 lub 5.1.4 przy filmie. Dlatego program pokazuje cztery opisowe poziomy.
2. **Poprzednie procenty były za surowe.** W dwóch badaniach 5.0 przesunięcie o 1–1,3 m obniżało ocenę o ok. 15–30 punktów na 100. Poprzedni model dawał w tych samych punktach 7% i 14%.
3. **Jest publiczna podstawa dla progów.** CEDIA/CTA-RP22 podaje dopuszczalne różnice głośności między głośnikami *dla każdego miejsca*. Liczy się je z samej geometrii.

## 2. Co mówią źródła

### Co słyszy osoba obok

| Składnik | Co się dzieje poza środkiem | Źródło |
|---|---|---|
| Dialogi z C | Zostają przy ekranie, bo gra je prawdziwy głośnik. Mogą być cichsze względem bliskiego surroundu. | geometria |
| Dźwięki pozorne L–C, C–R | Przy różnicy od 1 ms do progu echa słychać je z głośnika, który gra pierwszy. Próg echa to 2 ms dla trzasków i 40 ms dla mowy. Dźwięk nie znika. | [De Sena 2020][desena] [P] |
| Otoczenie | Bliższy surround zaczyna dominować, a wrażenie otoczenia słabnie. | [RP22][rp22] 4.1.4 [P], [Peters 2013][peters] [P] |
| Sufit | Zmienia się wolniej, bo wysokość wyrównuje odległości. Powyżej 30° elewacji zwykłe głośniki dają równiejsze pokrycie niż na wysokości uszu. | [Riedel 2023][riedel] [P] (model sprawdzony pomiarem) |
| Bas | Zależy od rezonansów pokoju, nie od kątów. Różnice między miejscami sięgają 20–25 dB. | [RP22][rp22] rozdz. 7 [P] |

### Co mózg kompensuje

| Zjawisko | Pomaga | Granica |
|---|---|---|
| Przyciąganie przez obraz | Głos „przykleja się” do twarzy na ekranie. Dla mowy akceptowane jest ok. 10–11° u osób wprawnych i 18–20° u zwykłych widzów. | [Stenzel i in., tab. 1][stenzel] [P]; w tym Komiyama 1989: 11° i 20° [S]. W nowszym teście średnio 10° ([Berghi 2020][berghi] [P]). Nie działa dla dźwięków spoza ekranu. |
| Precedence effect | Scala dźwięk z odbiciami. Powtarzanie podnosi próg echa z 5–10 ms do 15–30 ms lub więcej. | [Brown 2015][brown] [P, fragmenty]. To samo zjawisko ściąga dźwięki pozorne do bliższego głośnika, więc nie tylko pomaga. |
| Adaptacja do pokoju | Przyzwyczajamy się do barwy pomieszczenia. | „Jest granica” tej adaptacji ([Toole][toole06] [P, fragmenty]). Wyniki badań są niejednoznaczne [S]. Nie znaleźliśmy dowodu, że usuwa nierówną głośność głośników. |
| Rozmycie lokalizacji | Małych błędów kierunku nie słychać. | 10° w poziomie i 20° dla sufitu; używane w obszarze najdokładniejszego obrazu. |
| Otoczenie (LEV) | Nie wymaga dokładnej lokalizacji. | Wrażliwe na nierówność lewo–prawo: już ok. 1 dB różnicy między uszami je osłabia ([Riedel 2023][riedel] [P], próg z pracy z 2022 [S]). |

Wniosek dla modelu: pozorny dźwięk w połowie drogi między L i C może się przesunąć najwyżej o ok. 13°, czyli o połowę kąta L–C. U zwykłego widza obraz zwykle to ukryje. Dlatego „0% obrazu przedniego” w poprzednim modelu było mylące.

### Zmierzone zależności

| Badanie | Układ i przesunięcie | Wynik | Poprzedni model |
|---|---|---|---|
| [Peters 2013][peters] [P] | 5.0, promień 4,2 m; 1,3 m w bok | średnio 82/100 (61–90) | 14% |
| to samo | 2,6 m w bok | średnio 56/100 (46–63) | 0% |
| to samo | 2,6 m do tyłu | średnio 57/100 (33–70) | 33% |
| [Conetta 2014][conetta] [P] | 5.0, promień 2 m; 1 m w bok | do 30% niżej | 7% |

Średnie dla Petersa to nasze obliczenie z sześciu warunków (2 utwory × 3 techniki nagrania). W pracy środek miał 93–98.

**Ograniczenia:**

- Głównie muzyka, bez obrazu i bez sufitu.
- Peters: 10 wyszkolonych słuchaczy, odsłuch nagrań przez słuchawki, sala 140 m². Odchylenia w pojedynczych punktach do 26 pkt.
- Technika nagrania wpływała na ocenę bardziej niż miejsce, a treści filmu nie znamy.
- Z tych kilku punktów nie wolno wyprowadzać krzywej procentowej dla salonu z Atmos.

Dodatkowo według Rumseya (cyt. u Petersa [S]) barwa odpowiada za ok. 70% oceny, a przestrzeń za ok. 30%. Niewprawni słuchacze bardziej cenili otoczenie niż dokładny przód. Wagi poprzedniego modelu (przód 0,40, otoczenie 0,15) szły w przeciwną stronę.

### Kina i duże sale

| Rozwiązanie | W salonie 5.1.2 / 5.1.4 |
|---|---|
| Prawdziwy głośnik centralny | Tak, już jest. |
| Surroundy daleko od widzów | Tak. To najskuteczniejsza rzecz, jaką może podpowiedzieć program. |
| Głośniki skierowane na główne miejsce ([RP22][rp22] 5.9.1) | Tak. |
| Wiele głośników bocznych, ten sam sygnał z kilku (arraying) | Nie w 5.1.x, potrzeba więcej kanałów. |
| Kilka subwooferów | Częściowo. Drugi subwoofer to realna rozbudowa. |

Wielkość sali też pomaga: ten sam metr w bok zmienia proporcje odległości mniej przy 10 m niż przy 2 m. To wynika z geometrii.

### Zalecenia i progi

**RP22** [P] jest bezpłatny, v1.2. Progi dla miejsca, poziomy wyrównane w głównym punkcie, liczone bez odbić:

| Parametr | Poziom 1 | Poziom 2 | Poziom 3 | Poziom 4 |
|---|---|---|---|---|
| P4: różnica głośności L, C, R | 6 dB | 5 dB | 4 dB | 2 dB |
| P6: różnica surroundów | 10 dB | 6 dB | 4 dB | 2 dB |
| P10: różnica sufitowych | 12 dB | 8 dB | 5 dB | 2 dB |
| P5: kąt między surroundami | – | 80° | 60° | 50° |
| P1: odległość miejsca od ściany | 0,5 m | 0,8 m | 1,2 m | 1,5 m |

RP22 zaznacza też, że 5.1.2 daje poprawny obraz przestrzenny tylko w jednym miejscu. Układ 5.1.x ma ok. 130° między surroundami, więc nie spełnia P5 na poziomie 2 nawet w środku. **Dobra ocena w programie nie oznacza więc zgodności z RP22.** Bierzemy same progi.

- **ITU-R BS.1116-3** [P]: obszar odsłuchu stereo do 0,7 m od środka. Dla 5.1 wskazuje „najgorsze miejsca” do testów, bez progu jakości.
- **ITU-R BS.775-4** [P]: więcej głośników bocznych może powiększyć obszar i otoczenie. Bez liczb.
- **EBU Tech 3276** [P]: promień zwykle do 0,8 m.
- **Dolby, instalacja domowa** [P]: sufitowe wyśrodkowane nad obszarem odsłuchu. Nie znaleźliśmy progów dla miejsc bocznych.
- **RP23**: dotyczy obrazu, nie dźwięku. Publikacji nie potwierdziliśmy, nieprzeczytany.

### Łączenie ocen osób

Nie znaleźliśmy badania, które uzasadniałoby średnią lub wagi. RP22 ocenia każde miejsce osobno. Poziom całego pokoju to ten, który spełnia miejsce główne **i co najmniej jedno sąsiednie**. Program pokazuje listę osób od najsłabszego miejsca, bez średniej, bo ona ukrywa, że komuś jest źle.

### Kalibracja z wielu pozycji

- **Daje:** korekcję brzmienia dla całej kanapy zamiast jednego punktu.
- **Nie daje:** wyrównania czasu i głośności dla wszystkich. Dirac wyrównuje je według pierwszego pomiaru ([instrukcja][dirac] [P, fragmenty]). Audyssey też zaczyna od głównego miejsca, a kolejne punkty każe mierzyć do 60 cm od niego ([Marantz][marantz] [P]).
- **Nie naprawi** różnic basu między miejscami, odbić ani pogłosu ([Toole 2015][toole15] [P, fragmenty]). Różnice basu zmniejsza kilka subwooferów (Welti i Devantier 2006 [S]).

Założenie programu, że kalibracja działa tylko w głównym punkcie, jest więc słuszne.

## 3. Podobne programy

Stan z grudnia 2026.

| Program | Wiele miejsc | Co liczy i skąd progi | Co jest w nich dobre |
|---|---|---|---|
| [OpenHomeAV][oha] (uruchomiony) | Tak. Pokazuje miejsce główne i najgorsze. | Kąty Dolby, RP22, głośność, pogłos. Model basu bez progu. | Układ „werdykt, powód, następny krok”, np. „przesuń lewy przedni o 79 cm”. Uczciwe „no target”. |
| [XSCACE][xs] (projekt przykładowy) | Tak, 7 miejsc w przykładzie. | Lista RP22, np. „Surrounds at every seat: 3,4 dB spread”. Mapa głośności w dB. | Rozrzut surroundów dla miejsc. Wprost mówi, gdy lepszego ustawienia nie ma. |
| [Reference AV][ref] (strona i wynik domyślny) | Tak, 1–5 miejsc w rzędzie. | Tylko okna kątów Dolby. | Przyznaje, że szeroka kanapa nie zmieści się w oknie 22–30°, i podaje kąt skrajnego miejsca. |
| [Home Cinema Advisor][hca] (uruchomiony) | Kanapy tak, oceny dźwięku dla kilku osób nie znaleźliśmy. | Kąty Dolby i Auro-3D, pogłos, rezonanse. | Jawny opis założeń przy wyniku. |
| [Dolby DARDT 6.9][dardt] | Nie sprawdzone. | Arkusz Excel dla studiów. Przeczytana tylko strona, plik niepobrany. | – |

Żaden sprawdzony program nie pokazał procentu zanurzenia.

## 4. Z czego wynika model

Progi i założenia są w [akustyka.md](akustyka.md#2-jakość-w-punkcie-akustyka). Najważniejsze wybory:

- **Osobne części zamiast jednej sumy.** Przód, otoczenie, sufit i dialogi psują się z różnych powodów, a wagi do ich łączenia nie mają źródła.
- **Dialogi osobno.** Gra je prawdziwy głośnik, więc poza środkiem nie znikają.
- **Dźwięki pozorne tylko jako uwaga.** Przesuwają się najwyżej o ok. 13°, co obraz zwykle ukrywa.
- **Progi RP22 dla różnic głośności**, bo są publiczne i określone dla pojedynczego miejsca.

**Zgodność z pomiarami:** w bok kolejność się zgadza (Peters: 5,1 dB przy ocenie 82, 10,6 dB przy 56). Dla przesunięć w przód i w tył różnica surroundów wynosi 0 dB, choć oceny spadły do 57–74. Tam działa tylko reguła stron, i to nie w każdym punkcie. To za mało danych, żeby mówić o walidacji.

## 5. Scenariusze kontrolne

Sufit 2,6 m, uszy 1,2 m, amplituner skalibrowany. Te przypadki sprawdzają testy w `src/acoustics/seats.test.ts`.

Dialogi są wszędzie przy ekranie (C stoi przy telewizorze). Liczby to różnice głośności ekran / otoczenie / sufit.

| Scenariusz | Osoba | Poprzednio 5.1.2 / 5.1.4 | dB 5.1.2 | dB 5.1.4 | Teraz (oba układy) |
|---|---|---|---|---|---|
| 1–3 | środek | 100% / 100% | 0 / 0 / 0 | 0 / 0 / 0 | bardzo dobrze |
| 1. Domyślny, 3 m | ±0,6 m | 36% / 39% | 1,5 / 3,2 / 3,5 | 1,5 / 3,2 / 2,3 | **bardzo dobrze** |
| 2. Surroundy 1 m | ±0,6 m | 13% / 15% | 1,5 / 9,5 / 3,5 | 1,5 / 9,5 / 2,3 | **słabiej**: bliski surround |
| 3. TV 4 m | ±0,6 m | 41% / 46% | 1,1 / 2,4 / 3,5 | 1,1 / 2,4 / 2,6 | **bardzo dobrze** |
| 4. Fotel 1,5 m w bok, 0,5 m bliżej | fotel | 11% / 13% | 4,2 / 6,6 / 6,8 | 4,2 / 6,6 / 6,8 | **słabiej**: bliski prawy surround; fotel stoi też poza linią głośników sufitowych, więc wszystkie słychać z lewej (sufit „dobrze” spada do „słabiej”) |

**Odległość surroundów:** przy TV 3 m osoby ±0,6 m mieszczą się w 6 dB, gdy surroundy stoją co najmniej 1,6 m od głównego miejsca, a w 4 dB od 2,4 m.

**Słaby punkt:** „bardzo dobrze” przy 0,6 m może być zbyt łagodne; nie mamy badania, które by to rozstrzygnęło dla 5.1.2 lub 5.1.4. Dlatego od 0,7 ms różnicy czasu program dopisuje uwagę o dźwiękach z przodu.

## 6. Czego nie da się uczciwie policzyć

- procentu zanurzenia i wrażenia konkretnej osoby,
- basu na poszczególnych miejscach (potrzebne wymiary pokoju i pomiar),
- wpływu odbić, mebli, kierunkowości głośników i głowy sąsiada,
- wpływu konkretnego filmu i jego miksu,
- tego, jak skutecznie obraz ukryje przesunięcie u danej osoby.

Liczenie samego dźwięku bezpośredniego zwykle zawyża różnice głośności, bo pogłos je wyrównuje.

## Źródła

[rp22]: https://cedia.org/site/assets/files/6057/cedia-cta_rp22_v1_2_sept_2023.pdf
[peters]: https://nilspeters.info/papers/2013-canacoust.pdf
[conetta]: https://personalpages.surrey.ac.uk/p.jackson/pub/jaes14/ConettaEtAl_JAES14a_Preprint.pdf
[riedel]: https://pub.dega-akustik.de/DAGA_2023/data/articles/000289.pdf
[stenzel]: https://pmc.ncbi.nlm.nih.gov/articles/PMC6538976/
[berghi]: https://personalpages.surrey.ac.uk/p.jackson/pub/ieeevr20/BSVHJ_IEEEVRW20_preprint.pdf
[brown]: https://pmc.ncbi.nlm.nih.gov/articles/PMC4310855/
[desena]: https://arxiv.org/pdf/1907.11425
[toole06]: https://acousticstoday.org/wp-content/uploads/2019/09/MUSIC-ROOMS-AND-LISTENERS-SCIENCE-IN-THE-CREATION-AND-DELIVERY-OF-AUDIO-ART-Floyd-E.-Toole.pdf
[toole15]: https://www.linkwitzlab.com/Toole-Room%20calibration.pdf
[dirac]: https://www.awe-europe.com/files//af38822b-a853-4081-87dd-3067092d0829/DiracLiveUserManual-1.pdf
[marantz]: https://manuals.marantz.com/CINEMA50/NA/EN/GFNFSYhguxmdhl.php
[oha]: https://openhomeav.com/designer/
[xs]: https://configurator.xscace.com/planner.html
[ref]: https://www.ref-av.com/speaker-placement-calculator/
[hca]: https://homecinemaadvisor.com/designer/
[dardt]: https://professionalsupport.dolby.com/s/article/The-Dolby-Atmos-Room-Design-Tool

- CEDIA/CTA-RP22 v1.2: [PDF][rp22]
- ITU-R [BS.1116-3](https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1116-3-201502-I!!PDF-E.pdf), [BS.775-4](https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.775-4-202212-I!!PDF-E.pdf)
- [EBU Tech 3276](https://tech.ebu.ch/docs/tech/tech3276.pdf), [Dolby, instalacja domowa](https://displaydaily.com/wp-content/uploads/2014/10/dolby-atmos-home-theater-installation-guidelines.pdf)
- Peters, Braasch, McAdams 2013: [PDF][peters]; Conetta i in. 2014: [PDF][conetta]; Riedel i in. 2023: [PDF][riedel]
- Stenzel i in.: [PMC][stenzel]; Berghi i in. 2020: [PDF][berghi]; Brown i in. 2015: [PMC][brown]; De Sena i in. 2020: [PDF][desena]
- Toole: [przegląd][toole06], [kalibracja 2015][toole15]
- Tylko streszczenia lub opisy: Komiyama 1989, Riedel i Zotter 2022, Welti i Devantier 2006, Rumsey i in.
