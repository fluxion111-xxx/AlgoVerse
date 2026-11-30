FROM docker.io/library/node@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY src ./src
COPY public ./public
COPY prototype-v2/dist ./prototype-v2/dist
COPY next.config.ts tsconfig.json postcss.config.mjs ./
COPY .poc/identity/main/migrate.mjs ./tools/identity-migrate.mjs
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh", "-c", "node tools/identity-migrate.mjs && exec ./node_modules/.bin/next start --hostname 0.0.0.0 --port 3000"]
