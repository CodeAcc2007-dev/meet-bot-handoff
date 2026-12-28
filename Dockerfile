FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends zip && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY scripts/build-extensions.mjs scripts/
COPY extension extension
COPY web web
ARG MEET_BOT_EXTENSION_ORIGIN
RUN npm run build:extensions && npm prune --omit=dev

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends weasyprint fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package*.json ./
COPY src ./src
COPY connector ./connector
COPY web ./web
COPY fixtures ./fixtures
COPY extension/manifest.json ./extension/manifest.json
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 MEET_BOT_DATA_DIR=/data
RUN install -d -o node -g node -m 700 /data
USER node
VOLUME ["/data"]
EXPOSE 4173
CMD ["node","src/start.ts"]
