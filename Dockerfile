FROM node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
ARG NEXT_PUBLIC_EXPLORE_ASSET_BASE=""
ENV NEXT_TELEMETRY_DISABLED=1 ALGOVERSE_UNIFIED_LOCAL=true NEXT_PUBLIC_EXPLORE_ASSET_BASE=$NEXT_PUBLIC_EXPLORE_ASSET_BASE
COPY next.config.ts tsconfig.json next-env.d.ts postcss.config.mjs ./
COPY src ./src
COPY integration/arlo/shell/typography.css ./integration/arlo/shell/typography.css
COPY integration/resources ./integration/resources
COPY public ./public
COPY prototype-v2/dist ./prototype-v2/dist
RUN node node_modules/next/dist/bin/next build --webpack

FROM node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 ALGOVERSE_UNIFIED_LOCAL=true
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next-release ./.next-release
COPY --from=build /app/public ./public
COPY --from=build /app/prototype-v2/dist ./prototype-v2/dist
COPY --from=build /app/src/app/cinema-assets ./src/app/cinema-assets
COPY --from=build /app/integration/resources ./integration/resources
COPY --from=build /app/package.json /app/next.config.ts ./
COPY scripts/release/site.mjs scripts/release/site-health.mjs ./scripts/release/
RUN mkdir -p .next-release/cache .algoverse-data && chown -R node:node .next-release/cache .algoverse-data
USER node
EXPOSE 3000
CMD ["node","scripts/release/site.mjs"]
