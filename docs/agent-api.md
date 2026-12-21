# API dla agentów AI – kontrakt

Atmos Planer ma programowe API, przez które agent AI obsługuje wszystko, co operator robi myszą: wczytuje projekt, czyta pokój w metrach, wybiera i przesuwa głośniki, ocenia miejsca i zapisuje wynik. Dzięki temu agent nie musi klikać, mierzyć pikseli ani zgadywać skali z obrazu.

Pełny opis poleceń daje samo API: `atmos.help()`. Ten dokument opisuje to, czego help nie mówi: jak API jest zbudowane i jakich zasad trzeba pilnować przy rozwijaniu aplikacji.

## Jak z niego korzystać

**W przeglądarce.** Aplikacja tworzy obiekt `window.atmos` i przy starcie wypisuje help w konsoli (`console.info`). Agent z narzędziami przeglądarki wywołuje polecenia w kontekście strony, a operator widzi zmiany na planie na żywo.

**W Node, bez przeglądarki.** Ten sam kontrakt działa na pliku projektu:

```sh
npm run -s atmos -- projekt.atmos.json                    # interaktywna konsola
npm run -s atmos -- projekt.atmos.json -e "atmos.compare()"
npm run -s atmos -- projekt.atmos.json -e "atmos.layout.select('5.1.4'); return atmos.evaluate()" -o wynik.atmos.json
```

Wynik trafia na stdout (tekst bez zmian, reszta jako JSON), komunikaty na stderr. Szczegóły: `atmos.help('cli')`. W Node nie da się wczytać planu PDF ani obrazu. Tę część robi operator w aplikacji. Bez rzutu można zacząć także w Node: `atmos.plan.blank()` i `atmos.walls.add(...)`.

**Przez MCP.** ChatGPT i inni agenci używają tych samych poleceń przez serwer MCP: [mcp.md](mcp.md).

**Typowa współpraca.** Operator wczytuje rzut, ustawia skalę, wysokość, ściany, telewizor i miejsca, eksportuje `.atmos.json` i daje go agentowi z poleceniem typu „dobierz głośniki w systemie 5.1.4 albo zaproponuj najlepszy”. Agent pracuje na API (`atmos.help('start')`) i oddaje plik zapisany przez `atmos.project.save()`, który operator otwiera w aplikacji.

## Budowa

| Plik | Rola |
| --- | --- |
| `src/agent/api.ts` | Rdzeń: rejestr poleceń (`def(...)`), walidacja argumentów, format wyników, help generowany z rejestru. Nie zależy od DOM. |
| `src/agent/help.ts` | Tematy helpa wspólne dla wielu poleceń: `start`, `coords`, `model`, `cli`. |
| `src/agent/browser.ts` | Środowisko przeglądarki: `window.atmos`, pobieranie pliku, wczytywanie planu (pdf.js), komunikat w konsoli. |
| `src/agent/cli.ts`, `scripts/atmos.mjs` | Środowisko Node: pliki na dysku, REPL i `-e`. Node uruchamia źródła `.ts` bez budowania. |
| `src/mcp/` | Serwer MCP: te same polecenia na kopii projektu, opis w [mcp.md](mcp.md). |
| `src/drawing.ts` | Rzut jako SVG dla `atmos.draw()`, serwera MCP i podglądu wyniku. |
| `src/analysis.ts` | Wyniki wspólne dla interfejsu i API: oceny miejsc, uwagi (`warnings`), pełna analiza układu. |
| `src/agent/api.test.ts`, `src/agent/cli.test.ts` | Test kontraktu i test uruchomienia w Node. |

API działa na tym samym stanie (`useProject` w `src/store.ts`) i tych samych akcjach co interfejs. Zmianę z konsoli od razu widać na ekranie, a trafia ona do autozapisu i historii cofania. Każde polecenie zmieniające projekt jest jednym krokiem historii (`asOneStep` w `src/history.ts`). `atmos.preview` i `atmos.compare` liczą warianty przez `withoutTrace` i nie zostawiają śladu ani w projekcie, ani w historii.

## Zasady kontraktu

Agenci, którzy korzystają z API, opierają się na nazwach poleceń, argumentach i polach wyników. Prompty i skrypty operatorów powstają poza tym repozytorium, więc test ich nie wyłapie. Dlatego:

