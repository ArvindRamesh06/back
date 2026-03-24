# Stage 1
FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .


# Stage 2
FROM node:22-alpine3.21

WORKDIR /app

RUN apk update && apk upgrade --no-cache

ENV NODE_ENV=production

COPY --from=builder /app /app

# remove npm (removes vulnerable deps)
RUN rm -rf /usr/local/lib/node_modules/npm

USER node

EXPOSE 5001

CMD ["node","server.js"]
