# Serwer MCP i planer z tego samego wydania (docs/mcp.md).
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY scripts scripts
COPY tsconfig.json vite.config.ts index.html ./
COPY src src
COPY public public
ARG BASE_PATH=/
ARG VITE_MCP_URL=http://localhost:8788
ENV BASE_PATH=$BASE_PATH VITE_MCP_URL=$VITE_MCP_URL
RUN npm run build
RUN node scripts/build-mcp.mjs http

FROM nginx:stable-alpine AS web
COPY deploy/web.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

FROM node:22-slim AS mcp
WORKDIR /app
COPY --from=build /app/dist-mcp/atmos-mcp-server.mjs ./
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["node", "-e", "fetch('http://127.0.0.1:8787/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "atmos-mcp-server.mjs"]
