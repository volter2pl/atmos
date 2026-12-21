# Atmos Planer – wskazówki dla agentów rozwijających projekt

Opis projektu, stos i polecenia: README.md. Model akustyczny: docs/akustyka.md.

## API dla agentów AI to kontrakt

Aplikacja ma API dla agentów (`window.atmos` w przeglądarce, `npm run atmos` w Node). Kod jest w `src/agent/`, a zasady w [docs/agent-api.md](docs/agent-api.md). Przeczytaj je, zanim zmienisz funkcje aplikacji. Najważniejsze:

- Nowa funkcja w interfejsie = nowe polecenie w `src/agent/api.ts` z opisem w helpie, wpis w `COMMANDS` w `src/agent/api.test.ts` i podniesienie `API_VERSION`.
- Nowe polecenie dopisz też do listy serwera MCP w `src/mcp/engine.ts` albo do pominiętych w `src/mcp/mcp.test.ts`. Serwer opisuje [docs/mcp.md](docs/mcp.md).
- Istniejących poleceń, argumentów, pól wyników i kodów uwag nie zmieniaj ani nie usuwaj bez wyraźnej decyzji właściciela.
- Wyniki liczy się raz, we wspólnych funkcjach (`src/analysis.ts`, `src/acoustics/`, akcje store), i pokazuje w interfejsie i API.
- Kod importowany przez `src/agent/api.ts` musi działać w Node: bez DOM, pdf.js, `import.meta.env` i `enum`.
