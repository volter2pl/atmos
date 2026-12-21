import { randomInt } from 'node:crypto'
import { createServer as createHttp, type IncomingMessage, type ServerResponse } from 'node:http'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { parseProject, ProjectFileError, serializeWithoutImage } from '../projectFile'
import type { Project } from '../store'
import { CommandError } from './engine'
import { createServer, type Projects } from './tools'

/**
 * Serwer MCP w sieci: dla ChatGPT i innych czatów. Bez kont i bez dysku: projekty (bez obrazu planu) są tylko w pamięci
 * i znikają po TTL albo restarcie. Dostęp daje losowy kod, którego nie da się zgadnąć.
 */
export interface HttpOptions {
  /** Adres planera do linków „Otwórz w planerze” */
  appUrl: string
  ttlHours: number
  /** Ufaj X-Forwarded-For; tylko za własnym reverse proxy */
  trustProxy: boolean
}

const MAX_PROJECT = 256 * 1024
const MAX_BODY = 1024 * 1024
const MAX_PROJECTS = 2000
/** Limity na minutę i adres. ChatGPT łączy się w imieniu wielu osób z tych samych adresów, więc /mcp ma luźniejszy. */
const LIMITS = { mcp: 600, read: 60, upload: 20 }

/** Bez znaków łatwych do pomylenia; 16 z 32 znaków to 80 bitów. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz023456789'
const newCode = () => Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

interface Entry {
  data: string
  /** Kod projektu wysłanego z planera: po nim planer pozna, że wynik należy do otwartego projektu */
  root: string
  expires: number
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function createApp({ appUrl, ttlHours, trustProxy }: HttpOptions) {
  const entries = new Map<string, Entry>()
  const alive = (ref: string) => {
    const code = ref.trim().toLowerCase()
    const e = entries.get(code)
    if (e && e.expires > Date.now()) return e
    entries.delete(code)
    return null
  }
  const put = (p: Project, root?: string) => {
    const data = serializeWithoutImage(p)
    if (Buffer.byteLength(data) > MAX_PROJECT) throw new CommandError('Projekt jest za duży.')
    // Map pamięta kolejność dodania, więc pierwszy jest najstarszy.
    while (entries.size >= MAX_PROJECTS) entries.delete(entries.keys().next().value!)
    const code = newCode()
    const entry = { data, root: root ?? code, expires: Date.now() + ttlHours * 3_600_000 }
    entries.set(code, entry)
    return { code, expires: new Date(entry.expires).toISOString() }
  }

  const projects: Projects = {
    kind: 'server',
    load: async (ref) => {
      const e = alive(ref)
      if (!e) throw new CommandError(`Nie ma projektu o kodzie „${ref.slice(0, 40)}”. Kody wygasają po ${ttlHours} godz. Poproś użytkownika o nowy: w planerze przycisk „Zaplanuj z AI”.`)
      return parseProject(e.data)
    },
    save: async (p, from) => {
      const { code, expires } = put(p, from ? alive(from)?.root : undefined)
      return { project: code, open: `${appUrl}#ai=${code}`, note: `Podaj użytkownikowi link open. Wygasa ${expires}.` }
    },
  }

  const hits = new Map<string, number>()
  const limit = (req: IncomingMessage, kind: keyof typeof LIMITS) => {
    const forwarded = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() : ''
    const key = `${kind} ${forwarded || req.socket.remoteAddress}`
    const count = (hits.get(key) ?? 0) + 1
    hits.set(key, count)
    if (count > LIMITS[kind]) throw new HttpError(429, 'Za dużo zapytań. Spróbuj za minutę.')
  }
  const sweep = setInterval(() => {
    hits.clear()
    for (const [code, e] of entries) if (e.expires <= Date.now()) entries.delete(code)
  }, 60_000)
  sweep.unref()

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost')
    // Bez ciasteczek i kont każda strona może mieć dostęp: chroni kod projektu, nie pochodzenie.
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version')
      res.setHeader('Access-Control-Max-Age', '86400')
      return void res.writeHead(204).end()
    }

    if (pathname === '/health') return reply(res, 200, { ok: true })
    if (pathname === '/' && req.method === 'GET')
      return void res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(`Serwer MCP programu Atmos Planer. Adres do podłączenia: /mcp\nPlaner: ${appUrl}\n`)

    if (pathname === '/api/projects' && req.method === 'POST') {
      limit(req, 'upload')
      // Zapisujemy to, co odczytał parser, a nie to, co przysłano.
      return reply(res, 201, put(parseProject(await body(req, MAX_PROJECT))))
    }
    const code = /^\/api\/projects\/([a-z0-9]{1,40})$/.exec(pathname)?.[1]
    if (code && req.method === 'GET') {
      limit(req, 'read')
      const e = alive(code)
      if (!e) throw new HttpError(404, 'Ten wynik wygasł albo kod jest nieprawidłowy.')
      return reply(res, 200, { root: e.root, project: JSON.parse(e.data) })
    }

    if (pathname === '/mcp') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST')
        throw new HttpError(405, 'Serwer bezstanowy: obsługuje tylko POST.')
      }
      limit(req, 'mcp')
      let message: unknown
      try {
        message = JSON.parse(await body(req, MAX_BODY))
      } catch (e) {
        throw e instanceof HttpError ? e : new HttpError(400, 'Nieprawidłowy JSON.')
      }
      // Tryb bezstanowy: każde żądanie ma własny serwer i transport.
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
      const server = createServer(projects)
      res.on('close', () => void server.close())
      await server.connect(transport)
      return transport.handleRequest(req, res, message)
    }
    throw new HttpError(404, 'Nie ma takiego adresu.')
  }

  const http = createHttp((req, res) => {
    handle(req, res).catch((e: unknown) => {
      const status = e instanceof HttpError ? e.status : e instanceof ProjectFileError || e instanceof CommandError ? 400 : 500
      if (status === 500) console.error(e)
      if (res.headersSent) return void res.destroy()
      if (status === 413) res.setHeader('Connection', 'close')
      reply(res, status, { error: status === 500 ? 'Wewnętrzny błąd serwera.' : (e as Error).message })
    })
  })
  http.requestTimeout = 30_000
  http.on('close', () => clearInterval(sweep))
  return http
}

function reply(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(data))
}

async function body(req: IncomingMessage, max: number): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req) {
    size += (c as Buffer).length
    if (size > max) throw new HttpError(413, 'Za duże żądanie.')
    chunks.push(c as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}
