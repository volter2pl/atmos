# Serwer MCP: planowanie z ChatGPT i agentami

Dzięki MCP asystent AI liczy ustawienia prawdziwym silnikiem planera, pokazuje rzut w oknie czatu i oddaje wynik linkiem albo plikiem. Są dwie wersje tego samego serwera:

| | Sieciowa (HTTP) | Lokalna (stdio) |
| --- | --- | --- |
| Dla kogo | ChatGPT w przeglądarce i inne czaty | Claude Code, Codex i inni agenci na komputerze |
| Projekt | kod z przycisku „Zaplanuj z AI” | plik `.atmos.json` z dysku |
| Wynik | link „Otwórz w planerze” | nowy plik `.atmos.json`, opcjonalnie rysunek PNG |
| Uruchomienie | `docker compose up -d` | `node atmos-mcp.mjs` |

## Uruchomienie na własnym serwerze

1. Ustaw publiczne adresy w `.env` obok `compose.yaml`:

   ```dotenv
   APP_URL=https://atmos.example.com/
   MCP_URL=https://atmos.example.com
   ```

   `APP_URL` to planer otwierający wynik (`#ai=KOD`), a `MCP_URL` to adres serwera używany przez przeglądarkę.
   Domyślnie oba wskazują lokalne wdrożenie na porcie 8788. Na tym VPS-ie oba wskazują `https://atmos.volter.net`.

2. Uruchom planer i MCP z tego samego wydania:

   ```sh
   docker compose up -d --build
   curl http://127.0.0.1:8788/health     # {"ok":true}
   # Planer: http://127.0.0.1:8788/
   # MCP bezpośrednio: http://127.0.0.1:8787/mcp
   ```

3. Skieruj domenę z HTTPS na port **8788** (planer, MCP i API). ChatGPT wymaga publicznego HTTPS. Caddy:

   ```
   atmos.example.com {
     reverse_proxy 127.0.0.1:8788
   }
   ```

   nginx (w bloku `server` z certyfikatem):

   ```nginx
   location / {
     proxy_pass http://127.0.0.1:8788;
     proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
     proxy_buffering off;
   }
   ```

   Nginx Proxy Manager w Dockerze: dołącz obie usługi do jego sieci i kieruj domenę na `http://atmos-web:80`.
   Planer przekazuje `/mcp`, `/api/*` i `/health` do serwera MCP. Porty hosta pozostają lokalne.
   MCP musi być pod `/mcp` domeny, a nie w podkatalogu.

   Jeśli osobno publikujesz planer na GitHub Pages, ustaw zmienną Actions `MCP_URL` i zbuduj tam wydanie obsługujące MCP.
   Dopiero wtedy ustaw `APP_URL` na adres tego wydania. Nie kieruj wyników z brancha MCP do starszego planera z `main`.

