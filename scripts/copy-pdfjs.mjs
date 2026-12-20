// Kopiuje zasoby pdf.js (fonty zastępcze, dekodery WASM) do public/, żeby działały też offline.
import { cpSync } from 'node:fs'
for (const dir of ['standard_fonts', 'wasm']) {
  cpSync(`node_modules/pdfjs-dist/${dir}`, `public/pdfjs/${dir}`, { recursive: true })
}
