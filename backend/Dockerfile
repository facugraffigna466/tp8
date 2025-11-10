FROM node:20-bullseye-slim AS base

# Install dependencies
FROM base AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

# Runtime image
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3001 \
    DB_PATH=/home/site/db/database.sqlite

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Ensure the sqlite directory exists when the container starts
RUN mkdir -p /home/site/db

EXPOSE 3001

CMD ["node", "server.js"]

