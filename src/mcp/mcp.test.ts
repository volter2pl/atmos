import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LAYOUTS } from '../acoustics/layouts'
import { createApi, type Env } from '../agent/api'
import { drawProject } from '../drawing'
import { parseProject, serializeProject, serializeWithoutImage } from '../projectFile'
import { useProject, type Project } from '../store'
import { CHANGES, CommandError, QUERIES, run } from './engine'
import { createApp } from './http'
import { localProjects } from './stdio'
import { createServer } from './tools'

const ROOM = [
  { command: 'walls.add', args: [[{ x: 5, y: 5 }, { x: 10, y: 5 }, { x: 10, y: 9 }, { x: 5, y: 9 }], { closed: true }] },
  { command: 'tv.set', args: [{ x: 7.5, y: 5.1 }, { x: 7.5, y: 8 }] },
  { command: 'people.add', args: [{ x: 8.2, y: 8 }, 'Ania <b>&'] },
]
const room = (): Project => ({ ...run(null, ROOM).project, fileName: 'ul. Tajna 5.pdf' })
/** Odpowiedź narzędzia: pierwszy blok to JSON. */
const data = (res: any) => JSON.parse(res.content[0].text)

describe('silnik MCP', () => {
  it('obejmuje każde polecenie API albo świadomie je pomija', () => {
    // Nowe polecenie API: dopisz je do CHANGES albo QUERIES w engine.ts, a jeśli nie ma sensu w MCP – tutaj.
    const skipped = [
      'help', 'undo', 'redo', 'project.open', 'project.save', 'project.export', 'project.share', 'project.receive', 'project.revert', 'project.close',
      'plan.load', 'plan.info', 'plan.save', 'scale.set', 'compare', 'draw', 'preview', 'ui.goto', 'view.rotate',
    ]
    expect([...CHANGES, ...QUERIES, ...skipped].sort()).toEqual([...createApi({} as Env).commands].sort())
  })

  it('nie zmienia projektu wejściowego i nie zostawia danych w stanie', () => {
    const p = room()
    const before = JSON.stringify(p)
    const out = run(p, [{ command: 'layout.select', args: ['5.1.4'] }, { command: 'evaluate' }])
    expect(out.project.layoutId).toBe('5.1.4')
    expect(out.results).toMatchObject([{ command: 'evaluate', result: { layout: '5.1.4' } }])
    expect(JSON.stringify(p)).toBe(before)
    expect(useProject.getState()).toMatchObject({ plan: null, walls: [], people: [] })
    expect(() => run(p, [{ command: 'layout.select', args: ['9.9.9'] }])).toThrow(CommandError)
    expect(useProject.getState().plan).toBeNull()
  })

  it('pozwala ustawić oba wzorce sufitowego i oddaje oba odchylenia przez MCP', () => {
    const result = run(room(), [
      { command: 'layout.select', args: ['5.1.4'] },
      { command: 'speakers.alignTop', args: ['TRL'] },
      { command: 'speakers.list' },
    ])
    const speakers = result.results.find((r) => r.command === 'speakers.list')!.result as any[]
    expect(speakers.find((s) => s.id === 'TRL')).toMatchObject({
      anglePlane: 'side', deviationDeg: 0, lateralAlignment: { referenceSpeaker: 'L', deviationM: 0, toleranceM: null },
    })
  })

  it.each(['project.close', 'constructor', '__proto__.x', 'commands', 'speakers', 'toString'])('odrzuca polecenie spoza listy: %s', (command) => {
    expect(() => run(room(), [{ command }])).toThrow(/Nieznane polecenie/)
  })

  it('złe argumenty to błąd dla agenta, a nie awaria', () => {
    for (const c of [{ command: 'walls.add', args: [null] }, { command: 'room.set' }, { command: 'speakers.place', args: [JSON.parse('{"__proto__": {}}')] }])
      expect(() => run(room(), [c])).toThrow(CommandError)
    const many = Array.from({ length: 500 }, (_, i) => ({ x: i / 100, y: (i % 2) / 10 }))
    expect(() => run(room(), [{ command: 'walls.add', args: [many] }])).toThrow(/Za dużo ścian/)
  })
})