1. **Każda nowa funkcja aplikacji dostaje polecenie w API.** Jeśli operator może coś zrobić myszą, agent musi móc to zrobić poleceniem. Dodaj `def(...)` w `src/agent/api.ts` z krótkim opisem (`summary`) i, gdy trzeba, szczegółami (`details`). Dopisz nazwę do listy `COMMANDS` w `src/agent/api.test.ts` i podnieś wersję pomocniczą w `API_VERSION` (np. 1.0.0 → 1.1.0). Zdecyduj też, czy polecenie ma działać przez MCP: listy `CHANGES` i `QUERIES` w `src/mcp/engine.ts` (pilnuje tego `src/mcp/mcp.test.ts`).
2. **Nie zmieniaj ani nie usuwaj tego, co istnieje.** Nazwy poleceń, kolejność i znaczenie argumentów, nazwy i jednostki pól wyniku, kody uwag (`warnings[].code`) oraz tematy helpa są stałe. Nowe pola i nowe, opcjonalne argumenty wolno dodawać. Zmiana łamiąca wymaga decyzji właściciela projektu, podniesienia wersji głównej i wpisu w historii zmian poniżej.
3. **API nie liczy niczego po swojemu.** Oceny, uwagi i ograniczenia biorą się z tych samych funkcji co interfejs (`src/analysis.ts`, `src/acoustics/*`, akcje store). Jeśli dodajesz do interfejsu nowy wynik lub ostrzeżenie, policz je w funkcji wspólnej i pokaż w obu miejscach. Nowe ostrzeżenie to nowy kod w `Warning` i tekst w `WARNING_TEXT`.
4. **Jednostki i układy współrzędnych są stałe.** Metry, stopnie, dB i ms. Punkty przyjmujemy jako `{x,y}` (metry planu), `{fwd,right}` (metry względem słuchacza) i `{px,py}` (piksele planu), opisane w `atmos.help('coords')`. Nowe polecenia przyjmują punkty przez `toPx(...)` i zwracają je przez `out(...)`.
5. **Wyniki to zwykły JSON.** Bez klas, `Map`, `Blob` i funkcji, z liczbami zaokrąglonymi funkcją `r()`. Agent dostaje wynik jako tekst, więc ma być zwięzły.
6. **Błędy rzucają `AtmosError` z podpowiedzią,** co zrobić (np. które polecenie wywołać najpierw). Agent nie widzi interfejsu, więc komunikat to jego jedyna wskazówka.
7. **Kod importowany przez `api.ts` musi działać w Node.** Bez DOM i modułów przeglądarki (pdf.js, `import.meta.env`) oraz bez składni TS, której Node nie usuwa sam (`enum`, `namespace`, parameter properties). Kod zależny od środowiska należy do `Env` (`browser.ts`, `cli.ts`). Pilnuje tego `src/agent/cli.test.ts`.
8. **Help jest częścią funkcji.** Opis polecenia piszemy dla agenta, który widzi aplikację pierwszy raz: co robi, czego wymaga, co może zaskoczyć (np. przycinanie kątów, ruch pary przy symetrii).

`npm test` sprawdza listę poleceń, obecność każdego polecenia w helpie, kształt wyniku `evaluate()`, układy współrzędnych, cofanie oraz zapis i odczyt projektu. Gdy test kontraktu nie przechodzi, najpierw sprawdź, czy zmiana go nie łamie. Dopiero potem poprawiaj test.

## Historia zmian kontraktu

