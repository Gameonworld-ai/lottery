FROM node:24-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci && chmod -R +x node_modules/.bin

COPY . .
RUN npm run build

FROM node:24-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY --from=builder /app/dist ./dist

EXPOSE 5152



CMD ["node", "dist/index.js"]
#v3
