import { importPlan } from '../planImport'
import { ProjectFileError, projectFileName, readProjectFile } from '../projectFile'
import { applyResult, fetchResult, MCP_URL, shareProject } from '../share'
import { useProject } from '../store'
import { AtmosError, createApi, type AtmosApi, type Env } from './api'

declare global {
  interface Window {
    atmos: AtmosApi
  }
}

/** Tekst projektu z dowolnego źródła, które agent może mieć w przeglądarce. */
async function projectText(source: unknown): Promise<string> {
  if (source instanceof Blob) return source.text()
  if (typeof source === 'string') {
    if (source.trimStart().startsWith('{')) return source
    const res = await fetch(source)
    if (!res.ok) throw new AtmosError(`Nie udało się pobrać ${source}: HTTP ${res.status}.`)
    return res.text()
  }
  if (typeof source === 'object' && source !== null) return JSON.stringify(source)
  throw new AtmosError('project.open: podaj tekst JSON, obiekt projektu, File/Blob albo URL.')
}

async function asFile(source: unknown): Promise<File> {
  if (source instanceof File) return source
  if (source instanceof Blob) return new File([source], 'plan', { type: source.type })
  if (typeof source === 'string') {
    const res = await fetch(source)
    if (!res.ok) throw new AtmosError(`Nie udało się pobrać ${source}: HTTP ${res.status}.`)
    const blob = await res.blob()
    const name = source.startsWith('data:') ? 'plan' : decodeURIComponent(source.split(/[?#]/)[0].split('/').pop() || 'plan')
    return new File([blob], name, { type: blob.type })
  }
  throw new AtmosError('plan.load: podaj File/Blob, URL albo data URL obrazu lub PDF.')
}

const asAgentError = <T>(work: Promise<T>) => work.catch((e: unknown) => { throw new AtmosError(e instanceof Error ? e.message : String(e)) })

const env: Env = {
  kind: 'browser',
  openProject: async (source) => {
    try {
      return await readProjectFile(new File([await projectText(source)], 'projekt.atmos.json', { type: 'application/json' }))
    } catch (e) {
      throw e instanceof ProjectFileError ? new AtmosError(e.message) : e
    }
  },
  saveProject: async (json, target, p) => {
    const name = target || projectFileName(p.fileName)
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return name
  },
  loadPlan: async (source, page) => {
    const file = await asFile(source)
    return { plan: await importPlan(file, page), fileName: file.name }
  },
  ...(MCP_URL ? {
    shareProject: async (p) => ({ ...(await asAgentError(shareProject(p))), mcpUrl: `${MCP_URL}/mcp` }),
    receiveProject: async (code, replace) => {
      const result = await asAgentError(fetchResult(code))
      if (!result.matches && useProject.getState().plan && !replace)
        throw new AtmosError('Ten wynik nie pochodzi z otwartego projektu i by go zastąpił. Zapisz projekt (project.save), a potem podaj {replace: true}.')
      await applyResult(result)
      return result.matches ? 'changes' : 'project'
    },
  } satisfies Partial<Env> : {}),
}

/** Udostępnia window.atmos i wypisuje help, który agent zobaczy po otwarciu konsoli. */
export function installConsoleApi() {
  const api = createApi(env)
  window.atmos = api
  // Wiadomości z konsoli są widoczne także po późniejszym otwarciu DevTools i dla narzędzi czytających konsolę.
  console.info(`%cAtmos Planer: API dla agentów AI jest w obiekcie window.atmos.%c\n\n${api.help()}`, 'font-weight:bold', '')
}
