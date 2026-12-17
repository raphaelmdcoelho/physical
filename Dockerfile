FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
# --ignore-scripts: better-sqlite3 ships prebuilt binaries (no compiler in the image), and husky has no git repo to hook into.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PHYSCAL_DB=/data/physcal.db
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY server server
COPY package.json ./
# Node 24 runs the TypeScript server directly (type stripping), so there is no server build step.
RUN mkdir /data /backups && chown node /data /backups
USER node
EXPOSE 3000
CMD ["node", "server/main.ts"]
