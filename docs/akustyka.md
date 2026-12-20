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
- Subwoofer nie ma kątów i nie wchodzi do mapy.

## 2. Jakość w punkcie (akustyka)

Dla każdego punktu na wysokości uszu liczymy dźwięk bezpośredni z każdego głośnika:

- czas `t = d / 343 m/s`,
- poziom `L = −20·log10(d)` (6 dB na podwojenie odległości),
- kierunek względem osi patrzenia na głośnik centralny.

Przy włączonej opcji „Amplituner skalibrowany” czasy i poziomy są wyrównane w punkcie odsłuchu, jak zaleca Dolby. Poza tym punktem różnice wracają i to one ograniczają obszar.

### Granica obszaru poprawnego odsłuchu

Wszystkie warunki naraz:

| Warunek | Próg | Podstawa |
|---|---|---|
| Różnica czasu L–C i C–R | < 1 ms | powyżej ok. 1 ms dźwięk lokalizuje się w głośniku, który słychać pierwszy ([De Sena i in. 2020][taslp]) |
| Odchyłka poziomu od średniej | ≤ 3 dB | kryterium 3 dB Bauera, przytoczone w [Merchel i Groth 2009][merchel]; u Bauera dotyczy dwóch głośników, tu stosujemy je do całego układu |
| Wyjście poza kąty Dolby | ≤ 10° poziomo, ≤ 20° sufit | rozmycie lokalizacji według Blauerta, za artykułem przeglądowym w IEEE Signal Processing Magazine (maj 2017) |

Kontrola: dla odległości 2–4 m obszar ma 0,7–1,4 m szerokości, czyli promień do 0,7 m. [EBU Tech 3276][ebu] podaje promień obszaru odsłuchu zwykle nie większy niż 0,8 m.

### Mapa cieplna

`ocena = 0,40·obraz przedni + 0,25·poziomy + 0,20·kąty + 0,15·otoczenie i sufit`

- **Obraz przedni:** `1 − |Δt / 1 ms + ΔL / 15 dB|` dla gorszej z par L–C i C–R. 1 ms albo 15 dB przesuwa źródło całkiem do jednego głośnika (krzywe Williamsa, [De Sena i in. 2020][taslp]). Sumowanie liniowe jest uproszczeniem.
- **Poziomy:** 100% przy 0 dB odchyłki, 0% przy 6 dB.
- **Kąty:** 100% w zakresie Dolby, 0% przy dwukrotności rozmycia lokalizacji.
- **Otoczenie i sufit:** `1 − |Δt| / 2 ms`, średnio po parach; 2 ms to dolna granica progu echa.

**Wagi i kształt funkcji są założeniem projektowym, nie normą.** Mapa służy do porównywania ustawień.

## 3. Czego model nie obejmuje

Odbić, pogłosu, rezonansów pomieszczenia, kierunkowości konkretnych głośników, przeszkód.

Ściany zaznaczone przez użytkownika nie zmieniają oceny dźwięku. Służą do:

- ostrzeżenia, gdy ściana przecina linię słuchacz–głośnik,
- przycięcia mapy do miejsc widocznych z punktu odsłuchu,
- pomiaru odległości prostopadłej do ścian,
- dosunięcia głośników do pokoju z zachowaniem kątów Dolby (środek głośnika 15 cm od ściany – założenie projektowe),
- wskazówki EBU Tech 3276: głośniki ≥ 1 m od ścian, słuchacz ≥ 1,5 m od ściany bocznej i tylnej. To zalecenie dla studiów.

Pogłos zmniejsza różnice poziomów między miejscami, więc kryterium poziomu jest raczej ostrożne.

## Źródła

- [Dolby: karty układów głośników](https://www.dolby.com/about/support/guide/dolby-atmos-speaker-setup)
- [Dolby Atmos Home Theater Installation Guidelines][dolby]
- [EBU Tech 3276, Listening conditions][ebu]
- [De Sena i in., IEEE/ACM TASLP vol. 28, 2020][taslp]
- [Merchel, Groth, AES 126th Convention, 2009][merchel]

[dolby]: https://displaydaily.com/wp-content/uploads/2014/10/dolby-atmos-home-theater-installation-guidelines.pdf
[ebu]: https://tech.ebu.ch/docs/tech/tech3276.pdf
[taslp]: https://arxiv.org/pdf/1907.11425
[merchel]: https://tu-dresden.de/ing/elektrotechnik/ias/aha/ressourcen/dateien/professur/publikationen/Merchel2009g_-_Analysis_and_Implementation_of_a_Stereophonic_Play_Back_System_for_Adjusting_the_-Sweet_Spot201d_to_the_Listeners_Position.pdf
