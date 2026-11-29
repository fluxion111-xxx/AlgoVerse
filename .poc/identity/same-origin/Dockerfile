FROM algoverse-identity-p2a-main:local
WORKDIR /app
COPY src ./src
COPY .poc/identity/same-origin/migrate.mjs ./tools/same-origin-migrate.mjs
RUN npm run build
CMD ["sh", "-c", "node tools/same-origin-migrate.mjs && exec npm start"]
