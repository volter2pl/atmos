// Uruchamia konsolę atmos w Node (src/agent/cli.ts) bez budowania: Node 22.18+ sam usuwa typy z plików .ts,
// a ten skrypt dopowiada rozszerzenie .ts w importach bez rozszerzenia (tak jak robi to Vite).
import { register } from 'node:module'

register(
  'data:text/javascript,' + encodeURIComponent(`
    export async function resolve(spec, ctx, next) {
      try { return await next(spec, ctx) } catch (e) {
        if (spec.startsWith('.') && !/\\.[cm]?[jt]sx?$/.test(spec)) return next(spec + '.ts', ctx)
        throw e
      }
    }`),
  import.meta.url,
)
process.removeAllListeners('warning')
await import('../src/agent/cli.ts')
