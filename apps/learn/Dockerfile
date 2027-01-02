FROM node:22.20.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG PUBLIC_WEBSITE_URL
ENV PUBLIC_WEBSITE_URL=$PUBLIC_WEBSITE_URL
RUN test -n "$PUBLIC_WEBSITE_URL" && npm run build \
    && test -s dist/index.html && test -s dist/404.html

FROM caddy:2.10.2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
# Railway's static Website exports dist from the final image.
# Keep the same artifact available to Caddy for container fallback and image tests.
WORKDIR /
COPY --from=build /app/dist /dist
ENV PORT=8080
EXPOSE 8080
