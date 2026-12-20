import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { serializeProject } from '../projectFile'
import { initial } from '../store'

/**
 * Konsola w Node uruchamia źródła .ts bez budowania (scripts/atmos.mjs). Ten test pilnuje, żeby tak zostało:
 * kod importowany przez src/agent/api.ts nie może używać składni TS, której Node nie umie usunąć (enum, namespace,
 * parameter properties) ani modułów przeglądarki (pdfjs, import.meta.env).
 */
it('npm run atmos wykonuje polecenia na pliku projektu i zapisuje wynik', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'atmos-cli-'))
  const input = join(dir, 'pokój.atmos.json')
  const output = join(dir, 'wynik.atmos.json')
  writeFileSync(input, await serializeProject({
    ...initial, step: 'design', fileName: 'pokój.png',
    plan: { blob: new Blob([new Uint8Array(8)], { type: 'image/png' }), width: 1000, height: 800, pages: 1 },
    ruler: { a: { x: 0, y: 0 }, b: { x: 200, y: 0 } }, rulerCm: 100, tv: { x: 500, y: 20 }, listener: { x: 500, y: 620 },
  }))
  const run = (...args: string[]) =>
    execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'scripts/atmos.mjs', ...args], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })

  const res = JSON.parse(run(input, '-e', "atmos.layout.select('5.1.2'); return atmos.evaluate().summary", '-o', output))
  expect(res).toMatchObject({ worst: expect.any(Number), mean: expect.any(Number) })
  expect(JSON.parse(readFileSync(output, 'utf8')).settings.layoutId).toBe('5.1.2')
  expect(run(output, '-e', 'atmos.state().layout')).toBe('5.1.2\n') // tekst bez cudzysłowów, reszta jako JSON
  expect(() => execFileSync(process.execPath, ['scripts/atmos.mjs', input, '-e', "atmos.layout.select('9.9.9')"], { stdio: 'pipe' }))
    .toThrow(/AtmosError: Nieznany układ/)
}, 20_000)