- **1.0.0** – pierwsza wersja: projekt i plan, pomieszczenie, skala, telewizor i słuchacz, ściany, układy i głośniki, opcje, osoby, miarki, ocena (`evaluate`, `probe`, `map`, `compare`, `preview`), kroki kreatora; konsola w Node.
- **1.1.0** – układ `5.1.4-enabled` (głośniki Dolby Atmos Enabled, kind `reflected`, z polem `host` w `layouts()`); polecenie `speakers.height(metry, id?)`; w `speakers.list()` pole `reflection` (`height`, `ratioDb`, `ceilingPoint`, `host`); część oceny `reflection` z polem `speaker`; uwagi `enabled-ceiling`, `enabled-near-seat`, `enabled-too-high`; opcja `enabledIntegrated` (domyślnie `true`: przetworniki wbudowane w głośniki, nieprzesuwalne). Zmiany są tylko dodatkami. Jedyna zmiana zachowania to uwaga `low-ceiling`, która pojawia się wyłącznie w układach z głośnikami sufitowymi.
- **2.0.0** – zmiana łamiąca: `tv.set(tv, listener)` ustawia oś układu jak interfejs, czyli kierunek miejsce → telewizor zaokrąglony do pionu albo poziomu obrazu planu (wcześniej dokładnie na telewizor). Telewizor i miejsce zostają tam, gdzie je podano. Dawne zachowanie daje nowa opcja `tv.set(tv, listener, {axis: 'tv'})` albo `layout.alignToTv()`. Uwaga `off-tv` ma nowy tekst i pojawia się powyżej 11° zamiast 5° (kod i pole `deg` bez zmian). `speakers.move('C', ...)` przesuwa głośnik centralny także w bok, do 22° od osi (wcześniej był przycinany do 0°), a `azimuth` dla C ma znak (dodatni = w prawo). Zalecana odległość głośników to odległość od ściany z ekranem wzdłuż osi; gdy telewizor jest na osi, wynik się nie zmienia. Dodatki: polecenie `layout.alignToRoom()` (oś z powrotem w pionie albo poziomie rzutu), uwaga `center-off-axis` (C ponad 10° od osi), polecenie `view.rotate(kroki)` (obrót widoku rzutu co 90°, tylko widok, zapisywany w pliku, poza historią cofania) i pole `viewRotation` w `state()`.
- **2.1.0** – praca bez rzutu i nowa kolejność kroków kreatora: `import`, `scale`, `walls`, `tv`, `design`. Wysokość pokoju jest teraz w kroku `walls`, więc `status().step` nie przyjmuje już wartości `height`; `ui.goto('height')` nadal działa i prowadzi do `walls`. `tv.set` wywołane w kroku `tv` przechodzi do `design` (wcześniej do `walls`). Kolejność zmienił właściciel projektu. Dodatki: polecenie `plan.blank()` (pusty arkusz 20 × 20 m ze stałą skalą; `scale.set` zgłasza na nim błąd), pole `blank` w `state().plan` i `plan.info()`, pole `walls` w `state().tv` (odległości telewizora od ścian) i opcja `layout.rotate(kroki, {tv: true})`, która obraca telewizor razem z układem. Bez niej `layout.rotate` działa jak dotąd.
- **2.2.0** – same dodatki: polecenia `walls.move(id, odcinek, punkt)` (przesunięcie ściany prostopadle do niej) i `tv.move(punkt)` (sam telewizor, bez przywracania zalecanego ustawienia głośników), pole `room.area` w `state()` i w wyniku `room.set` (powierzchnia zamkniętego pokoju w m² albo `null`).
- **2.3.0** – same dodatki: meble (`furniture.list`, `add`, `move`, `resize`, `rename`, `remove`) i pole `furniture` w `state()`. Meble nie wpływają na oceny.
- **2.4.0** – same dodatki: układ `2.1` (bez C, surroundów i sufitu; na końcu listy `layouts()` i `compare()`), pole `system` w `layouts()`, `compare()` i `evaluate()` (`category`, `coverage`, `speakers`, `largestGapDeg`, `rp22Level`, `note`) oraz pola `phantom` (głos jest źródłem pozornym między L i R) i `collapsed` (głos słychać tylko z jednego głośnika) w części `dialog`. Oceny miejsc są w skali wybranego układu. Agent, który porównuje układy, powinien patrzeć na `system`, a nie tylko na `summary`: 2.1 też może mieć 4.
- **2.5.0** – same dodatki: opcja `mode` (`'film'` domyślnie, `'stereo'`) w `options.get` i `options.set`, pole `mode` w `evaluate()` i `plays` w `speakers.list()`. W trybie `stereo` grają tylko L, R i SW: zamiast części `dialog`, `surround`, `top` i `reflection` jest `stage` (z polem `widthDeg` i `issue: 'narrow'`), `rating` ma nazwy opisujące miejsce wokalu, a uwagi dotyczą tylko grających głośników. Nowe uwagi, tylko w tym trybie: `stereo-angle`, `stereo-asymmetry`. Pole `system` nadal opisuje cały układ. Wyniki trybu `film` się nie zmieniły, a starsze projekty otwierają się w nim.
- **2.6.0** – same dodatki: `draw({map?})` (rzut jako SVG) oraz `project.share()` i `project.receive(kod, {replace?})` (wymiana projektu z serwerem MCP, tylko w przeglądarce z ustawionym serwerem). Temat helpa `start` mówi teraz wprost, że celem jest dobry odsłuch dla wszystkich osób, a główne miejsce jest punktem odniesienia.