describe('rysunek', () => {
  it('pokazuje głośniki i osoby, a imion nie wstawia jako znaczników', () => {
    const p = run(room(), [{ command: 'layout.select', args: ['5.1.4'] }]).project
    const svg = drawProject(p)!
    expect(svg).toContain('>TFL</text>')
    expect(svg).toContain('Ania &#60;b&#62;&#38;')
    expect(svg).not.toContain('<b>')
    expect(svg).not.toMatch(/NaN|undefined|Infinity/)
    expect(drawProject(p, { map: false })!.length).toBeLessThan(svg.length)
    for (const viewRotation of [1, 2, 3]) expect(drawProject({ ...p, viewRotation })).not.toMatch(/NaN|undefined/)
    expect(drawProject({ ...p, ruler: null })).toBeNull()
    expect(drawProject(run(null).project)).toContain('<svg')
  })
})

describe('serwer HTTP', () => {
  const app = createApp({ appUrl: 'https://planer.test/atmos/', ttlHours: 24, trustProxy: true })
  let url = ''
  const client = new Client({ name: 'test', version: '1' })
  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args }) as Promise<any>
  const upload = (text: string, ip = '1.1.1.1') => fetch(`${url}/api/projects`, { method: 'POST', body: text, headers: { 'X-Forwarded-For': ip } })

  beforeAll(async () => {
    await new Promise<void>((ok) => app.listen(0, '127.0.0.1', ok))
    url = `http://127.0.0.1:${(app.address() as AddressInfo).port}`
    await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp`)))
  })
  afterAll(async () => {
    await client.close()
    app.closeAllConnections()
    app.close()
  })

  it('prowadzi projekt od kodu z planera do linku z wynikiem', async () => {
    const sent = serializeWithoutImage(room())
    expect(sent).not.toContain('Tajna')
    const { code } = await (await upload(sent)).json()
    expect(code).toMatch(/^[a-z0-9]{16}$/)

    expect(data(await call('atmos_project', { project: code }))).toMatchObject({ ready: false, state: { people: [{ name: 'Ania <b>&' }] } })
    expect(data(await call('atmos_compare', { project: code }))).toHaveLength(LAYOUTS.length)

    const tried = data(await call('atmos_try', {
      project: code,
      variants: [
        { name: 'zły', commands: [{ command: 'layout.select', args: ['x'] }] },
        { name: 'dobry', commands: [{ command: 'layout.select', args: ['5.1.4'] }] },
      ],
    })).variants
    expect(tried.map((v: { name: string }) => v.name)).toEqual(['dobry', 'zły'])
    expect(tried[1].error).toMatch(/Nieznany układ/)

    const saved = await call('atmos_save', { project: code, commands: [{ command: 'layout.select', args: ['5.1.4'] }] })
    const { project, open, speakers } = data(saved)
    expect(open).toBe(`https://planer.test/atmos/#ai=${project}`)
    expect(speakers).toHaveLength(10)
    expect(speakers.find((s: { id: string }) => s.id === 'TFL')).toMatchObject({
      anglePlane: 'side', idealAngle: 45, range: [30, 55],
      lateralAlignment: { referenceSpeaker: 'L', deviationM: expect.any(Number), toleranceM: null, idealAt: { fwd: expect.any(Number), right: expect.any(Number) } },
    })
    expect(Buffer.from(saved.content[1].data, 'base64').subarray(1, 4).toString()).toBe('PNG')
    expect(saved._meta['atmos/view']).toMatchObject({ open, svg: expect.stringContaining('<svg'), seats: [{ rating: expect.any(String) }, {}] })

    const received = await (await fetch(`${url}/api/projects/${project}`)).json()
    expect(received.root).toBe(code)
    expect(parseProject(JSON.stringify(received.project))).toMatchObject({ layoutId: '5.1.4', plan: { width: 2000, blank: true } })
    // Oryginał zostaje bez zmian.
    expect(data(await call('atmos_project', { project: code })).state.layout).toBeNull()
  })

  it('projekty równoległych klientów się nie mieszają', async () => {
    const codes = await Promise.all(['Ewa', 'Jan', 'Ola'].map(async (name) => {
      const p = run(room(), [{ command: 'people.rename', args: [1, name] }, { command: 'layout.select', args: ['5.1.2'] }]).project
      return [name, (await (await upload(serializeWithoutImage(p))).json()).code]
    }))
    await Promise.all(codes.flatMap(([name, project]) => [1, 2, 3].map(async () => {
      const { variants } = data(await call('atmos_try', { project, variants: [{ name: 'a', commands: [] }, { name: 'b', commands: [] }] }))
      for (const v of variants) expect(v.evaluation.seats.map((s: { name: string }) => s.name)).toContain(name)
    })))
  })

  it('czat dostaje widok, a zapis nie udaje odczytu', async () => {
    const tools = Object.fromEntries((await client.listTools()).tools.map((t) => [t.name, t]))
    expect(Object.keys(tools)).toEqual(['atmos_help', 'atmos_project', 'atmos_compare', 'atmos_try', 'atmos_draw', 'atmos_save'])
    expect(tools.atmos_draw.annotations).toMatchObject({ readOnlyHint: true })
    expect(tools.atmos_save.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false })
    const uri = (tools.atmos_draw._meta as any).ui.resourceUri
    expect((await client.readResource({ uri })).contents[0]).toMatchObject({ mimeType: 'text/html;profile=mcp-app', text: expect.stringContaining('ui/initialize') })
    for (const topic of [undefined, 'model', 'speakers.move']) expect((await call('atmos_help', topic ? { topic } : {})).content[0].text.length).toBeGreaterThan(100)
  })

  it('odrzuca nieznane kody, śmieci, za duże dane i nadmiar zapytań', async () => {
    expect(await call('atmos_project', { project: 'brak' })).toMatchObject({ isError: true })
    expect((await fetch(`${url}/api/projects/brak`)).status).toBe(404)
    expect((await fetch(`${url}/mcp`)).status).toBe(405)
    expect((await upload('{}')).status).toBe(400)
    expect((await upload('x'.repeat(300_000))).status).toBe(413)
    const statuses = []
    for (let i = 0; i < 22; i++) statuses.push((await upload('{}', '2.2.2.2')).status)
    expect(statuses.slice(-2)).toEqual([429, 429])
    expect((await upload('{}', '3.3.3.3')).status).toBe(400)
  })
})

