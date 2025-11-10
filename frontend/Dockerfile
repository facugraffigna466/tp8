FROM node:20-bullseye-slim AS builder
WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci

# Copy sources and build (API URL resolved during runtime)
COPY . .
ARG VITE_API_URL=__API_URL__
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

FROM nginx:1.27-alpine AS runner
WORKDIR /usr/share/nginx/html

# Copy compiled assets
COPY --from=builder /app/dist/ ./

# Keep a pristine template to allow runtime substitution
RUN cp config.js config.js.template

# Nginx configuration + runtime entrypoint
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV API_URL="" \
    NGINX_PORT=80

EXPOSE 80

ENTRYPOINT ["/entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]

