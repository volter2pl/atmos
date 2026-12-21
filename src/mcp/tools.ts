import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { API_VERSION } from '../agent/api'
import { LAYOUTS } from '../acoustics/layouts'
import { drawProject } from '../drawing'
import type { Project } from '../store'
import { apiHelp, ask, CHANGES, CommandError, compare, QUERIES, run, type Command } from './engine'
import { toPng } from './raster'
import { WIDGET_HTML, WIDGET_MIME, WIDGET_URI } from './widget'

/** Skąd serwer bierze projekty i gdzie zapisuje wyniki: pamięć serwera HTTP albo dysk. */
export interface Projects {
  kind: 'server' | 'local'
  load: (ref: string) => Promise<Project>
  /** from = projekt, z którego powstał wynik; open = link do planera (tylko serwer) */
  save: (p: Project, from: string | undefined, file: string | undefined) => Promise<{ project: string; open?: string; note: string }>
  /** Tylko lokalnie: zapis rysunku na dysk; zwraca ścieżkę */
  writeImage?: (file: string, png: Buffer) => Promise<string>
}

/** Dłuższe liczenie blokowałoby serwer innym, a czat i tak by nie doczekał. */
const BUDGET_MS = 10_000
const MAX_VARIANTS = 40

const INSTRUCTIONS = `Atmos Planer: planowanie głośników Dolby Atmos w pokoju użytkownika. Liczy prawdziwy silnik planera, więc nie odtwarzaj obliczeń samodzielnie i nie zgaduj ocen.
Kolejność: atmos_project (pokój, miejsca, stan) → atmos_compare (układy) → atmos_try (wiele wariantów naraz) → atmos_draw (pokaż) → atmos_save (oddaj wynik).
Cel: dobry odsłuch dla wszystkich osób na planie. Punkty miejsc to głowy (uszy), nie środki siedzisk. Główne miejsce to punkt odniesienia dla geometrii głośników, a nie ważniejszy słuchacz.
Przed pierwszym użyciem poleceń przeczytaj atmos_help. Nie zmieniaj ścian, telewizora ani miejsc osób, jeśli użytkownik o to nie prosił.
idealAngle to kąt wzorcowy planera. range obejmuje już dopuszczalne odstępstwa; granic nie rozszerzamy. Wyłączenie angleSnap dotyczy tylko przyciągania myszą, nie granic.
Sufitowe: anglePlane=side i range dotyczą tylko rzutu bocznego. Osobno sprawdzaj lateralAlignment.deviationM względem linii L/R; toleranceM=null oznacza brak liczbowej tolerancji Dolby. Poprawny kąt nie dowodzi poprawnego rozstawu. speakers.alignTop ustawia przecięcie obu wzorców; sprawdź, czy mieści się w pokoju.
Jeśli 5.1.4 nie mieści się w pokoju, sprawdź 5.1.2 w jego własnej geometrii. 7.1.2 wymaga miejsca za wszystkimi osobami na surroundy tylne; przy kanapie pod tylną ścianą RP22 zaleca 5.1.x. Nie maksymalizuj liczby głośników kosztem poprawnego pozycjonowania i budżetu. Dobra ocena poziomów nie gwarantuje prawidłowej lokalizacji obiektów.`

