FROM node:20-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run db:push -w apps/server \
  && npm run build -w apps/server

ENV NODE_ENV=production
EXPOSE 4000

CMD ["sh", "-c", "npm run db:push -w apps/server && npm run db:seed -w apps/server && npm run start -w apps/server"]
