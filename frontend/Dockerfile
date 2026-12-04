# ---- build: compile the Angular app with the API URL baked into the production environment ----
# Debian (glibc) build image: the lockfile's native optional deps (rollup, esbuild) target glibc.
FROM node:25-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Browser-visible URL of the API (the browser calls it directly; the API allows this origin via CORS).
ARG API_BASE_URL=http://localhost:5000
RUN sed -i "s#apiBaseUrl: '.*'#apiBaseUrl: '${API_BASE_URL}'#" src/environments/environment.ts \
 && grep -q "apiBaseUrl: '${API_BASE_URL}'" src/environments/environment.ts \
 && npx ng build --configuration production

# ---- runtime: static files behind unprivileged nginx (runs as uid 101, listens on 8080) ----
FROM nginxinc/nginx-unprivileged:1.29-alpine
ARG API_BASE_URL=http://localhost:5000
# Build version (commit SHA when deployed), sent as X-Release so the deploy pipeline can
# tell the new release from the old one.
ARG RELEASE=dev
# PORT: listening port (PaaS hosts may override). CSP_CONNECT_SRC: origins the app may call.
ENV PORT=8080 \
    CSP_CONNECT_SRC=${API_BASE_URL} \
    RELEASE=${RELEASE}
COPY security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 8080