const GUIDE = `Narzędzia MCP używają poleceń API planera. Zapis: {"command": "speakers.move", "args": ["L", {"azimuth": 28, "distance": 2.6}]}.
Polecenia wykonują się po kolei na KOPII projektu; projekt wskazany w "project" nigdy się nie zmienia. Trwały wynik daje tylko atmos_save.
Bez "project" zaczynasz od pustego arkusza 20 × 20 m ze skalą: walls.add z wymiarami pokoju, tv.set, people.add, layout.select.
Kąty: idealAngle w speakers.list() = wzorzec planera, range = zakres z uwzględnioną tolerancją montażową. Poza granice nie wychodzimy.
Sufitowe mają dwa wymiary: anglePlane=side dotyczy przód–tył; lateralAlignment dotyczy rozstawu względem faktycznego L/R. deviationM i deviationDeg są niezależne. toleranceM=null: nie wymyślaj bocznej tolerancji Dolby. speakers.alignTop ustawia oba wzorce, speakers.snap tylko kąt.
Jeżeli 5.1.4 się nie mieści, sprawdź 5.1.2; nie wymuszaj czterech głośników kosztem geometrii i budżetu. angleSnap wyłącza tylko przyciąganie myszą.

Zmiany: ${CHANGES.join(', ')}.
Odczyt (wynik wraca w results): ${QUERIES.join(', ')}.

Przykład wariantu:
[{"command":"layout.select","args":["5.1.4"]},{"command":"speakers.move","args":["Ls",{"azimuth":112}]}]

W opisie poniżej zamiast atmos.preview używaj atmos_try, zamiast atmos.compare – atmos_compare, zamiast atmos.project.save – atmos_save.
Tematy atmos_help: start, coords (układy współrzędnych), model (co znaczą oceny) albo nazwa polecenia, np. speakers.move.`

type Seat = { name: string; level?: number; rating?: string; weakest?: string; reason?: string; blocked: boolean; suggestion: string | null }

/** Skrót oceny; pełną daje polecenie evaluate. */
function verdict(p: Project) {
  if (!ask(p, 'status').ready) return null
  const e = ask(p, 'evaluate')
  return {
    layout: e.layout, mode: e.mode, worst: e.summary.worst, mean: e.summary.mean, sweetSpot: e.sweetSpot,
    seats: (e.seats as Seat[]).map((s) => (s.blocked ? { name: s.name, blocked: true } : { name: s.name, level: s.level, rating: s.rating, weakest: s.weakest, reason: s.reason })),
    warnings: e.summary.warnings as string[],
  }
}

const json = (v: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(v) }] })