4. W ChatGPT: [chatgpt.com/plugins](https://chatgpt.com/plugins) → plus → „Dodaj niestandardowy serwer MCP” → `https://atmos.example.com/mcp`, bez uwierzytelniania.

Aktualizacja: `git pull && docker compose up -d --build`. Restart kasuje wysłane projekty, więc użytkownicy muszą utworzyć nowe kody.

Ustawienia w pliku `.env` obok `compose.yaml` (wszystkie opcjonalne):

| Zmienna | Domyślnie | Znaczenie |
| --- | --- | --- |
| `PORT` | `8787` | lokalny port samego MCP |
| `WEB_PORT` | `8788` | lokalny port planera i proxy MCP/API |
| `BIND` | `127.0.0.1` | adres nasłuchu; zmień tylko, gdy proxy jest na innym komputerze |
| `APP_URL` | `http://localhost:8788/` | adres zgodnego wydania planera w linkach z wynikiem |
| `MCP_URL` | `http://localhost:8788` | publiczny adres MCP, wstawiany do planera podczas budowania |
| `TTL_HOURS` | `24` | po ilu godzinach znikają projekty |
| `TRUST_PROXY` | `1` | adres klienta do limitów z `X-Forwarded-For`; ustaw `0`, gdy serwer działa bez proxy |

## Wersja lokalna

Pobierz `atmos-mcp.mjs` z planera („Zaplanuj z AI” → „Agent w terminalu”) albo zbuduj: `npm run build:mcp` (powstaje `dist/atmos-mcp.mjs`). To jeden plik; wymaga tylko Node.js 22.

```sh
claude mcp add atmos -- node /ścieżka/atmos-mcp.mjs
codex mcp add atmos -- node /ścieżka/atmos-mcp.mjs
```

Agent może też użyć serwera sieciowego, np. `claude mcp add --transport http atmos https://atmos.example.com/mcp`. Podaje wtedy kod projektu zamiast ścieżki.

## Narzędzia

| Narzędzie | Co robi |
| --- | --- |
| `atmos_help` | zasady, współrzędne, model ocen, opis poleceń |
| `atmos_project` | pokój, osoby, głośniki i oceny z projektu |
| `atmos_compare` | każdy układ w zalecanym ustawieniu |
| `atmos_try` | do 40 wariantów naraz, od najlepszego; nic nie zapisuje |
| `atmos_draw` | rzut z mapą odsłuchu w oknie czatu |
| `atmos_save` | nowy projekt z wynikiem; oryginał zostaje bez zmian |

Zmiany opisuje się poleceniami [API dla agentów](agent-api.md), np. `{"command": "speakers.move", "args": ["L", {"azimuth": 28}]}`. Serwer wykonuje tylko polecenia z listy w `src/mcp/engine.ts`, nigdy dowolny kod. Bez podania projektu agent zaczyna od pustego arkusza, więc pokój można też po prostu opisać w czacie.

## Dwa wymiary ustawienia głośników sufitowych

`atmos_project` i odczyt `speakers.list` zwracają osobno:

- `anglePlane: "side"`, `angle`, `idealAngle`, `deviationDeg`, `range`: kąt w rzucie bocznym, określający położenie przód–tył przy danej wysokości sufitu.
- `lateralAlignment`: pozycję boczną względem linii faktycznego L/R po tej samej stronie. `deviationM` jest różnicą ze znakiem (dodatnie = w prawo); `idealAt` wskazuje przecięcie obu wzorców.
- `toleranceM: null`: brak liczbowej tolerancji Dolby dla odejścia od tej linii. Zasięg chwytania myszą i próg ostrzeżenia planera nie są normą montażową.

Polecenie `speakers.alignTop(id)` ustawia oba wzorce, a `speakers.snap(id)` wyłącznie kąt. Sprawdź `behindWall`, `clamped` i oba odchylenia: wzorzec też może nie mieścić się w pokoju. Dobra ocena mapy ani poprawny kąt boczny nie potwierdzają poprawnego rozstawu.

## Prywatność i bezpieczeństwo

- Projekt trafia na serwer dopiero po kliknięciu „Wyślij i utwórz kod”. Wysyłane są wymiary, ściany, meble, głośniki i osoby z imionami. Obraz rzutu i nazwa pliku zostają w przeglądarce.
- Projekty są tylko w pamięci serwera (najwyżej 2000 naraz, potem znikają najstarsze) i wygasają po `TTL_HOURS`. Nic nie jest zapisywane na dysku ani w logach.
- Nie ma kont. Kto zna kod, ten może odczytać projekt. Kod ma 80 losowych bitów, więc nie da się go zgadnąć. To, co czat odczyta, trafia też do dostawcy czatu.
- Limity na minutę i adres IP: 20 wysłanych projektów, 60 odczytów, 600 zapytań MCP. Jedno wywołanie liczy najwyżej ok. 10 s.
- Wersja lokalna niczego nie wysyła do sieci i zapisuje tylko nowe pliki.

## Budowa

| Plik | Rola |
| --- | --- |
| `src/mcp/engine.ts` | wykonuje polecenia API na kopii projektu; oddziela od siebie równoległe żądania |
| `src/mcp/tools.ts` | definicje narzędzi, wspólne dla obu wersji |
| `src/mcp/http.ts`, `src/mcp/stdio.ts` | skąd biorą się projekty: pamięć serwera albo dysk |
| `src/mcp/widget.ts` | widok w oknie czatu (standard MCP Apps); po zmianie HTML-a podnieś numer w `WIDGET_URI` |
| `src/mcp/raster.ts` | SVG → PNG w WebAssembly |
| `src/drawing.ts` | rysunek rzutu, wspólny z planerem i `atmos.draw()` |
| `src/share.ts` | po stronie planera: wysłanie projektu i przyjęcie wyniku |
| `scripts/build-mcp.mjs` | pakuje każdą wersję do jednego pliku |
