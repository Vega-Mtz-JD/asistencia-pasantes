# Uso (Linux; --network host permite llegar a la base de compose.yaml en localhost:5433):
#   docker build -t asistencia-pasantes .
#   docker run --network host --env-file .env.local asistencia-pasantes
# Migraciones:
#   docker build --target tools -t asistencia-pasantes-tools .
#   docker run --network host --env-file .env.local asistencia-pasantes-tools npm run db:migrate
FROM node:22-alpine AS tools
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

FROM tools AS build
# Valor de relleno: Better Auth exige uno al compilar. El real se da al ejecutar.
RUN BUILD_STANDALONE=1 BETTER_AUTH_SECRET=solo-para-compilar-no-se-usa-nunca BETTER_AUTH_URL=http://localhost:3000 npx next build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK CMD wget -qO- "http://127.0.0.1:$PORT/api/salud" || exit 1
CMD ["node", "server.js"]
