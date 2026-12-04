FROM node:22-alpine AS build-stage

WORKDIR /app

# Public PostHog project key. NEXT_PUBLIC_ values are baked into the browser
# bundle at build time, so the key has to be here, not in the runtime env.
ARG NEXT_PUBLIC_POSTHOG_KEY=""
ENV NEXT_PUBLIC_POSTHOG_KEY=$NEXT_PUBLIC_POSTHOG_KEY
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# production stage: only the standalone server Next.js builds (see
# `output: "standalone"` in next.config.ts), its static files and public/.
FROM node:22-alpine AS production-stage
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8000
ENV HOSTNAME=0.0.0.0
# Owned by the unprivileged node user, which runs the server and needs to
# write its page cache to .next/cache.
COPY --from=build-stage --chown=node:node /app/.next/standalone ./
COPY --from=build-stage --chown=node:node /app/.next/static ./.next/static
COPY --from=build-stage --chown=node:node /app/public ./public
USER node

EXPOSE 8000
CMD ["node", "server.js"]