- **2.7.0** – same dodatki: `speakers.snap(id)` (dokładnie kąt wzorcowy), opcja `angleSnap` (domyślnie true; tylko przyciąganie myszą, bez wpływu na precyzję API i granice zakresów), pola `idealAngle` i `deviationDeg` w `speakers.list()`. `ideal` w definicjach układów to wzorzec planera, a min/max obejmują już dopuszczalne odstępstwa. Wskazówki MCP zalecają sprawdzić mniejszy układ, jeśli większy nie mieści się w pokoju.

- **2.8.0** – same dodatki: `speakers.alignTop(id)` ustawia sufitowy na przecięciu wzorca kąta bocznego z linią aktualnego przedniego L/R. Dotychczasowe `speakers.snap` zachowuje zachowanie (sam kąt). `speakers.list()` dodaje `anglePlane` i dla sufitowych `lateralAlignment` (`referenceSpeaker`, `rightM`, `idealRightM`, `deviationM`, `toleranceM: null`, `idealAt`). Karty nie podają liczbowej tolerancji bocznej. Snap myszy `angleSnap` obejmuje niezależnie obie osie sufitowych; programowe `speakers.move` nadal zachowuje precyzję.

- **2.9.0** – układ hybrydowy `5.1.4-hybrid-rear-enabled` (sufitowe TFL/TFR, kind `top`, i Atmos Enabled SDL/SDR, kind `reflected`; na końcu listy `layouts()` i `compare()`) oraz pole `receiver` w `layouts()` (rodzaj głośników górnych do wybrania w amplitunerze; `null` poza układem hybrydowym). Podpowiedź (`suggestion`) dla części `reflection` może teraz radzić odsunięcie surroundów, gdy najsłabszy moduł stoi na surroundzie; dotyczy to też `5.1.4-enabled`, gdzie wcześniej bywała pusta. Opcja `layout.select(id, {keep: true})` zmienia układ bez kasowania ustawienia głośników, tak jak wybór systemu w interfejsie; bez niej `layout.select` działa jak dotąd.

- **2.10.0** – układ `7.1.2` (Ls/Rs na bokach, 90–110°, wzorzec 90°, i nowa para surroundów tylnych SBL/SBR, 135–150°, wzorzec 135°; na końcu listy `layouts()` i `compare()`), pole `system.reachableGapDeg` (największa przerwa przy najlepszym symetrycznym ustawieniu w zakresach Dolby; od niej zależy teraz `coverage.around.grade`, a `largestGapDeg` zostaje przy wzorcach; wyniki 5.x bez zmian) oraz uwaga `back-not-behind` (`speakers`, `seats`): surround tylny nie stoi za wszystkimi ocenianymi miejscami (RP22 5.6.1). Podpowiedź (`suggestion`) może radzić układ bez surroundów tylnych, gdy tylny dominuje i nic innego nie pomaga. Zmiana zachowania: `layout.select(id, {keep: true})` i wybór systemu w interfejsie dają nieruszonemu głośnikowi ustawienie zalecane nowego układu (wcześniej zostawał w miejscu); dotyczy to dziś tylko Ls/Rs między 5.1 a 7.1, bo pozostałe wspólne głośniki mają w każdym układzie ten sam wzorzec. W części `surround` surround tylny dostaje `issue: 'side'` dopiero ponad 10° za kierunkiem „prosto do tyłu” (Ls/Rs bez zmian, więc wyniki 5.1 są te same). Tekst `reason` dla `issue: 'side'` w części `surround` mówi o lewym i prawym surroundzie zamiast o „obu”. Help (`coords`, `tv.set`) mówi wprost, że punkty miejsc to środek głowy, nie siedziska. Nowe pole `ring` w `evaluate().seats[]` i w `probe()`: otoczenie z danego miejsca według RP22 (parametr 5), z polami `largestGapDeg`, `rp22Level` i `gaps` (`fromDeg`, `toDeg`, `widthDeg`, `between`, `direction`); `null` za ścianą i w trybie stereo; nie wpływa na `level`. Zmiana zachowania w ocenie: surround boczny dostaje `issue: 'front'`, gdy stoi ponad 0,5 m przed miejscem (strefa RP22 5.6.1), a nie poniżej 80° od kierunku na ekran; dla surroundów tylnych zostaje 80°. W 5.x zmienia to tylko skrajne miejsca, np. 1,8 m w bok w 5.1.4: poziom 2 zamiast 1.
