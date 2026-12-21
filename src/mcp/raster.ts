import { initWasm, Resvg } from '@resvg/resvg-wasm'
import wasm from '@resvg/resvg-wasm/index_bg.wasm?inline'
import font from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?inline'

/** SVG -> PNG bez przeglądarki. WASM i czcionka są w paczce (?inline), więc serwer to jeden plik bez zależności. */
const bytes = (dataUrl: string) => new Uint8Array(Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'))

let ready: Promise<Uint8Array> | undefined
export async function toPng(svg: string, width = 1000): Promise<Buffer> {
  ready ??= initWasm(bytes(wasm)).then(() => bytes(font))
  const image = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: { fontBuffers: [await ready], defaultFontFamily: 'DejaVu Sans', sansSerifFamily: 'DejaVu Sans' },
  })
  try {
    const out = image.render()
    try {
      return Buffer.from(out.asPng())
    } finally {
      out.free()
    }
  } finally {
    image.free()
  }
}
