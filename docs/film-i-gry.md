# Jak oceniamy „Film i gry”

Ten opis jest dla osób, które chcą sprawdzić, czy programowi można ufać. Mówi, co liczymy, skąd są progi, co jest naszym założeniem i gdzie wynik może się mylić. Pełne wzory i lista źródeł: [akustyka.md](akustyka.md). Przegląd badań: [badanie-miejsca-odsluchu.md](badanie-miejsca-odsluchu.md).

## W skrócie

- Program odpowiada na pytanie: **czy na tym miejscu wszystkie głośniki wybranego systemu słychać w dobrych proporcjach, a dialogi przy ekranie?**
- Liczy to z geometrii: odległości i kierunków. Nie zna Twoich głośników, mebli ani akustyki pokoju.
- Progi głośności pochodzą z publicznego standardu CEDIA/CTA-RP22. Nazwy poziomów i sposób łączenia ocen to nasze założenia.
- Dobrze nadaje się do porównywania ustawień i miejsc w tym samym pokoju. Nie zastępuje pomiaru mikrofonem ani odsłuchu.

## Co liczymy krok po kroku

1. **Odległość** od miejsca do każdego głośnika, w trzech wymiarach. Subwoofera nie oceniamy.
2. **Głośność.** Dwa razy dalej to o 6 dB ciszej.
3. **Kalibracja.** Zakładamy, że amplituner wyrównał głośność i czas w głównym miejscu. Poza nim różnice wracają. Opcję można wyłączyć.
4. **Cztery części dźwięku**, każda oceniana osobno:

| Część | Co sprawdzamy | Bardzo dobrze | Dobrze | Słabiej |
|---|---|---|---|---|
| Dialogi przy ekranie | kąt między głosem z centralnego a środkiem telewizora | do 11° | do 20° | więcej |
| Dźwięk z przodu | różnica głośności L, C, R | do 4 dB | do 5 dB | do 6 dB |
| Otoczenie | różnica głośności surroundów | do 4 dB | do 6 dB | do 10 dB |
| Sufit | różnica głośności głośników sufitowych | do 5 dB | do 8 dB | do 12 dB |

5. **Strony.** Otoczenie traci jeden poziom, gdy lewy i prawy surround słychać z tej samej strony albo któryś słychać z przodu. Surround boczny jest „z przodu”, gdy stoi ponad 0,5 m przed miejscem: tyle dopuszcza strefa surroundów w RP22. Surround tylny jest „z przodu”, gdy widać go pod kątem mniejszym niż 80°. Sufit traci poziom, gdy głośniki słychać tylko z jednej strony.
6. **Ocena miejsca to najsłabsza część.** Nie liczymy średniej, bo ukryłaby problem. Powyżej ostatniego progu głośności jest „Dominuje bliski głośnik”.

