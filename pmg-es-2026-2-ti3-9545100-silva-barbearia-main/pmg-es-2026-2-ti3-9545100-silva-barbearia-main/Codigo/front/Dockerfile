# Imagem do front do BarberFlow (multi-stage): build do Vite + nginx.

# ---------- Estágio de build ----------
FROM node:22-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# A API é acessada pelo mesmo domínio; o nginx repassa /api para API_UPSTREAM.
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

# ---------- Estágio de execução ----------
FROM nginx:1.27-alpine AS runtime

ARG APP_VERSION=dev
LABEL org.opencontainers.image.version=${APP_VERSION}
ENV APP_VERSION=${APP_VERSION} \
    API_UPSTREAM=http://api:8080 \
    PORT=80

# O entrypoint oficial do nginx substitui ${PORT} e ${API_UPSTREAM} do template na inicialização.
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
