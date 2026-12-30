FROM node:22.20.0-bookworm-slim AS build
WORKDIR /app
COPY packages ./packages
COPY scripts/build-client-packages.mjs ./scripts/
COPY apps/dashboard/desktop ./apps/dashboard/desktop
WORKDIR /app/apps/dashboard/desktop
RUN npm ci --ignore-scripts && npm run shared:build
ARG LOVAT_API_BASE
ARG LOVAT_WEBSITE_URL
ARG LOVAT_SANDBOX_AUTH0_DOMAIN
ARG LOVAT_SANDBOX_AUTH0_WEB_CLIENT_ID
ARG LOVAT_SANDBOX_AUTH0_AUDIENCE
ARG LOVAT_SANDBOX_APP_V2
# Require an explicit backend; previews must not silently use production.
# The build also fails if sandbox Auth0 values are partial or point at production.
RUN test -n "$LOVAT_API_BASE" && test -n "$LOVAT_WEBSITE_URL" && npm run build

FROM caddy:2.10.2-alpine
COPY apps/dashboard/desktop/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/dashboard/desktop/build /srv
ENV PORT=8080
EXPOSE 8080
