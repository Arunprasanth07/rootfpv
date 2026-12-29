# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS verify
WORKDIR /app
COPY api/ ./api/
COPY tests/shop.test.mjs ./tests/
RUN node --test tests/shop.test.mjs

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production API_ONLY=true PORT=8080 DATA_DIR=/data
RUN mkdir /data && chown node:node /data
COPY --from=verify /app/api/ ./api/
USER node
EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=6 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "api/server.mjs"]
