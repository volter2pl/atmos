import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { parseProject, ProjectFileError, PROJECT_SUFFIX, serializeProject } from '../projectFile'
import { CommandError } from './engine'
import { createServer, type Projects } from './tools'

/** Serwer MCP dla lokalnych agentów (stdio). Projekty to pliki na dysku; niczego nie wysyła do sieci. */

const path = (p: string) => resolve(p.replace(/^~(?=\/|$)/, homedir()))

/** Zapis tylko do nowego pliku: agent nie może nadpisać projektu użytkownika ani innych danych. */
async function writeNew(file: string, data: string | Buffer) {
  try {
    await writeFile(file, data, { flag: 'wx' })
    return true
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (code === 'EEXIST') return false
    throw new CommandError(`Nie udało się zapisać ${file} (${code}).`)
  }
}

export const localProjects: Projects = {
  kind: 'local',
  load: async (ref) => {
    let text: string
    try {
      text = await readFile(path(ref), 'utf8')
    } catch (e) {
      throw new CommandError(`Nie udało się odczytać ${path(ref)} (${(e as NodeJS.ErrnoException).code}). Podaj ścieżkę pliku ${PROJECT_SUFFIX}.`)
    }
    try {
      return parseProject(text)
    } catch (e) {
      throw e instanceof ProjectFileError ? new CommandError(e.message) : e
    }
  },
  save: async (p, from, wanted) => {
    const data = await serializeProject(p)
    const done = (project: string) => ({ project, note: 'Użytkownik otwiera ten plik na pierwszym ekranie planera.' })
    if (wanted) {
      const file = path(wanted.endsWith(PROJECT_SUFFIX) ? wanted : `${wanted.replace(/\.json$/, '')}${PROJECT_SUFFIX}`)
      if (await writeNew(file, data)) return done(file)
      throw new CommandError(`Plik ${file} już istnieje. Podaj inną nazwę.`)
    }
    const source = from ? path(from) : resolve(`pokój${PROJECT_SUFFIX}`)
    const base = join(dirname(source), basename(source).replace(/(\.atmos)?\.json$/, '').replace(/-ai(-\d+)?$/, ''))
    for (let i = 1; i < 1000; i++) {
      const file = `${base}-ai${i > 1 ? `-${i}` : ''}${PROJECT_SUFFIX}`
      if (await writeNew(file, data)) return done(file)
    }
    throw new CommandError('Za dużo zapisanych wersji. Podaj nazwę pliku w polu file.')
  },
  writeImage: async (wanted, png) => {
    const file = path(wanted.endsWith('.png') ? wanted : `${wanted}.png`)
    if (!(await writeNew(file, png))) throw new CommandError(`Plik ${file} już istnieje. Podaj inną nazwę.`)
    return file
  },
}

/** Na stdout idzie wyłącznie protokół. */
export const startStdio = () => createServer(localProjects).connect(new StdioServerTransport())