const READ = { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
const VIEW = { ui: { resourceUri: WIDGET_URI }, 'openai/outputTemplate': WIDGET_URI }

const commandList = z.array(z.object({
  command: z.string().describe('Nazwa polecenia API, np. "speakers.move"'),
  args: z.array(z.any()).max(5).optional().describe('Argumenty po kolei, np. ["L", {"azimuth": 28}]'),
})).max(40)

export function createServer(projects: Projects): McpServer {
  const server = new McpServer({ name: 'atmos-planer', version: API_VERSION }, { instructions: INSTRUCTIONS })
  const local = projects.kind === 'local'
  const project = z.string().max(1000).describe(local ? 'Ścieżka pliku projektu .atmos.json' : 'Kod projektu z planera („Zaplanuj z AI”) albo z atmos_save')
  const optional = project.optional().describe(`${local ? 'Ścieżka pliku projektu .atmos.json' : 'Kod projektu'}; pomiń, żeby zacząć od pustego arkusza`)
  const load = (ref: string | undefined) => (ref ? projects.load(ref) : Promise.resolve(null))

  /** Błędy, które agent może poprawić, wracają jako treść; reszta to awaria i trafia do logu bez szczegółów dla klienta. */
  const guard = <A, R>(fn: (a: A) => Promise<R>) => async (a: A) => {
    try {
      return await fn(a)
    } catch (e) {
      if (!(e instanceof CommandError)) console.error(e)
      return { isError: true, content: [{ type: 'text' as const, text: e instanceof CommandError ? e.message : 'Wewnętrzny błąd serwera Atmos Planer.' }] }
    }
  }

  /** Rysunek dla modelu (PNG) i dla okna czatu (SVG w _meta). */
  const picture = async (p: Project, info: Record<string, unknown>, map: boolean, open?: string) => {
    const svg = drawProject(p, { map })
    if (!svg) throw new CommandError('Projekt nie ma skali. Użytkownik musi najpierw zaznaczyć na rzucie znany wymiar.')
    const png = await toPng(svg)
    const evaluation = verdict(p)
    return {
      png,
      result: {
        content: [
          { type: 'text' as const, text: JSON.stringify({ ...info, evaluation }) },
          { type: 'image' as const, data: png.toString('base64'), mimeType: 'image/png' },
        ],
        _meta: {
          'atmos/view': {
            svg, open,
            seats: evaluation?.seats.map((s) => ({ name: s.name, rating: 'rating' in s ? s.rating : 'Za ścianą', reason: 'reason' in s ? s.reason : '' })),
          },
        },
      },
    }
  }

  server.registerResource('plan', WIDGET_URI, { mimeType: WIDGET_MIME, description: 'Rzut z głośnikami i ocenami miejsc' }, async () => ({
    contents: [{ uri: WIDGET_URI, mimeType: WIDGET_MIME, text: WIDGET_HTML, _meta: { ui: { prefersBorder: true } } }],
  }))

  server.registerTool('atmos_help', {
    title: 'Instrukcja planera',
    description: 'Opis poleceń, współrzędnych i modelu ocen. Wywołaj raz przed pierwszym użyciem poleceń.',
    inputSchema: { topic: z.string().max(60).optional().describe('start, coords, model albo nazwa polecenia; bez tematu całość') },
    annotations: READ,
  }, guard(async ({ topic }: { topic?: string }) => ({
    content: [{ type: 'text' as const, text: topic ? apiHelp(topic) : [GUIDE, apiHelp('start'), apiHelp('coords'), 'Polecenia:', ...[...CHANGES, ...QUERIES].map((c) => apiHelp(c).split('\n')[0])].join('\n\n') }],
  })))

  server.registerTool('atmos_project', {
    title: 'Odczyt projektu',
    description: 'Pokój, ściany, telewizor, osoby, głośniki i oceny z projektu użytkownika. Zacznij od tego.',
    inputSchema: { project },
    annotations: READ,
  }, guard(async ({ project: ref }: { project: string }) => {
    const p = await projects.load(ref)
    const { ready, next } = ask(p, 'status')
    const { apiVersion: _version, step: _step, fileName: _file, ...state } = ask(p, 'state')
    return json({ ready, ...(ready ? {} : { missing: next }), state, speakers: ask(p, 'speakers.list'), evaluation: ready ? ask(p, 'evaluate') : null })
  }))

  server.registerTool('atmos_compare', {
    title: 'Porównanie układów',
    description: 'Każdy układ głośników w zalecanym ustawieniu w tym pokoju. Oceny (summary) są w skali danego układu; różne układy porównuj polem system.',
    inputSchema: { project, layouts: z.array(z.enum(LAYOUTS.map((l) => l.id) as [string, ...string[]])).optional().describe('Domyślnie wszystkie') },
    annotations: READ,
  }, guard(async ({ project: ref, layouts }: { project: string; layouts?: string[] }) => json(compare(await projects.load(ref), layouts))))

  server.registerTool('atmos_try', {
    title: 'Sprawdzenie wariantów',
    description: 'Ocenia wiele wariantów ustawienia naraz, bez zapisu. Każdy wariant zaczyna od tego samego projektu. Wynik jest w kolejności od najlepszego (najsłabsze miejsce, potem średnia, potem liczba uwag). Nie porównuj tą kolejnością różnych układów.',
    inputSchema: {
      project: optional,
      variants: z.array(z.object({ name: z.string().max(80), commands: commandList })).min(1).max(MAX_VARIANTS),
    },
    annotations: READ,
  }, guard(async ({ project: ref, variants }: { project?: string; variants: { name: string; commands: Command[] }[] }) => {
    const base = await load(ref)
    const deadline = Date.now() + BUDGET_MS
    const done: { name: string; error?: string; evaluation?: ReturnType<typeof verdict>; results?: unknown[] }[] = []
    for (const v of variants) {
      // Oddajemy pętlę zdarzeń, żeby długa seria nie zatrzymała innych użytkowników serwera.
      await new Promise((ok) => setImmediate(ok))
      try {
        if (Date.now() > deadline) throw new CommandError('Pominięto: skończył się czas na jedno wywołanie. Wyślij ten wariant ponownie.')
        const out = run(base, v.commands, deadline)
        done.push({ name: v.name, evaluation: verdict(out.project), ...(out.results.length ? { results: out.results } : {}) })
      } catch (e) {
        if (!(e instanceof CommandError)) throw e
        done.push({ name: v.name, error: e.message })
      }
    }
    const key = (d: (typeof done)[number]) => (d.evaluation?.worst ? [d.evaluation.worst, d.evaluation.mean ?? 0, -d.evaluation.warnings.length] : [-1, 0, 0])
    done.sort((a, b) => { const [x, y] = [key(a), key(b)]; return y[0] - x[0] || y[1] - x[1] || y[2] - x[2] })
    return json({ variants: done })
  }))

  const map = z.boolean().optional().describe('Mapa ocen na rysunku; domyślnie tak')
  server.registerTool('atmos_draw', {
    title: 'Rysunek planu',
    description: 'Pokazuje użytkownikowi rzut z głośnikami, ocenami miejsc i mapą odsłuchu, opcjonalnie po zmianach z commands. Niczego nie zapisuje.',
    inputSchema: {
      project: optional, commands: commandList.optional(), map,
      ...(local ? { file: z.string().max(1000).optional().describe('Zapisz też PNG pod tą ścieżką (nowy plik)') } : {}),
    },
    annotations: local ? { ...READ, readOnlyHint: false } : READ,
    _meta: { ...VIEW, 'openai/toolInvocation/invoking': 'Rysuję plan…', 'openai/toolInvocation/invoked': 'Plan gotowy' },
  }, guard(async (a: { project?: string; commands?: Command[]; map?: boolean; file?: string }) => {
    const out = run(await load(a.project), a.commands, Date.now() + BUDGET_MS)
    const pic = await picture(out.project, out.results.length ? { results: out.results } : {}, a.map !== false)
    if (!a.file || !projects.writeImage) return pic.result
    const file = await projects.writeImage(a.file, pic.png)
    return { ...pic.result, content: [...pic.result.content, { type: 'text' as const, text: `Zapisano rysunek: ${file}` }] }
  }))

  server.registerTool('atmos_save', {
    title: 'Zapis wyniku',
    description: `Zapisuje projekt po zmianach z commands jako NOWY projekt; oryginał zostaje. ${local ? 'Zwraca ścieżkę pliku, który użytkownik otwiera w planerze.' : 'Zwraca kod i link „Otwórz w planerze” – podaj go użytkownikowi.'} Użyj, gdy ustawienie jest gotowe.`,
    inputSchema: {
      project: optional, commands: commandList,
      ...(local ? { file: z.string().max(1000).optional().describe('Ścieżka nowego pliku .atmos.json; domyślnie obok oryginału') } : {}),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    _meta: { ...VIEW, 'openai/toolInvocation/invoking': 'Zapisuję wynik…', 'openai/toolInvocation/invoked': 'Wynik zapisany' },
  }, guard(async (a: { project?: string; commands: Command[]; file?: string }) => {
    const out = run(await load(a.project), a.commands, Date.now() + BUDGET_MS)
    const saved = await projects.save(out.project, a.project, a.file)
    const speakers = out.project.layoutId
      ? (ask(out.project, 'speakers.list') as Record<string, any>[]).map((s) => ({
        id: s.id, name: s.name, at: s.at, angle: s.angle, distance: s.distance, delayMs: s.delayMs, trimDb: s.trimDb,
        idealAngle: s.idealAngle, deviationDeg: s.deviationDeg, anglePlane: s.anglePlane, range: s.range,
        ...(s.lateralAlignment ? { lateralAlignment: s.lateralAlignment } : {}),
        walls: s.walls.map((w: { distance: number }) => w.distance),
      }))
      : []
    return (await picture(out.project, { ...saved, speakers }, true, saved.open)).result
  }))

  return server
}
