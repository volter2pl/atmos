import { createApp } from './http'

const { PORT = '8787', HOST = '0.0.0.0', APP_URL = 'https://volter2pl.github.io/atmos/', TTL_HOURS = '24', TRUST_PROXY = '' } = process.env
const ttlHours = Number(TTL_HOURS)
if (!(ttlHours > 0)) throw new Error(`TTL_HOURS: podaj liczbę godzin większą od 0 (jest "${TTL_HOURS}").`)

const app = createApp({ appUrl: new URL(APP_URL).href, ttlHours, trustProxy: TRUST_PROXY === '1' })
app.listen(Number(PORT), HOST, () => console.log(`Atmos Planer MCP: http://${HOST}:${PORT}/mcp, planer: ${APP_URL}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    app.close(() => process.exit(0))
    app.closeAllConnections()
  })
}
