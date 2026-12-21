# Atmos Planer

**Sprawdź, gdzie postawić głośniki Dolby Atmos, zanim zaczniesz wiercić w suficie.**

Wczytaj plan salonu, wskaż telewizor i kanapę, a program rozstawi głośniki zgodnie z kątami Dolby i pokaże, na których miejscach będzie dobrze słychać.

### [▶ Otwórz planer z MCP](https://atmos.volter.net/)

[Wydanie na GitHub Pages](https://volter2pl.github.io/atmos/) jest publikowane osobno z `main`; może nie zawierać funkcji z brancha MCP.

Działa w przeglądarce, bez konta i bez instalacji. Obraz Twojego planu nie opuszcza komputera.

![Plan salonu z układem 5.1.4, mapą odsłuchu i ocenami miejsc trzech domowników](docs/screenshot.png)

## Co potrafi

- **Pracuje na Twoim planie.** Wczytujesz PDF od architekta albo zwykły obraz i skalujesz go jednym znanym wymiarem. Nie masz rzutu? Narysuj ściany na pustym arkuszu i wpisz ich długości z klawiatury.
- **Ocenia film i muzykę osobno.** W trybie „Muzyka stereo” grają tylko L, R i subwoofer, a zamiast dialogów przy ekranie liczy się scena między głośnikami.
- **Pilnuje kątów Dolby.** Głośnika nie da się wysunąć poza zalecany zakres, a podczas przeciągania widać dozwolony obszar.
- **Pokazuje, gdzie usiąść.** Mapa z czterema poziomami zmienia się na żywo, gdy przesuwasz głośniki, obracasz układ lub go przestawiasz.
- **Sprawdza miejsca całej rodziny.** Dodaj domowników na planie, a program powie, jak słyszy każdy z nich, dlaczego i co poprawić.
- **Zna Twoje ściany.** Zaznacz je na planie, a program dosunie głośniki do pokoju, ostrzeże, gdy któryś wypadnie za ścianą, i przytnie mapę.
- **Daje wymiary do montażu.** Długość widać na każdej ścianie, a odległości od ścian przy każdym głośniku i telewizorze. Miarką zmierzysz resztę.
- **Podpowiada ustawienia amplitunera.** Dostajesz startowe opóźnienia i poziomy dla każdego głośnika.
- **Zapisuje projekt do pliku.** Wyeksportujesz plan razem z układem i otworzysz go na innym komputerze albo wyślesz komuś do sprawdzenia.
- **Planuje z AI.** Podłącz ChatGPT albo agenta w terminalu, a sprawdzi za Ciebie wiele ustawień, pokaże rzut w czacie i odda gotowy projekt.
- **Działa offline.** Możesz zainstalować ją jak zwykłą aplikację, a projekt zapisuje się sam.

Obsługiwane układy: **2.1**, **5.1.2** i **5.1.4** z głośnikami sufitowymi oraz **5.1.4 z głośnikami Dolby Atmos Enabled**, które odbijają dźwięk od sufitu, i **5.1.4 hybrydowy**: dwa głośniki w suficie z przodu i dwa odbijające na surroundach, a także **7.1.2** z surroundami z boków i z tyłu. Dla głośników odbijających program liczy odbicie: pokazuje punkt na suficie, który musi odbijać dźwięk, i odległość do wpisania w amplitunerze. Ocenia też, czy na danym miejscu dźwięk z góry nie przegrywa z dźwiękiem prosto z głośnika. Ocena miejsca mówi, jak dobrze gra wybrany system. Osobna skala pokazuje, co daje sam system: przód, wokół i górę. Aplikacja jest po polsku i najwygodniej działa na komputerze.

Opisy systemów i schematy rozmieszczenia głośników znajdziesz w [oficjalnych przewodnikach Dolby](https://www.dolby.com/about/support/guide/speaker-setup-guides/).

## Jak zacząć

1. Wczytaj rzut (albo wyeksportowany projekt). Bez rzutu kliknij „Zacznij bez rzutu” i przejdź od razu do punktu 3.
2. Zaznacz na rzucie znany wymiar i wpisz jego długość.
3. Narysuj ściany i podaj wysokość pokoju. Ścianę kończysz kliknięciem albo wskazujesz myszą kierunek, wpisujesz długość w centymetrach i naciskasz Enter. Gotową ścianę możesz przeciągnąć, a zamknięty pokój pokazuje swoją powierzchnię. Możesz też dodać meble i ustawić ich wymiary.
4. Kliknij środek telewizora, a potem miejsce, z którego oglądasz: tam, gdzie masz głowę (przy opartej o oparcie – bliżej oparcia niż środka siedziska). Oba możesz potem przeciągnąć.
5. Wybierz układ i dopasuj głośniki do swojego pokoju. Jeśli słuchasz też płyt, przełącz „Czego słuchasz” na „Muzyka stereo” i sprawdź to samo ustawienie.
6. Dodaj osoby, które oglądają z Tobą, i przeciągnij je na ich miejsca.

## Skąd biorą się wyniki

Kąty pochodzą z oficjalnych kart Dolby. Oceny miejsc uwzględniają poziom i kierunek dźwięku z każdego głośnika, a progi różnic głośności pochodzą ze standardu CEDIA/CTA-RP22. Zamiast procentów pokazujemy opisowe poziomy, bo badania nie pozwalają uczciwie policzyć „procentu zanurzenia”. **Chcesz sprawdzić, czy liczymy rzetelnie?** Zacznij od [Jak oceniamy „Film i gry”](docs/film-i-gry.md): przykład do policzenia kalkulatorem, pochodzenie progów, porównanie z testami odsłuchowymi i ograniczenia. Wzory, źródła i przyjęte założenia opisuje [docs/akustyka.md](docs/akustyka.md). Przegląd badań, na których opierają się oceny miejsc, jest w [docs/badanie-miejsca-odsluchu.md](docs/badanie-miejsca-odsluchu.md).

Model nie uwzględnia odbić (poza odbiciem od sufitu dla głośników Atmos Enabled), mebli ani rezonansów basu. Pomaga wybrać ustawienie, ale nie zastępuje kalibracji mikrofonem.

## Planowanie z ChatGPT i agentami AI

Kliknij ikonę „Zaplanuj z AI” na górnym pasku. ChatGPT łączy się z planerem przez serwer MCP: wysyłasz projekt (bez obrazu rzutu), wklejasz do czatu gotową wiadomość z kodem i dostajesz oceny, rysunek oraz link z wynikiem. Agenci w terminalu, np. Claude Code i Codex, używają tego samego serwera lokalnie, jako jednego pliku. Uruchomienie własnego serwera (`docker compose up -d`), narzędzia i prywatność: [docs/mcp.md](docs/mcp.md).

### Polecenia bez MCP

Aplikację można obsługiwać poleceniami zamiast myszą. W konsoli przeglądarki jest obiekt `atmos`, a przy starcie wypisuje się jego opis (`atmos.help()`). Agent czyta tam pokój w metrach, wybiera i przesuwa głośniki, ocenia miejsca i zapisuje projekt. To samo działa bez przeglądarki na wyeksportowanym pliku:

```sh
npm run -s atmos -- projekt.atmos.json -e "atmos.compare()"
```

Wystarczy wyeksportować projekt i dać go agentowi z poleceniem, np. „dobierz mi głośniki 5.1.4 albo zaproponuj najlepszy układ”. Więcej: [docs/agent-api.md](docs/agent-api.md).

## Dla programistów

Potrzebujesz Node.js 22.

```sh
npm install
npm run dev      # http://localhost:5173/atmos/
npm test         # testy geometrii, modelu, miarek i kontraktu API agentów
npm run build    # wersja produkcyjna w dist/
npm run build:mcp  # serwery MCP, każdy w jednym pliku
```

Stos: React, TypeScript, Vite, Mantine i Konva.

- `src/acoustics/layouts.ts` – definicje układów; nowy układ to nowy wpis w tym pliku
- `src/acoustics/geometry.ts` – pozycje, blokada kątów i symetria
- `src/acoustics/model.ts` – ocena jakości odsłuchu
- `src/acoustics/reflection.ts` – odbicie od sufitu dla głośników Dolby Atmos Enabled
- `src/acoustics/seats.ts` – miejsca osób: opis oceny i podpowiedzi
- `src/furniture.ts` – meble: odstępy od ścian, dosuwanie i zmiana wymiarów
- `src/blankPlan.ts` – pusty arkusz dla projektów bez rzutu
- `src/projectFile.ts` – eksport i import projektu (`.atmos.json`)
- `src/components/` – interfejs
- `src/drawing.ts` – rzut z głośnikami jako SVG
- `src/mcp/`, `src/share.ts` – serwer MCP i wymiana projektów z nim; opis w [docs/mcp.md](docs/mcp.md)
- `src/agent/` – API dla agentów AI; zasady w [docs/agent-api.md](docs/agent-api.md)

Push do `main` uruchamia testy i publikuje aplikację na GitHub Pages. W nowym repozytorium ustaw raz **Settings → Pages → Source: GitHub Actions**.

---

Projekt niezależny, niepowiązany z Dolby Laboratories. Dolby i Dolby Atmos są znakami towarowymi Dolby Laboratories.