describe('serwer lokalny', () => {
  it('czyta plik i zapisuje wynik obok, bez nadpisywania i z obrazem planu', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'atmos-mcp-'))
    const file = join(dir, 'salon.atmos.json')
    writeFileSync(file, await serializeProject(room()))
    const before = readFileSync(file, 'utf8')
    const [a, b] = InMemoryTransport.createLinkedPair()
    const client = new Client({ name: 'test', version: '1' })
    await createServer(localProjects).connect(a)
    await client.connect(b)
    const save = async (args = {}) => (await client.callTool({ name: 'atmos_save', arguments: { project: file, commands: [{ command: 'layout.select', args: ['2.1'] }], ...args } })) as any

    expect(data(await save()).project).toBe(join(dir, 'salon-ai.atmos.json'))
    expect(data(await save()).project).toBe(join(dir, 'salon-ai-2.atmos.json'))
    expect(await save({ file })).toMatchObject({ isError: true })
    expect(readFileSync(file, 'utf8')).toBe(before)
    const out = JSON.parse(readFileSync(join(dir, 'salon-ai.atmos.json'), 'utf8'))
    expect(out.settings.layoutId).toBe('2.1')
    expect(out.plan.data).toBe(JSON.parse(before).plan.data)
    await client.close()
  })
})

describe('wynik w planerze', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
    vi.stubEnv('VITE_MCP_URL', 'https://mcp.test/mcp/')
    vi.resetModules()
  })

  it('zmienia ustawienia otwartego projektu, zostawia rzut i daje się cofnąć', async () => {
    const [{ applyResult, fetchResult, MCP_URL, shareProject, watchShared }, { useProject: store }, { undo }] =
      await Promise.all([import('../share'), import('../store'), import('../history')])
    expect(MCP_URL).toBe('https://mcp.test')
    const plan = { blob: new Blob(['rzut']), width: 1000, height: 800, pages: 1 }
    const mine: Project = { ...room(), plan, viewRotation: 1 }
    store.getState().openProject(mine)
    watchShared()
    const answer = JSON.parse(serializeWithoutImage({ ...mine, ceiling: 3, layoutId: null }))
    vi.stubGlobal('fetch', async (_: string, init?: RequestInit) => Response.json(init ? { code: 'abc', expires: '' } : { root: 'abc', project: answer }))

    expect((await fetchResult('wynik')).matches).toBe(false)
    await shareProject(store.getState())
    const result = await fetchResult('wynik')
    expect(result.matches).toBe(true)
    await applyResult(result)
    expect(store.getState()).toMatchObject({ ceiling: 3, viewRotation: 1, fileName: 'ul. Tajna 5.pdf' })
    expect(store.getState().plan).toBe(plan)
    undo()
    expect(store.getState().ceiling).toBe(2.6)

    // Inny rzut: ten sam wynik już do niego nie należy.
    store.getState().openProject({ ...mine, plan: { ...plan } })
    expect((await fetchResult('wynik')).matches).toBe(false)
  })
})
