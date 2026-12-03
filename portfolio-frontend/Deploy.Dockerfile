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

# production stage
FROM node:22-alpine AS production-stage
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=build-stage /app/.next .next
COPY --from=build-stage /app/public public
COPY --from=build-stage /app/package.json package.json
COPY --from=build-stage /app/next.config.ts next.config.ts
COPY --from=build-stage /app/node_modules node_modules

EXPOSE 8000
CMD ["npm", "run", "start"]
