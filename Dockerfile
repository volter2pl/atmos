# Serwer MCP (docs/mcp.md). Aplikacja zostaje na GitHub Pages; tu jest tylko jeden plik JS.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY scripts/build-mcp.mjs scripts/
COPY tsconfig.json ./
COPY src src
RUN node scripts/build-mcp.mjs http

FROM node:22-slim
WORKDIR /app
COPY --from=build /app/dist-mcp/atmos-mcp-server.mjs ./
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["node", "-e", "fetch('http://127.0.0.1:8787/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "atmos-mcp-server.mjs"]
