# ---- build: compile the Angular app with the API URL baked into the production environment ----
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Browser-visible URL of the API (the browser calls it directly; the API allows this origin via CORS).
ARG API_BASE_URL=http://localhost:5000
RUN sed -i "s#apiBaseUrl: '.*'#apiBaseUrl: '${API_BASE_URL}'#" src/environments/environment.ts \
 && grep -q "apiBaseUrl: '${API_BASE_URL}'" src/environments/environment.ts \
 && npx ng build --configuration production

# ---- runtime: static files behind nginx with SPA fallback ----
FROM nginx:1.29-alpine
# nginx's entrypoint renders /etc/nginx/templates/*.template with envsubst (PORT for PaaS hosts).
ENV PORT=80
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
