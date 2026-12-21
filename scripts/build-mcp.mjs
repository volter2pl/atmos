// Buduje serwery MCP jako pojedyncze pliki bez zależności:
//   dist/atmos-mcp.mjs             lokalny (stdio), do pobrania z GitHub Pages; uruchamiaj po `vite build`, które czyści dist
//   dist-mcp/atmos-mcp-server.mjs  sieciowy (HTTP), do obrazu Dockera
import { build } from 'vite'

const targets = { stdio: ['dist', 'atmos-mcp.mjs'], http: ['dist-mcp', 'atmos-mcp-server.mjs'] }
const wanted = process.argv.slice(2)
for (const name of wanted.length ? wanted : Object.keys(targets)) {
  const [outDir, file] = targets[name]
  await build({
    configFile: false,
    publicDir: false,
    assetsInclude: ['**/*.wasm'],
    logLevel: 'warn',
    ssr: { noExternal: true },
    build: {
      ssr: `src/mcp/main-${name}.ts`, outDir, emptyOutDir: false, target: 'node22', minify: true,
      // Jeden plik, także gdy zależność ma dynamiczny import.
      rollupOptions: { output: { entryFileNames: file, codeSplitting: false } },
    },
  })
  console.log(`${outDir}/${file}`)
}
