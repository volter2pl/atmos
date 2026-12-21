/**
 * Widok wyniku w oknie czatu (rozszerzenie MCP Apps: https://github.com/modelcontextprotocol/ext-apps).
 * Host osadza go w iframe i przekazuje wynik narzędzia przez postMessage. Rysunek przychodzi w _meta (model go nie czyta).
 * Adres jest kluczem pamięci podręcznej hosta: po zmianie HTML-a podnieś numer.
 */
export const WIDGET_URI = 'ui://atmos/plan-v1.html'
export const WIDGET_MIME = 'text/html;profile=mcp-app'

export const WIDGET_HTML = `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<style>
body{margin:0;display:flow-root;font:14px/1.45 system-ui,sans-serif;color:#13233d;background:#fff}
#wait{padding:16px;color:#5b6b84}
img{display:block;width:100%;height:auto;max-height:720px;object-fit:contain}
table{width:100%;border-collapse:collapse}
td{padding:7px 12px;border-top:1px solid #e3e9f1;vertical-align:top}
td:nth-child(2){white-space:nowrap;font-weight:600}
#open{display:block;margin:12px;padding:10px 14px;border:0;border-radius:8px;background:#2370cd;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer}
[hidden]{display:none!important}
</style></head><body>
<div id="wait">Rysuję plan…</div>
<img id="plan" alt="Rzut pokoju z głośnikami i ocenami miejsc" hidden>
<table id="seats"></table>
<button id="open" type="button" hidden>Otwórz w planerze</button>
<script>
(() => {
  const $ = (id) => document.getElementById(id)
  let next = 1, link = null
  const pending = new Map()
  const send = (m) => parent.postMessage({ jsonrpc: '2.0', ...m }, '*')
  const request = (method, params) => new Promise((ok, no) => { const id = next++; pending.set(id, [ok, no]); send({ id, method, params }) })
  const size = () => send({ method: 'ui/notifications/size-changed', params: { width: document.documentElement.scrollWidth, height: Math.ceil(document.body.getBoundingClientRect().height) } })
  const show = (res) => {
    if (!res) return
    const view = (res._meta && res._meta['atmos/view']) || {}
    const image = (res.content || []).find((c) => c.type === 'image')
    const src = view.svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(view.svg) : image ? 'data:' + image.mimeType + ';base64,' + image.data : null
    if (!src) { $('wait').textContent = res.isError ? 'Nie udało się narysować planu.' : 'Brak rysunku.'; $('wait').hidden = false; return size() }
    $('plan').onload = size
    $('plan').src = src
    $('plan').hidden = false
    $('wait').hidden = true
    $('seats').replaceChildren(...(view.seats || []).map((s) => {
      const tr = document.createElement('tr')
      for (const t of [s.name, s.rating, s.reason]) { const td = document.createElement('td'); td.textContent = t || ''; tr.append(td) }
      return tr
    }))
    link = view.open || null
    $('open').hidden = !link
    size()
  }
  $('open').onclick = () => {
    if (window.openai && window.openai.openExternal) window.openai.openExternal({ href: link })
    else request('ui/open-link', { url: link }).catch(() => {})
  }
  addEventListener('message', (e) => {
    if (e.source !== parent) return
    const m = e.data
    if (!m || m.jsonrpc !== '2.0') return
    if (m.method === 'ui/notifications/tool-result') show(m.params)
    else if (m.method === 'ui/resource-teardown' || m.method === 'ping') send({ id: m.id, result: {} })
    else if (!m.method && pending.has(m.id)) { const [ok, no] = pending.get(m.id); pending.delete(m.id); m.error ? no(m.error) : ok(m.result) }
  })
  request('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: 'atmos-planer', version: '1.0.0' }, appCapabilities: {} })
    .then(() => { send({ method: 'ui/notifications/initialized', params: {} }); size() }).catch(() => {})
  // Starszy interfejs ChatGPT: wynik jest w window.openai, a nie w powiadomieniu.
  const legacy = () => {
    const meta = window.openai && window.openai.toolResponseMetadata
    if (!meta || !$('plan').hidden) return
    const full = meta.mcp_tool_result || meta.call_tool_result
    show(full && full._meta ? full : { _meta: meta['atmos/view'] ? meta : {}, content: (full && full.content) || [] })
  }
  addEventListener('openai:set_globals', legacy)
  legacy()
})()
</script></body></html>`
