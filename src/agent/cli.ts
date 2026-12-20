import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { start } from 'node:repl'
import { parseProject, ProjectFileError } from '../projectFile'
import { AtmosError, createApi, type Env } from './api'

/** Konsola atmos w Node: ten sam kontrakt co window.atmos, bez przeglądarki. Uruchamia ją scripts/atmos.mjs. */

const env: Env = {
  kind: 'node',
  openProject: async (source) => {
    const text = typeof source === 'string'
      ? source.trimStart().startsWith('{') ? source : await readFile(resolve(source), 'utf8')
      : JSON.stringify(source)
    try {
      return parseProject(text)
    } catch (e) {
      throw e instanceof ProjectFileError ? new AtmosError(e.message) : e
    }
  },
  saveProject: async (json, target) => {
    if (!target) throw new AtmosError('project.save: w Node podaj ścieżkę pliku, np. atmos.project.save("wynik.atmos.json").')
    await writeFile(resolve(target), json)
    return resolve(target)
  },
  savePlan: async (p, target) => {
    await writeFile(resolve(target), new Uint8Array(await p.plan!.blob.arrayBuffer()))
    return `${resolve(target)} (${p.plan!.blob.type}, ${p.plan!.width}×${p.plan!.height} px)`
  },
}

const USAGE = `Użycie: npm run -s atmos -- [projekt.atmos.json] [-e KOD | -e -] [-o wynik.atmos.json]
Bez -e uruchamia interaktywną konsolę. Opis: atmos.help('cli').`

function print(v: unknown) {
  if (v === undefined) return
  process.stdout.write(`${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}\n`)
}

/** Jedno wyrażenie zwraca swój wynik; dłuższy kod to treść funkcji async z return. */
async function run(code: string, atmos: unknown) {
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (...a: string[]) => (a: unknown) => Promise<unknown>
  let fn
  try {
    fn = new AsyncFunction('atmos', `return (${code}\n)`)
  } catch {
    fn = new AsyncFunction('atmos', code)
  }
  return fn(atmos)
}

async function main(argv: string[]) {
  let project: string | undefined
  let code: string | undefined
  let output: string | undefined
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '-e' || a === '--eval') code = argv[++i]
    else if (a === '-o' || a === '--out') output = argv[++i]
    else if (a === '-h' || a === '--help') return print(USAGE)
    else if (!project && !a.startsWith('-')) project = a
    else throw new AtmosError(`Nieznany argument "${a}".\n${USAGE}`)
  }
  if (code === '-') code = await readStdin()

  const atmos = createApi(env)
  if (project) await atmos.project.open(project)

  if (code === undefined) {
    print(atmos.help())
    print(project ? `\nWczytano ${project}. Zacznij od atmos.status().` : '\nNie wczytano projektu: atmos.project.open("plik.atmos.json").')
    const repl = start({ prompt: 'atmos> ', useGlobal: false })
    repl.context.atmos = atmos
    return
  }
  print(await run(code, atmos))
  // Na stderr, żeby stdout zawierał tylko wynik (czysty JSON do dalszej obróbki).
  if (output) process.stderr.write(`Zapisano: ${(await atmos.project.save(output)).saved}\n`)
}

main(process.argv.slice(2)).catch((e: unknown) => {
  process.stderr.write(`${e instanceof AtmosError ? `AtmosError: ${e.message}` : e instanceof Error ? e.stack : String(e)}\n`)
  process.exit(1)
})

async function readStdin() {
  const chunks: Buffer[] = []
  for await (const c of process.stdin) chunks.push(c as Buffer)
  return Buffer.concat(chunks).toString('utf8')
}