Głośniki Dolby Atmos Enabled mają dodatkową część, „Odbicie od sufitu” ([opis](akustyka.md#3-głośniki-dolby-atmos-enabled-odbicie-od-sufitu)). W układzie 2.1 nie ma głośnika centralnego, więc [głos powstaje między L i R](akustyka.md#4-system-21-bez-głośnika-centralnego).

## Przykład do sprawdzenia kalkulatorem

Układ 5.1.4 w ustawieniu zalecanym: głośniki na wysokości uszu 3 m od głównego miejsca, sufit 1,4 m nad uszami, telewizor na wprost, amplituner skalibrowany. Osoba siedzi 60 cm w prawo.

| Para | Odległość lewego / prawego | Różnica głośności | Ocena |
|---|---|---|---|
| L / R | 3,307 / 2,790 m | 20·log10(3,307 / 2,790) = 1,5 dB | bardzo dobrze |
| Ls / Rs | 3,553 / 2,469 m | 20·log10(3,553 / 2,469) = 3,2 dB | bardzo dobrze |
| sufitowe | 2,755 / 2,105 m | 20·log10(2,755 / 2,105) = 2,3 dB | bardzo dobrze |

Centralny stoi przy telewizorze, więc odchylenie dialogów to 0°. Wynik: **bardzo dobrze**. Dalej w bok decydują surroundy, bo to one są wtedy najbliżej:

| W bok | Surroundy | Ocena miejsca |
|---|---|---|
| 0,6 m | 3,2 dB | bardzo dobrze |
| 0,9 m | 4,8 dB | dobrze |
| 1,2 m | 6,4 dB | słabiej |
| 1,8 m | 9,5 dB | słabiej |

Te liczby sprawdza test `src/acoustics/film.test.ts`.

## Dlaczego film wybacza więcej niż stereo

Na tym samym ustawieniu film ma „bardzo dobrze” do ok. 75 cm od osi, a w stereo wokal przechodzi do bliższego głośnika już po ok. 30 cm. Są trzy powody:

1. **Dialogi gra prawdziwy głośnik centralny.** W stereo wokal powstaje między L i R i ucieka do bliższego.
2. **Obraz przyciąga głos.** Niewielką niezgodność kierunku z ekranem mózg zwykle ukrywa. Bez obrazu tej pomocy nie ma.
3. **Oceniamy co innego.** W filmie pytamy o proporcje i dialogi, w stereo o położenie wokalu.

Trzeci powód to też ograniczenie. W filmie dźwięki umieszczone *między* głośnikami także przesuwają się do bliższego, w tym muzyka. Dla L–C i C–R to najwyżej ok. 13°, więc nie obniżamy za to oceny, tylko o tym piszemy od 0,7 ms różnicy czasu. Gdzie takie dźwięki słychać dokładnie, pokazuje niebieska linia „Najdokładniejszy obraz dźwięku”. Ocen filmu i stereo nie należy więc porównywać wprost.

## Skąd są progi

| Element | Skąd | Pewność |
|---|---|---|
| Kąty ustawienia głośników | karty Dolby | źródło producenta |
| Progi głośności | CEDIA/CTA-RP22, parametry 4, 6 i 10 | standard branżowy |
| Progi dialogów 11° i 20° | Komiyama 1989, znamy tylko z innej pracy | badanie, cytowane pośrednio |
| Głośność a odległość | prawo fizyki dla małego źródła bez odbić | pewne, ale w pokoju różnice są zwykle mniejsze |
| Nazwy poziomów, reguła najsłabszej części, kara za strony, brak poziomu niższego niż „słabiej” dla dialogów | nasze założenia | do dyskusji |

**„Bardzo dobrze” nie oznacza zgodności z RP22.** Standard ma 21 parametrów, a my używamy trzech.

## Porównanie z testami odsłuchowymi

Znaleźliśmy dwa badania z ocenami słuchaczy poza środkiem. Oba dotyczą układu 5.0, głównie muzyki, bez obrazu i bez sufitu:

| Badanie | Miejsce | Słuchacze | Nasz model |
|---|---|---|---|
| Peters i in. 2013, promień 4,2 m | 1,3 m w bok | 82 / 100 | dobrze |
| | 2,6 m w bok | 56 / 100 | dominuje bliski głośnik |
| | 2,6 m do tyłu | 57 / 100 | dobrze |
| Conetta i in. 2014, promień 2 m | 1 m w bok | najwyżej 30% niżej | słabiej |

- **W bok** kolejność się zgadza. Przy 2,6 m u Petersa model jest surowszy od słuchaczy.
- **W przód i w tył** model bywa zbyt łagodny: oba surroundy są wtedy tak samo głośne, więc różnicy nie widzi.
- To za mało danych, żeby mówić o potwierdzeniu modelu. Testu 5.1.2 lub 5.1.4 z filmem nie znaleźliśmy, dlatego nie podajemy procentów.

## Czego program nie wie

- **Bas** może różnić się między miejscami o ponad 20 dB. Nie liczymy go wcale.
- **Odbicia, pogłos i meble.** Pogłos zwykle zmniejsza różnice głośności, a mebel między Tobą a głośnikiem może go przytłumić.
- **Twoje głośniki.** Zakładamy, że grają tak samo we wszystkie strony. Prawdziwe grają ciszej z boku osi.
- **Treść.** Film z cichymi surroundami zniesie więcej niż koncert.

## Jak sprawdzić to u siebie

1. Najedź na mapę: dymek pokaże decybele i stopnie każdej części. Porównaj je z tabelą wyżej.
2. Odległości z tabeli „Ustawienia amplitunera” porównaj z taśmą mierniczą.
3. Włącz w amplitunerze ton testowy i zmierz głośność surroundów na ocenianym miejscu, np. aplikacją w telefonie. Różnica powinna być podobna do obliczonej albo trochę mniejsza.
4. Usiądź tam i włącz scenę z dialogiem i otoczeniem. Jeśli słyszysz coś innego, niż mówi program, ufaj uszom i pomiarowi.
